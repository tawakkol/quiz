/* كويزات — offline PDF to quiz. No network, no accounts. */
(function () {
  'use strict';

  var PDFJS_URL = './pdf.min.W1eZ5vjG.js';
  var WORKER_URL = './pdf.worker.qvfMJdw7.js';

  /* ---------------- helpers ---------------- */
  var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  function ar(n) { return String(n).replace(/\d/g, function (d) { return AR_DIGITS[+d]; }); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function dt(s) { return esc(stripDiac(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid() { return 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function shortName(n) {
    n = String(n || '').replace(/\.pdf$/i, '');
    return n.length > 30 ? n.slice(0, 29) + '…' : n;
  }
  function rnd(n) { return Math.floor(Math.random() * n); }
  function pick(a) { return a[rnd(a.length)]; }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function toast(msg) {
    var t = $('#toast');
    if (!t) { t = el('div', 'toast'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }

  var ICON = {
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    pdf: '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/></svg>',
    quiz: '<svg viewBox="0 0 24 24"><path d="M9 11l2 2 4-4"/><path d="M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/></svg>',
    edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4l10-10a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"/></svg>',
    upload: '<svg viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>',
    spark: '<svg viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M18 16l.9 2.1L21 19l-2.1.9L18 22l-.9-2.1L15 19l2.1-.9z"/></svg>',
    refresh: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4h-4"/></svg>',
    home: '<svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/></svg>'
  };

  /* ---------------- storage ---------------- */
  var K_SETS = 'quiz.sets.v1';
  var K_SETTINGS = 'quiz.settings.v1';
  var memStore = {};

  function storeGet(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (raw == null) return memStore[key] !== undefined ? memStore[key] : fallback;
      return JSON.parse(raw);
    } catch (e) { return memStore[key] !== undefined ? memStore[key] : fallback; }
  }
  function storeSet(key, val) {
    memStore[key] = val;
    try { localStorage.setItem(key, JSON.stringify(val)); return true; }
    catch (e) { toast('مش قادر أحفظ على الجهاز'); return false; }
  }

  function loadSets() { var s = storeGet(K_SETS, []); return Array.isArray(s) ? s : []; }
  function saveSets(list) { return storeSet(K_SETS, list); }
  function upsertSet(set) {
    var list = loadSets();
    var i = list.findIndex(function (s) { return s.id === set.id; });
    if (i >= 0) list[i] = set; else list.unshift(set);
    saveSets(list);
  }
  function removeSet(id) { saveSets(loadSets().filter(function (s) { return s.id !== id; })); }
  function loadSettings() {
    var d = { count: 10, types: { tf: true, mcq: true, fill: true }, parts: 0, timerOn: false, timerMin: 10, timerMode: 'total', timerPerQ: 60, splitOn: false, splitMode: 'n', splitN: 3, splitPer: 20 };
    var s = storeGet(K_SETTINGS, null);
    if (s && typeof s === 'object') {
      if (s.count) d.count = s.count;
      if (s.types) d.types = { tf: !!s.types.tf, mcq: !!s.types.mcq, fill: !!s.types.fill };
      if (typeof s.parts === 'number') d.parts = s.parts;
      if (s.splitOn) d.splitOn = true;
      if (s.splitMode === 'per' || s.splitMode === 'n') d.splitMode = s.splitMode;
      if (s.splitN) d.splitN = s.splitN;
      if (s.splitPer) d.splitPer = s.splitPer;
      if (s.timerOn) d.timerOn = true;
      if (s.timerMin) d.timerMin = s.timerMin;
      if (s.timerMode === 'perq') d.timerMode = 'perq';
      if (s.timerPerQ) d.timerPerQ = s.timerPerQ;
    }
    if (!d.types.tf && !d.types.mcq && !d.types.fill) d.types = { tf: true, mcq: true, fill: true };
    return d;
  }
  function saveSettings(s) { storeSet(K_SETTINGS, s); }

  /* ---------------- arabic text handling ---------------- */
  var PRES_RE = /[\uFB50-\uFDFF\uFE70-\uFEFF]/;
  var AR_RE = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
  var CTRL_RE = /[\u202A-\u202E\u200E\u200F\u061C\u00AD\u2066-\u2069]/g;
  var DIAC_RE = /[\u064B-\u0652\u0670\u0653-\u0655]/g;
  var MIRROR = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '\u00AB': '\u00BB', '\u00BB': '\u00AB' };

  // presentation forms + lam-alef ligatures -> base letters, in logical order
  function normalizeAr(s) {
    try { s = s.normalize('NFKC'); } catch (e) {}
    s = s.replace(CTRL_RE, '');
    s = s.replace(/([^\s])\s+([\u064B-\u0652\u0670])/g, '$1$2');   // stray space before a diacritic
    s = s.replace(/[ \t\u00A0]+/g, ' ');
    return s.trim();
  }
  // mirror glyphs that a right-to-left PDF draws flipped
  function fixMirrors(s) { return s.replace(/[()\[\]{}<>\u00AB\u00BB]/g, function (c) { return MIRROR[c] || c; }); }
  // a line the PDF split mid-word, or a quote that lost its other half: not usable as a question
  var SPLIT_RE = /\.\.\.\s*[\u0621-\u064A]{1,2}(?:\s|$)|[\u0621-\u064A]\s+\.\.\./;
  function brokenText(s) {
    s = String(s || '');
    var q = (s.match(/[\u00AB\u00BB]/g) || []).length;
    if (q % 2 !== 0) return true;
    if ((s.match(/"/g) || []).length % 2 !== 0) return true;
    return SPLIT_RE.test(s);
  }

  // Arabic or Latin? decides extraction direction, question wording and text direction
  function isLatin(s) {
    s = String(s || '');
    var a = (s.match(/[\u0600-\u06FF]/g) || []).length;
    var l = (s.match(/[A-Za-z]/g) || []).length;
    return l > a;
  }
  function dirCls(s) { return isLatin(s) ? ' ltr' : ''; }

  var LBL = {
    ar: { tf: 'صح أم خطأ:\n', mcq: 'أكمل الفراغ بالكلمة الصحيحة:\n« ', fill: 'اكتب الكلمة الناقصة:\n« ', close: ' »', blank: 'ـــــــ', tfTrue: 'صح', tfFalse: 'خطأ' },
    en: { tf: 'True or false:\n', mcq: 'Choose the correct word:\n', fill: 'Write the missing word:\n', close: '', blank: '_____', tfTrue: 'True', tfFalse: 'False' }
  };
  function L(lang) { return LBL[lang === 'en' ? 'en' : 'ar']; }
  var PROMPT_RE = /^(صح أم خطأ|أكمل الفراغ بالكلمة الصحيحة|اكتب الكلمة الناقصة|True or false|Choose the correct word|Write the missing word):\n?/;
  function stripPrompt(q) { return String(q || '').replace(PROMPT_RE, ''); }

  // loose key for comparing typed answers
  function answerKey(s) {
    s = String(s || '');
    try { s = s.normalize('NFKC'); } catch (e) {}
    s = s.replace(CTRL_RE, '').replace(DIAC_RE, '').replace(/\u0640/g, '');
    s = s.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
    s = s.replace(/[^\u0621-\u064Aa-zA-Z0-9 ]/g, ' ');
    s = s.toLowerCase();
    s = s.replace(/\s+/g, ' ').trim();
    s = s.replace(/^(ال|الـ)/, '');
    return s;
  }
  function lev(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length;
    if (!m || !n) return m || n;
    var prev = new Array(n + 1), cur = new Array(n + 1), i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      var t = prev; prev = cur; cur = t;
    }
    return prev[n];
  }
  function answerMatches(given, expected, alts) {
    var g = answerKey(given);
    if (!g) return false;
    var pool = [expected].concat(alts || []);
    for (var i = 0; i < pool.length; i++) {
      var e = answerKey(pool[i]);
      if (!e) continue;
      if (g === e) return true;
      if (e.length >= 6 && lev(g, e) <= 1) return true;
      if (e.length >= 10 && lev(g, e) <= 2) return true;
    }
    return false;
  }

  /* ---------------- pdf extraction ---------------- */
  function loadPdfJs() {
    return new Promise(function (resolve, reject) {
      if (window.pdfjsLib) return resolve(window.pdfjsLib);
      var s = document.createElement('script');
      s.src = PDFJS_URL;
      s.onload = function () {
        if (!window.pdfjsLib) return reject(new Error('pdfjs-load'));
        try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = WORKER_URL; } catch (e) {}
        resolve(window.pdfjsLib);
      };
      s.onerror = function () { reject(new Error('pdfjs-load')); };
      document.head.appendChild(s);
    });
  }

  // One line = one visual row. A right-to-left PDF that ships one glyph per
  // item comes out reversed and in presentation forms, so it is re-read from
  // the right edge and mirrored back.
  // y positions of text drawn in a colour other than black: the solved bank marks
  // its correct option in blue instead of writing a key line
  async function coloredTextYs(page) {
    try {
      var ol = await page.getOperatorList();
      var OPS = (window.pdfjsLib && window.pdfjsLib.OPS) || {};
      var names = {};
      for (var k in OPS) names[OPS[k]] = k;
      var fill = [0, 0, 0], tmY = null, out = [];
      for (var i = 0; i < ol.fnArray.length; i++) {
        var n = names[ol.fnArray[i]], args = ol.argsArray[i];
        if (n === 'setFillRGBColor') fill = [Number(args[0]), Number(args[1]), Number(args[2])];
        else if (n === 'setFillGray') fill = [Number(args[0]), Number(args[0]), Number(args[0])];
        else if (n === 'setTextMatrix') tmY = Number(args[5]);
        else if ((n === 'showText' || n === 'showSpacedText') && tmY != null) {
          var dark = fill[0] < 0.6 && fill[1] < 0.6 && fill[2] < 0.6;
          if (!dark) out.push(tmY);
        }
      }
      return out;
    } catch (e) { return []; }
  }

  async function extractPdf(buffer, onProgress) {
    var pdfjs = await loadPdfJs();
    var task = pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false });
    var doc = await task.promise;
    var raw = [], marks = [];
    var presCount = 0, arCount = 0, latCount = 0;
    for (var p = 1; p <= doc.numPages; p++) {
      var page = await doc.getPage(p);
      var tc = await page.getTextContent();
      var items = [];
      var pageAr = 0;
      for (var i = 0; i < tc.items.length; i++) {
        var it = tc.items[i];
        if (typeof it.str !== 'string' || !it.str.trim()) continue;
        items.push({
          s: it.str,
          x: it.transform[4],
          y: it.transform[5],
          w: it.width || 0,
          h: Math.abs(it.transform[3]) || Math.abs(it.transform[0]) || 10
        });
        if (PRES_RE.test(it.str)) presCount += (it.str.match(/[\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
        if (AR_RE.test(it.str)) {
          arCount += (it.str.match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
          pageAr++;
        }
        latCount += (it.str.match(/[A-Za-z]/g) || []).length;
      }
      raw.push(items);
      marks.push(pageAr ? await coloredTextYs(page) : []);
      if (onProgress) onProgress(p, doc.numPages);
      if (page.cleanup) page.cleanup();
    }
    var lang = latCount > arCount ? 'en' : 'ar';
    var visual = lang === 'ar';   // Arabic text is laid out right to left on the page
    var lines = [], linePages = [], lineMarked = [];
    for (var pi = 0; pi < raw.length; pi++) {
      var groups = [];
      var list = raw[pi];
      for (var k = 0; k < list.length; k++) {
        var it2 = list[k], g = null;
        for (var gi = 0; gi < groups.length; gi++) {
          if (Math.abs(groups[gi].y - it2.y) < it2.h * 0.6) { g = groups[gi]; break; }
        }
        if (!g) { g = { y: it2.y, items: [] }; groups.push(g); }
        g.items.push(it2);
      }
      groups.sort(function (a, b) { return b.y - a.y; });
      for (var g2 = 0; g2 < groups.length; g2++) {
        var arr = groups[g2].items;
        arr = arr.slice().sort(function (a, b) { return visual ? b.x - a.x : a.x - b.x; });
        var out = '', prev = null;
        for (var ai = 0; ai < arr.length; ai++) {
          var cur = arr[ai];
          if (prev) {
            var gap = visual ? (prev.x - (cur.x + cur.w)) : (cur.x - (prev.x + prev.w));
            if (gap > (prev.h || 10) * 0.18 && !/\s$/.test(out) && !/^\s/.test(cur.s)) out += ' ';
          }
          out += cur.s;
          prev = cur;
        }
        var line = normalizeAr(out);
        if (visual) line = fixMirrors(line);
        if (line) {
          lines.push(line);
          linePages.push(pi + 1);
          var my = groups[g2].y, pm = marks[pi] || [], hitM = false;
          for (var mi = 0; mi < pm.length; mi++) { if (Math.abs(pm[mi] - my) < 5) { hitM = true; break; } }
          lineMarked.push(hitM);
        }
      }
    }
    var text = lines.join('\n');
    try { doc.destroy(); } catch (e) {}
    return { lines: lines, linePages: linePages, lineMarked: lineMarked, text: text, pages: raw.length, visual: visual, lang: lang, arCount: arCount, latCount: latCount, chars: text.replace(/\s/g, '').length };
  }

  /* ---------------- quiz generation ---------------- */
  var STOP = ('من في على إلى عن أن إن ان كان كانت هذا هذه ذلك تلك التي الذي ما لا لم لن هو هي هم هن و أو ثم قد كل بعض بين بعد قبل حتى كما لكن مع منذ نحو أي اية أية عندما حيث إذا اذا إلا الا غير سوى نفس ذات وهو وهي ومن وفي وعلى إلى عليه عليها فيه فيها به بها له لها كانوا يكون تكون هناك هنا أيضا ايضا كذلك فإن فان وقد ولا ولم فلن وهو أنه انه أنها انها أيُّ فقط جدا ذات بهذا بذلك مما فيما بينما أما اما إذ اذ لو كي لكي حتى غير مثل حول خلال دون عبر ضد نحو فيها منه منها إليه عليها بها لهم لنا لكم بهم فيه أنّه').split(/\s+/);
  var STOP_SET = {};
  STOP.forEach(function (w) { STOP_SET[answerKey0(w)] = 1; STOP_SET[w] = 1; });
  var STOP_EN = ('the a an and or but if then than that this these those of in on at to for from by with without into onto over under about as is are was were be been being am do does did done have has had having not no nor so such very more most much many some any all each every other another same own only just also too can could may might must shall should will would it its they them their he she his her him we us our you your i me my which who whom whose what when where why how there here up down out off again further once because while during before after above below between both few through against during itself themselves himself herself ourselves').split(/\s+/);
  STOP_EN.forEach(function (w) { STOP_SET[w] = 1; });
  function answerKey0(w) { return String(w || '').replace(/[\u064B-\u0652\u0670]/g, ''); }
  function isStop(w) {
    var k = answerKey(w);
    return !k || STOP_SET[k] === 1 || STOP_SET[w] === 1 || k.length < 3;
  }
  function cleanToken(t) { return String(t).replace(/^[\s«»"'()\[\]{},;:،؛.؟!…\-—ـ]+/, '').replace(/[\s«»"'()\[\]{},;:،؛.؟!…\-—ـ]+$/, ''); }
  function words(s) { return String(s || '').split(/\s+/).filter(Boolean); }
  function stripDiac(s) { return String(s == null ? '' : s).replace(/[\u064B-\u0652\u0670\u0653-\u0655\u0640]/g, ''); }
  function tidy(s) {
    s = stripDiac(s).replace(/[\u200e\u200f\u202a-\u202e]/g, '');
    s = s.replace(/\s+/g, ' ').trim();
    s = s.replace(/\s+([،.:؛!؟])/g, '$1');
    return s;
  }
  function stripNumbering(s) {
    s = s.replace(/^[\s✓✔√•\-–—]+/, '');
    s = s.replace(/^[٠-٩0-9]{1,3}[)\-.]?\s+/, '');
    s = s.replace(/\s+[٠-٩0-9]{1,3}$/, '');
    s = s.replace(/^[()\[\]]+|[()\[\]]+$/g, '');
    return s.trim();
  }

  // a run of text that came out backwards is a sign the line was not read cleanly
  var REVERSED = /(\u0649\u0644\u0639|\u0649\u0644\u0625|\u0647\u0644\u0644\u0627|\u0645\u0644\u0633\u0648|\u0647\u064a\u0644\u0639|\u062f\u0645\u062d\u0645)/;
  function looksReversed(s) { return REVERSED.test(String(s || '')); }

  /* ---- questions that already exist in the document, with their own answer key ---- */
  var OPT_LINE = /^\s*[أ-د]\s*[.)\-]/;
  // one option per line, sometimes with a stray letter glued in front of the marker
  var ABJD = 'أبجد';
  function optionMarker(line) {
    var m = String(line || '').match(/^\s*[\u0621-\u064A]{0,2}\s*([أ-د])\s*[.)\-]\s*(.+)$/);
    if (m) {
      var t = tidy(m[2]);
      if (!t || t.length > 80) return null;
      return { k: m[1], t: t };
    }
    var e = String(line || '').match(/^\s*([A-Da-d])\s*[.)\-]\s*(.+)$/);
    if (e) {
      var t2 = tidy(e[2]);
      if (!t2 || t2.length > 80) return null;
      return { k: ABJD.charAt('abcd'.indexOf(e[1].toLowerCase())), t: t2 };
    }
    return null;
  }
  function stemClean(line) {
    var q = String(line || '').replace(/^\s*س\s*[٠-٩0-9]+\s*[:.\-]\s*/, '').replace(/^\s*[٠-٩0-9]{1,3}\s*[.)\-]\s+/, '');
    return tidy(stripNumbering(q).replace(/[:：]\s*$/, ''));
  }
  function parseOptions(line) {
    var out = [], re = /([أ-د])\s*\)\s*([^()]*?)(?=\s+[أ-د]\s*\)|$)/g, m;
    while ((m = re.exec(line))) out.push({ k: m[1], t: tidy(m[2]) });
    return out;
  }
  function optsText0(opts) { return opts.map(function (o) { return o.t; }); }
  function pageAt(pages, i) { return (pages && pages[i]) || 0; }
  function acceptBankItem(q, block, seen) {
    if (!q || q.length < 15 || q.length > 240) return false;
    var latin = isLatin(q);
    if (latin ? brokenText(q) : (looksReversed(q) || brokenText(q))) return false;
    var letters = (q.match(/[\u0621-\u064A]/g) || []).length + (q.match(/[A-Za-z]/g) || []).length;
    if (letters < 12) return false;
    var texts = block.map(function (b) { return b.t; });
    if (texts.some(function (t) { return !t || brokenText(t) || (!isLatin(t) && looksReversed(t)); })) return false;
    var uniq = {}, dup = false;
    texts.forEach(function (t) { var k = answerKey(t); if (uniq[k]) dup = true; uniq[k] = 1; });
    if (dup) return false;
    if (seen[answerKey(q)]) return false;
    return true;
  }

  function parseBank(lines, pages, marked) {
    var items = [], seen = {};

    // A) four option lines in a row, exactly one of them printed in colour: the solved bank
    for (var bi = 1; bi + 3 < lines.length; bi++) {
      var block = [], okBlock = true;
      for (var bk = 0; bk < 4; bk++) {
        var om = optionMarker(lines[bi + bk]);
        if (!om) { okBlock = false; break; }
        block.push({ k: om.k, t: om.t, marked: !!(marked && marked[bi + bk]) });
      }
      if (!okBlock) continue;
      if (block.map(function (b) { return b.k; }).join('') !== 'أبجد') continue;
      var mk = block.filter(function (b) { return b.marked; });
      if (mk.length !== 1) continue;
      var stemLine = lines[bi - 1];
      var q2 = stemClean(stemLine);
      if (!acceptBankItem(q2, block, seen)) continue;
      var opts2 = block.map(function (b) { return b.t; });
      var ansIdx = 'أبجد'.indexOf(mk[0].k);
      items.push({
        id: uid(), type: 'mcq', lang: 'ar', q: q2, options: opts2, answer: ansIdx,
        src: tidy(String(stemLine || '')), weak: false, page: pageAt(pages, bi)
      });
      seen[answerKey(q2)] = 1;
      bi += 3;
    }

    for (var i = 0; i < lines.length; i++) {
      var am = String(lines[i]).match(/الإجابة\s*الصحيحة\s*:\s*\(([أ-د])\)\s*(.+)$/);
      if (!am) continue;
      var letter = am[1], ansText = tidy(am[2]);
      var opts = [], j = i - 1, guard = 0;
      while (j >= 0 && guard++ < 4 && OPT_LINE.test(lines[j])) { opts = parseOptions(lines[j]).concat(opts); j--; }
      if (opts.length !== 4) continue;
      if (opts.map(function (o) { return o.k; }).join('') !== 'أبجد') continue;
      var hit = opts.filter(function (o) { return o.k === letter; })[0];
      if (!hit || !hit.t) continue;
      if (answerKey(hit.t) !== answerKey(ansText)) continue;
      var stem = lines[j] || '';
      var q = tidy(stripNumbering(String(stem).replace(/[:：]\s*$/, '')));
      if (q.length < 18 || q.length > 240) continue;
      if (looksReversed(q) || optsText0(opts).some(looksReversed)) continue;
      if (brokenText(q)) continue;
      if (opts.some(function (o) { return brokenText(o.t); })) continue;
      var letters = (q.match(/[\u0621-\u064A]/g) || []).length;
      if (letters < 12) continue;
      var quotes = (q.match(/[»«"]/g) || []).length;
      if (quotes && quotes >= q.length / 4) continue;
      var optsText = opts.map(function (o) { return o.t; });
      if (optsText.some(function (t) { return !t || t.length > 80; })) continue;
      var uniq = {}, dup = false;
      optsText.forEach(function (t) { var k = answerKey(t); if (uniq[k]) dup = true; uniq[k] = 1; });
      if (dup) continue;
      var key = answerKey(q);
      if (seen[key]) continue;
      seen[key] = 1;
      items.push({
        id: uid(), type: 'mcq', q: q, options: optsText,
        answer: optsText.indexOf(hit.t), src: tidy(String(stem).trim()), weak: false,
        page: pageAt(pages, j)
      });
    }

    // C) four options and no key anywhere: keep the question, leave the answer unset
    for (var ci = 1; ci + 3 < lines.length; ci++) {
      var blk = [], okB = true;
      for (var ck = 0; ck < 4; ck++) {
        var om2 = optionMarker(lines[ci + ck]);
        if (!om2) { okB = false; break; }
        blk.push(om2);
      }
      if (!okB) continue;
      if (blk.map(function (b) { return b.k; }).join('') !== 'أبجد') continue;
      if (marked && (marked[ci] || marked[ci + 1] || marked[ci + 2] || marked[ci + 3])) { ci += 3; continue; }
      var after = String(lines[ci + 4] || '') + ' ' + String(lines[ci + 5] || '');
      if (/الإجابة\s*الصحيحة|الإجابة\s*:|الجواب\s*:|الصواب\s*:/.test(after)) { ci += 3; continue; }
      var q3 = stemClean(lines[ci - 1]);
      if (!acceptBankItem(q3, blk, seen)) continue;
      items.push({
        id: uid(), type: 'mcq', lang: 'ar', q: q3,
        options: blk.map(function (b) { return b.t; }),
        answer: null, pending: true, src: tidy(String(lines[ci - 1] || '')), weak: false, page: pageAt(pages, ci)
      });
      seen[answerKey(q3)] = 1;
      ci += 3;
    }
    return items;
  }

  /* ---- true/false items the document already answers with a tick ---- */
  var TF_LINE = /^[٠-٩0-9]{1,3}\s+(.+?)\s*([✓✔√✗✘×])\s*(صح|خطأ)\s*$/;
  function parseBankTF(lines, pages) {
    var items = [], seen = {};
    for (var i = 0; i < lines.length; i++) {
      var m = String(lines[i]).match(TF_LINE);
      if (!m) continue;
      var st = tidy(m[1]);
      if (st.length < 40 || st.length > 220) continue;
      if (!/[.؟!]\s*$/.test(st)) continue;
      if (looksReversed(st)) continue;
      if (brokenText(st)) continue;
      var letters = (st.match(/[\u0621-\u064A]/g) || []).length;
      if (letters < 20 || letters / st.length < 0.6) continue;
      if (words(st).length < 5) continue;
      var k = answerKey(st);
      if (seen[k]) continue;
      seen[k] = 1;
      var mark = m[2], word = m[3];
      if ((mark === '✗' || mark === '✘' || mark === '×') && word !== 'خطأ') continue;
      if ((mark === '✓' || mark === '✔' || mark === '√') && word !== 'صح') continue;
      items.push({
        id: uid(), type: 'tf', q: 'صح أم خطأ:\n' + st,
        answer: word === 'صح', src: tidy(String(lines[i])), weak: false,
        page: pageAt(pages, i)
      });
    }

    // a solved bank writes the answer in brackets at the end of the statement
    var TF_KEY = /^(?:\s*س\s*[٠-٩0-9]+\s*[:.]\s*)?(.+?)\s*[)）(（]\s*(صح|حص|خطأ)\s*[)）(（]\s*$/;
    for (var j = 0; j < lines.length; j++) {
      var mk = String(lines[j]).match(TF_KEY);
      if (!mk) continue;
      var body = tidy(mk[1]);
      // a statement can wrap: take the line above when this one has no opening
      if (!/^\s*س\s*[٠-٩0-9]+/.test(String(lines[j])) && j > 0 && !/^\s*س\s*[٠-٩0-9]+/.test(String(lines[j - 1]))) {
        var prev = tidy(String(lines[j - 1]));
        if (prev && prev.length > 12 && !/[)）(（]\s*(صح|حص|خطأ)\s*[)）(（]\s*$/.test(prev)) body = tidy(prev + ' ' + body);
      }
      if (body.length < 30 || body.length > 240) continue;
      if (!/[.؟!]\s*$/.test(body)) continue;
      if (looksReversed(body) || brokenText(body)) continue;
      var lt = (body.match(/[\u0621-\u064A]/g) || []).length;
      if (lt < 20 || lt / body.length < 0.55) continue;
      if (words(body).length < 5) continue;
      var kk = answerKey(body);
      if (seen[kk]) continue;
      seen[kk] = 1;
      items.push({
        id: uid(), type: 'tf', lang: 'ar', q: 'صح أم خطأ:\n' + body,
        answer: mk[2] !== 'خطأ', src: tidy(String(lines[j])), weak: false,
        page: pageAt(pages, j)
      });
    }
    return items;
  }

  /* ---- prose sentences ---- */
  function buildSentences(lines, pages, lang) {
    var out = [], seen = {};
    var en = lang === 'en';
    for (var i = 0; i < lines.length; i++) {
      var s = tidy(lines[i]);
      if (s.length < 40 || s.length > 220) continue;
      if (/[✓✔√✗×]/.test(s)) continue;
      if (/الإجابة\s*الصحيحة|الصواب\s*:/.test(s)) continue;
      if (/^[أ-د]\s*\)/.test(s)) continue;
      if (/[«»"]/.test(s)) continue;                 // verse or quoted dialogue
      if (/\.\.\.|…/.test(s)) continue;              // truncated
      if (en) {
        if (!/[.!?]\s*$/.test(s)) continue;            // must end like a sentence
        if (!/^["'(\[]?[A-Z]/.test(s)) continue;        // must start on a capital
        var lat = (s.match(/[A-Za-z]/g) || []).length;
        if (lat < 30 || lat / s.length < 0.62) continue;
        if (/\|/.test(s)) continue;                     // table row
        if (words(s).length < 7) continue;
        if ((s.match(/[0-9]/g) || []).length > 5) continue;
        if (/\b(Figure|Table|Fig\.|Chapter|Section|Page)\s+\d/i.test(s)) continue;
      } else {
        if (!/[.؟!]\s*$/.test(s)) continue;
        if (!/^[\u0621-\u064A]/.test(s)) continue;     // must start on a word
        var letters = (s.match(/[\u0621-\u064A]/g) || []).length;
        if (letters < 20 || letters / s.length < 0.62) continue;
        if ((s.match(/[٠-٩0-9]/g) || []).length > 5) continue;
        if (words(s).length < 6) continue;
      }
      var key = answerKey(s);
      if (seen[key]) continue;
      seen[key] = 1;
      out.push({ s: s, page: pageAt(pages, i) });
    }
    return out;
  }

  function buildVocab(sents) {
    var freq = {}, forms = {};
    sents.forEach(function (item) {
      words(item.s).forEach(function (raw) {
        var t = cleanToken(raw);
        if (!t || t.length < 3 || /^[٠-٩0-9]+$/.test(t)) return;
        var k = answerKey(t);
        if (!k || isStop(k)) return;
        freq[k] = (freq[k] || 0) + 1;
        if (!forms[k] || t.length > forms[k].length) forms[k] = t;
      });
    });
    return Object.keys(forms).map(function (k) {
      return { key: k, word: forms[k], freq: freq[k], len: forms[k].length };
    });
  }
  function collectNumbers(lines) {
    var set = {}, out = [];
    lines.forEach(function (l) {
      (String(l).match(/[٠-٩0-9]{1,3}/g) || []).forEach(function (n) { if (!set[n]) { set[n] = 1; out.push(n); } });
    });
    return out;
  }

  var VERB_START = /^(كان|كانت|أصبح|أصبحت|صار|صارت|بدأ|بدأت|تعدّد|تعددت|اعتمد|اعتمدت|استخدم|استخدمت|ظهر|ظهرت|ذكر|ذكرت|قال|قالت|قام|قامت|تم|تمت|اتجه|اتجهت|أشار|أشارت|دل|دلت|عرف|عُرف|شاع|جاء|جاءت|ورد|وردت|يعني|تعني|يدل|تدل|يعد|يُعد|تعد|تُعد|يمكن|يجب|نستطيع|يقوم|تقوم|يمثل|تمثل|يرى|نرى|يجعل|تجعل|يظهر|تظهر|يُقصد|يقصد|تحقق|يحقق|يعتمد|تعتمد)/;
  function negate(s, lang) {
    if (lang === 'en') {
      if (/\b(not|no|never|cannot|isn't|aren't|wasn't|weren't|don't|doesn't|didn't|won't|can't|nothing|none)\b/i.test(s)) return null;
      var aux = s.match(/\b(is|are|was|were|be|been|has|have|had|does|do|did|can|could|will|would|shall|should|may|might|must)\b/i);
      if (aux) {
        var at = s.indexOf(aux[0]);
        return { text: s.slice(0, at + aux[0].length) + ' not' + s.slice(at + aux[0].length), weak: false };
      }
      return { text: 'It is not true that ' + s.charAt(0).toLowerCase() + s.slice(1), weak: false };
    }
    var w0 = cleanToken(words(s)[0] || '');
    if (!w0) return null;
    if (/^(ما|لا|لم|لن|ليس)$/.test(w0)) return null;
    if (VERB_START.test(w0)) {
      if (/^(يعني|تعني|يدل|تدل|يعد|يُعد|تعد|تُعد|يمكن|يجب|نستطيع|يقوم|تقوم|يمثل|تمثل|يرى|نرى|يجعل|تجعل|يظهر|تظهر|يُقصد|يقصد|تحقق|يحقق|يعتمد|تعتمد)/.test(w0)) {
        return { text: 'لا ' + s, weak: false };
      }
      return { text: 'ما ' + s, weak: false };
    }
    return { text: 'من غير الصحيح أن ' + s, weak: true };
  }

  function makeTF(sent, numbers, page, lang) {
    var lab = L(lang).tf;
    var r = Math.random();
    if (r < 0.45) {
      var num = (sent.match(/[٠-٩0-9]{1,3}/g) || [])[0];
      if (num) {
        var alts = numbers.filter(function (n) { return n !== num; });
        var alt = alts.length ? pick(alts) : null;
        if (alt) return { id: uid(), type: 'tf', lang: lang || 'ar', q: lab + sent.replace(num, alt), answer: false, src: sent, weak: false, page: page || 0 };
      }
    }
    var neg = negate(sent, lang);
    if (!neg) return null;
    return { id: uid(), type: 'tf', lang: lang || 'ar', q: lab + neg.text, answer: false, src: sent, weak: neg.weak, page: page || 0 };
  }
  function makeTrueTF(sent, page, lang) {
    return { id: uid(), type: 'tf', lang: lang || 'ar', q: L(lang).tf + sent, answer: true, src: sent, weak: false, page: page || 0 };
  }

  function shapeOf(w) {
    w = String(w);
    if (/^[A-Za-z]/.test(w)) {
      var lw = w.toLowerCase();
      var suf = ['ing', 'tion', 'sion', 'ment', 'ness', 'ity', 'ly', 'ed', 'es', 'er', 'est', 'al', 'ive', 'ous', 'able', 'ful', 'less'].filter(function (x) {
        return lw.length > x.length + 3 && lw.slice(-x.length) === x;
      })[0] || 'x';
      return 'en|' + suf + '|' + (lw.length >= 8 ? 'long' : 'short');
    }
    return (/^ال/.test(w) ? 'def' : 'indef') + '|' + words(w).length;
  }
  function pickDistractors(term, vocab, sent, n) {
    var inSent = {};
    words(sent).forEach(function (w) { inSent[answerKey(w)] = 1; });
    var same = vocab.filter(function (v) {
      return v.key !== term.key && !inSent[v.key] && v.len >= 4 && shapeOf(v.word) === shapeOf(term.word) && Math.abs(v.len - term.len) <= 4;
    });
    var pool = shuffle(same);
    var out = [], seen = {};
    for (var i = 0; i < pool.length && out.length < n; i++) {
      if (seen[pool[i].key]) continue;
      seen[pool[i].key] = 1;
      out.push(pool[i].word);
    }
    return { list: out, exact: out.length === n };
  }
  function termScore(t, freqOf) {
    var f = freqOf[answerKey(t)] || 0;
    if (/^[A-Za-z]/.test(t)) return Math.min(t.length, 14) * 3 + Math.min(f, 4) * 2 + (/^[A-Z]/.test(t) ? 6 : 0);
    var sc = Math.min(t.length, 16) * 3 + Math.min(f, 4) * 2;
    if (/(ها|هم|هن|كم|نا)$/.test(t) && t.length < 9) sc -= 10;
    if (/^(ي|ت|ن)/.test(t) && t.length <= 6) sc -= 10;
    if (/[()]/.test(t)) sc -= 12;
    return sc;
  }
  function makeBlank(sent, vocab, kind, page, lang) {
    var lab = L(lang);
    var freqOf = {};
    vocab.forEach(function (v) { freqOf[v.key] = v.freq; });
    var firstWord = answerKey(cleanToken(words(sent)[0] || ''));
    var toks = words(sent).map(function (w) { return cleanToken(w).replace(/^[.,;:!?"'»«()\[\]]+|[.,;:!?"'»«()\[\]]+$/g, ''); })
      .filter(function (t) {
        if (!t || t.length < 4 || isStop(t) || /^[٠-٩0-9]+$/.test(t)) return false;
        if (answerKey(t) === firstWord) return false;          // never blank the word the sentence opens with
        return words(sent).filter(function (x) { return answerKey(x) === answerKey(t); }).length === 1;
      });
    if (!toks.length) return null;
    toks = toks.map(function (t) { return { w: t, score: termScore(t, freqOf) }; });
    toks.sort(function (a, b) { return b.score - a.score; });
    var tries = toks.slice(0, 4).map(function (o) { return o.w; });
    for (var i = 0; i < tries.length; i++) {
      var word = String(tries[i]).replace(/^[.,;:!?"'»«()\[\]]+|[.,;:!?"'»«()\[\]]+$/g, '');
      var key = answerKey(word);
      if (!key || key.length < 4) continue;
      var term = { key: key, word: word, len: word.length };
      var re = new RegExp('(^|[\\s\-–—("\'])' + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=[\\s،.:؛!؟,;:)»"]|$)');
      if (!re.test(sent)) continue;
      var blanked = sent.replace(re, function (m, p1) { return p1 + lab.blank; });
      var alts = [word];
      if (lang === 'en') alts.push(word.toLowerCase(), word.charAt(0).toUpperCase() + word.slice(1));
      else if (/^ال/.test(word)) alts.push(word.replace(/^ال/, '')); else alts.push('ال' + word);
      var strongTerm = key.length >= 5 && (freqOf[key] || 0) >= 2 && (lang === 'en' ? true : !/^(ي|ت|ن)/.test(word));
      if (kind === 'mcq') {
        var d = pickDistractors(term, vocab, sent, 3);
        if (d.list.length < 3) continue;
        var opts = shuffle([word].concat(d.list));
        return {
          id: uid(), type: 'mcq', lang: lang || 'ar',
          q: lab.mcq + blanked + (lab.close || ''),
          options: opts, answer: opts.indexOf(word), alts: alts, src: sent,
          weak: !(strongTerm && d.exact), page: page || 0
        };
      }
      return {
        id: uid(), type: 'fill', lang: lang || 'ar',
        q: lab.fill + blanked + (lab.close || ''),
        answer: word, alts: alts, src: sent,
        weak: !strongTerm, page: page || 0
      };
    }
    return null;
  }

  function inRange(page, from, to) {
    if (!page) return true;
    if (from && page < from) return false;
    if (to && page > to) return false;
    return true;
  }

  // everything the file can give, inside a page range
  function collectPool(lines, pages, types, from, to, lang, marked) {
    var bank = (types.mcq ? parseBank(lines, pages, marked) : []).filter(function (q) { return inRange(q.page, from, to); });
    var bankTF = (types.tf ? parseBankTF(lines, pages) : []).filter(function (q) { return inRange(q.page, from, to); });
    var sents = buildSentences(lines, pages, lang).filter(function (it) { return inRange(it.page, from, to); });
    return { bank: bank, bankTF: bankTF, sents: sents };
  }

  function analyzeLines(lines, pages, from, to, lang, marked) {
    var t = { tf: true, mcq: true, fill: true };
    var p = collectPool(lines, pages, t, from, to, lang, marked);
    return { bank: p.bank.length, tfBank: p.bankTF.length, sentences: p.sents.length };
  }

  // even spread across the pages of the document, first page to last
  function pickSpread(items, want) {
    if (want >= items.length) {
      return items.slice().sort(function (a, b) { return (a.page || 0) - (b.page || 0); });
    }
    var byPage = {}, order = [];
    items.forEach(function (it) {
      var k = it.page || 0;
      if (!byPage[k]) { byPage[k] = []; order.push(k); }
      byPage[k].push(it);
    });
    order.sort(function (a, b) { return a - b; });
    order.forEach(function (k) { byPage[k] = shuffle(byPage[k]); });
    var out = [];
    if (want < order.length) {
      // one question from evenly spaced pages, so the quiz runs the whole file
      for (var i = 0; i < want; i++) {
        var pi = Math.floor(i * order.length / want);
        var k = order[pi];
        if (byPage[k] && byPage[k].length) out.push(byPage[k].shift());
      }
    }
    var guard = 0;
    while (out.length < want && guard++ < 5000) {
      var moved = false;
      for (var j = 0; j < order.length && out.length < want; j++) {
        var bucket = byPage[order[j]];
        if (bucket && bucket.length) { out.push(bucket.shift()); moved = true; }
      }
      if (!moved) break;
    }
    return out;
  }

  function generateQuiz(lines, pages, opts) {
    var types = opts.types || { tf: true, mcq: true, fill: true };
    var lang = opts.lang || 'ar';
    var from = opts.from || 0, to = opts.to || 0;
    var pool = collectPool(lines, pages, types, from, to, lang, opts.marked);
    var vocab = buildVocab(pool.sents);
    var numbers = collectNumbers(lines);
    var strong = shuffle(pool.bank.concat(pool.bankTF));
    var prose = { tf: [], mcq: [], fill: [] };
    var want = opts.count === 'all' ? 1e9 : Math.max(1, opts.count | 0);
    var cap = Math.min(want, 400) + 10;
    var sentsPool = shuffle(pool.sents);
    for (var i = 0; i < sentsPool.length && (prose.tf.length + prose.mcq.length + prose.fill.length) < cap * 3; i++) {
      var s = sentsPool[i].s;
      if (types.mcq && prose.mcq.length < cap) { var a = makeBlank(s, vocab, 'mcq', sentsPool[i].page, lang); if (a) prose.mcq.push(a); }
      if (types.fill && prose.fill.length < cap) { var b = makeBlank(s, vocab, 'fill', sentsPool[i].page, lang); if (b) prose.fill.push(b); }
      if (types.tf && prose.tf.length < cap) {
        var c = Math.random() < 0.5 ? makeTF(s, numbers, sentsPool[i].page, lang) : makeTrueTF(s, sentsPool[i].page, lang);
        if (c) prose.tf.push(c);
      }
    }
    var all = strong.concat(shuffle(prose.mcq.concat(prose.tf, prose.fill)));
    var seen = {}, unique = [];
    all.forEach(function (q) {
      var k = answerKey(q.src || q.q).slice(0, 120) + '|' + q.type;
      if (seen[k]) return;
      seen[k] = 1;
      unique.push(q);
    });
    var picked = pickSpread(unique, want);
    var strongPicked = picked.filter(function (q) { return q.page && (pool.bank.indexOf(q) >= 0 || pool.bankTF.indexOf(q) >= 0); }).length;
    return {
      questions: picked,
      bankCount: pool.bank.length,
      tfBankCount: pool.bankTF.length,
      sentenceCount: pool.sents.length,
      total: unique.length,
      strongCount: strongPicked,
      pagesCovered: (function () {
        var set = {};
        picked.forEach(function (q) { if (q.page) set[q.page] = 1; });
        return Object.keys(set).length;
      })()
    };
  }

  /* ---------------- app state ---------------- */
  var state = { screen: 'home', set: null, doc: null, run: null, settings: loadSettings(), busy: false, section: { kind: 'all' } };
  var tickId = null;
  var root = null;

  function header(title, sub, side) {
    var h = el('div', 'head');
    var t = el('div', 'head-title');
    t.appendChild(el('div', 'head-name', esc(title)));
    if (sub) t.appendChild(el('div', 'head-sub', esc(sub)));
    h.appendChild(t);
    if (side && side.length) {
      var s = el('div', 'head-side');
      side.forEach(function (b) { if (b) s.appendChild(b); });
      h.appendChild(s);
    }
    return h;
  }
  function iconBtn(icon, label, fn, cls) {
    var b = el('button', 'round ' + (cls || ''));
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.innerHTML = ICON[icon] || '';
    b.addEventListener('click', fn);
    return b;
  }

  function go(screen, data) {
    if (tickId) { clearInterval(tickId); tickId = null; }
    state.screen = screen;
    if (data) { if (data.set !== undefined) state.set = data.set; if (data.doc !== undefined) state.doc = data.doc; if (data.run !== undefined) state.run = data.run; }
    render();
    window.scrollTo(0, 0);
  }

  function render() {
    if (!root) return;
    root.innerHTML = '';
    var view;
    if (state.screen === 'home') view = renderHome();
    else if (state.screen === 'extract') view = renderExtract();
    else if (state.screen === 'setup') view = renderSetup();
    else if (state.screen === 'parts') view = renderParts();
    else if (state.screen === 'pdf') view = renderPdf();
    else if (state.screen === 'editor') view = renderEditor();
    else if (state.screen === 'quiz') view = renderQuiz();
    else if (state.screen === 'result') view = renderResult();
    else if (state.screen === 'mistakes') view = renderMistakes();
    if (view) root.appendChild(view);
    if (tickId) { clearInterval(tickId); tickId = null; }
    if (state.screen === 'quiz' && state.run && state.run.deadline && !state.run.done) {
      tickId = setInterval(function () {
        var left = state.run.deadline - Date.now();
        if (left <= 0) { clearInterval(tickId); tickId = null; finishRun(true); return; }
        var node = document.getElementById('tleft');
        if (node) node.textContent = fmtTime(left);
      }, 1000);
    }
  }

  /* ---------------- home ---------------- */
  function renderHome() {
    var wrap = el('div', 'screen');
    wrap.appendChild(header('كويزات', 'من أي PDF لاختبار في ثواني', []));

    var drop = el('div', 'drop');
    drop.appendChild(el('div', 'drop-icon', ICON.upload));
    drop.appendChild(el('div', 'drop-title', 'حط ملف PDF هنا'));
    drop.appendChild(el('div', 'drop-sub', 'هنقرا النص ونعملك منه أسئلة، وكل حاجة بتتحفظ على جهازك'));
    drop.appendChild(el('div', 'note', 'من غير نت · من غير حساب'));
    drop.addEventListener('click', function () { $('#file').click(); });
    ['dragenter', 'dragover'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.style.borderColor = 'rgba(255,255,255,.3)'; });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.style.borderColor = ''; });
    });
    drop.addEventListener('drop', function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) handleFile(f);
    });
    wrap.appendChild(drop);

    var sets = loadSets();
    var repaired = false;
    sets.forEach(function (s) {
      if (badTitle(s.title)) {
        var cand = cleanFileName(s.fileName || '');
        s.title = badTitle(cand) ? 'كويز من الملف' : cand;
        repaired = true;
      }
    });
    if (repaired) saveSets(sets);
    wrap.appendChild(el('div', 'section-label', sets.length ? 'الكويزات المحفوظة' : ''));
    if (!sets.length) {
      var empty = el('div', 'empty');
      empty.appendChild(el('div', 'empty-icon', ICON.quiz));
      empty.appendChild(el('b', '', 'لسه مفيش كويزات'));
      empty.appendChild(el('p', '', 'أول ما تعمل كويز من ملف، هيتحفظ هنا وترجعله في أي وقت.'));
      wrap.appendChild(empty);
    } else {
      var list = el('div', 'stack');
      sets.forEach(function (s) { list.appendChild(savedCard(s)); });
      wrap.appendChild(list);
    }
    var blank = el('button', 'btn ghost', 'اعمل كويز بنفسك');
    blank.addEventListener('click', function () {
      var set = {
        id: 's' + Date.now().toString(36), title: 'كويز جديد', fileName: '', pages: 0, lang: 'ar',
        createdAt: new Date().toISOString(),
        questions: [{ id: uid(), type: 'mcq', q: '', options: ['', '', '', ''], answer: null, pending: true }],
        sections: null, partResults: {}, lastResult: null, timer: 0, doc: null
      };
      upsertSet(set);
      state.editing = set.questions[0].id;
      go('editor', { set: set });
    });
    wrap.appendChild(blank);
    var imp = el('button', 'btn ghost', 'استورد كويز من ملف');
    imp.addEventListener('click', function () { $('#import-file').click(); });
    wrap.appendChild(imp);
    wrap.appendChild(el('div', 'status', 'محفوظ على جهازك فقط · بيشتغل بدون نت'));
    return wrap;
  }

  function savedCard(s) {
    var c = el('div', 'card quiz-card');
    var top = el('div', 'quiz-card-top');
    top.appendChild(el('div', 'quiz-badge', ICON.quiz));
    var meta = el('div', 'quiz-meta');
    var nameEl = el('div', 'quiz-name', esc(s.title || 'كويز'));
    nameEl.setAttribute('dir', 'auto');
    meta.appendChild(nameEl);
    var bits = [ar(s.questions.length) + ' سؤال'];
    if (s.sections && s.sections.length > 1) bits.push(ar(s.sections.length) + ' أقسام');
    if (s.lastResult) bits.push('آخر نتيجة ' + ar(s.lastResult.correct) + '/' + ar(s.lastResult.total));
    if (s.timer) bits.push(timerLabel(s.timer));
    meta.appendChild(el('div', 'quiz-info', esc(bits.join(' · '))));
    top.appendChild(meta);
    c.appendChild(top);

    var row = el('div', 'row');
    var start = el('button', 'btn slim', (s.sections && s.sections.length > 1) ? 'اختار قسم' : 'ابدأ');
    start.addEventListener('click', function () { startSet(s); });
    var more = el('button', 'btn slim ghost', 'خيارات');
    more.addEventListener('click', function () { openCardSheet(s, nameEl, meta); });
    row.appendChild(start); row.appendChild(more);
    c.appendChild(row);
    return c;
  }

  /* ---------------- the original file ---------------- */
  function idbOpen() {
    return new Promise(function (res, rej) {
      var rq = indexedDB.open('quiz-files', 1);
      rq.onupgradeneeded = function () { try { rq.result.createObjectStore('files'); } catch (e) {} };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error); };
    });
  }
  function idbPut(key, blob) {
    return idbOpen().then(function (db) {
      return new Promise(function (res) {
        var tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').put(blob, key);
        tx.oncomplete = function () { res(true); };
        tx.onerror = function () { res(false); };
      });
    }).catch(function () { return false; });
  }
  function idbGet(key) {
    return idbOpen().then(function (db) {
      return new Promise(function (res) {
        var tx = db.transaction('files', 'readonly');
        var g = tx.objectStore('files').get(key);
        g.onsuccess = function () { res(g.result || null); };
        g.onerror = function () { res(null); };
      });
    }).catch(function () { return null; });
  }

  function openPdf(set) {
    var show = function (blob) {
      if (!blob) { toast('الملف الأصلي مش محفوظ، حمّله تاني'); return; }
      try { state.pdfUrl = URL.createObjectURL(blob); } catch (e) { toast('مش قادر أفتح الملف'); return; }
      state.pdfTitle = set.title || set.fileName || 'الملف الأصلي';
      go('pdf');
    };
    if (state.doc && state.doc.file && (!set.fileName || set.fileName === state.doc.fileName)) { show(state.doc.file); return; }
    idbGet(set.id).then(show);
  }

  function renderPdf() {
    var wrap = el('div', 'screen');
    wrap.appendChild(header('الملف الأصلي', state.pdfTitle || '', [iconBtn('close', 'رجوع', function () {
      if (state.pdfUrl) { try { URL.revokeObjectURL(state.pdfUrl); } catch (e) {} state.pdfUrl = null; }
      go('home');
    })]));
    if (!state.pdfUrl) { wrap.appendChild(el('div', 'note', 'الملف مش محفوظ. حمّله تاني من الرئيسية.')); return wrap; }
    var fr = el('iframe', 'pdf-frame');
    fr.src = state.pdfUrl;
    fr.setAttribute('title', 'PDF');
    wrap.appendChild(fr);
    wrap.appendChild(el('div', 'note', 'ده الملف اللي الكويز اتعمل منه.'));
    return wrap;
  }

  /* ---------------- share a quiz ---------------- */
  function exportSet(s) {
    var data = { app: 'quiz', v: 1, title: s.title || 'كويز', lang: s.lang || 'ar', pages: s.pages || 0, timer: s.timer || 0, sections: s.sections || null, questions: s.questions };
    var name = String(s.title || 'quiz').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 40) + '.quiz.json';
    var blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    var file = null;
    try { file = new File([blob], name, { type: 'application/json' }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: s.title || 'كويز' }).catch(function () {});
      return;
    }
    var a = el('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    toast('نزل ملف الكويز، ابعته لأي حد');
  }

  function importQuiz(file) {
    if (!file) return;
    var rd = new FileReader();
    rd.onload = function () {
      var data = null;
      try { data = JSON.parse(rd.result); } catch (e) { toast('الملف ده مش كويز'); return; }
      if (!data || !Array.isArray(data.questions) || !data.questions.length) { toast('الملف ده مش كويز'); return; }
      var set = {
        id: 's' + Date.now().toString(36),
        title: String(data.title || 'كويز مستورد').slice(0, 80),
        fileName: '',
        pages: data.pages || 0,
        lang: data.lang || 'ar',
        createdAt: new Date().toISOString(),
        questions: data.questions,
        sections: data.sections || null,
        partResults: {},
        lastResult: null,
        timer: data.timer || 0,
        doc: null
      };
      upsertSet(set);
      toast('اتضاف الكويز');
      render();
    };
    rd.onerror = function () { toast('مش قادر أقرا الملف'); };
    rd.readAsText(file);
  }

  function openCardSheet(s, nameEl, meta) {
    var back = el('div', 'sheet-back');
    var sheet = el('div', 'sheet');
    sheet.appendChild(el('div', 'sheet-title', esc(s.title || 'كويز')));
    function item(label, cls, fn) {
      var b = el('button', 'sheet-item' + (cls ? ' ' + cls : ''), label);
      b.addEventListener('click', function () { back.remove(); fn(); });
      sheet.appendChild(b);
    }
    item('تسمية', '', function () {
      var inp = el('input', 'tin');
      inp.value = s.title || '';
      inp.setAttribute('dir', 'auto');
      meta.replaceChild(inp, nameEl);
      try { inp.focus(); inp.select(); } catch (e) {}
      var done = function () {
        var v = String(inp.value || '').trim();
        if (v && v !== s.title) { s.title = v; upsertSet(s); }
        render();
      };
      inp.addEventListener('blur', done);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); done(); } });
    });
    item('تعديل الأسئلة', '', function () { go('editor', { set: JSON.parse(JSON.stringify(s)) }); });
    if (s.doc || s.fileName) item('افتح الملف الأصلي', '', function () { openPdf(s); });
    item('شارك الكويز', '', function () { exportSet(s); });
    var nMis = (s.lastResult && s.lastResult.mistakes) ? s.lastResult.mistakes.length : 0;
    if (nMis) item('راجع أخطاء آخر مرة (' + ar(nMis) + ')', '', function () { go('mistakes', { set: s }); });
    item('حذف', 'danger', function () {
      if (!confirm('تمسح الكويز ده؟')) return;
      removeSet(s.id);
      render();
    });
    item('إلغاء', 'ghost', function () {});
    back.appendChild(sheet);
    back.addEventListener('click', function (e) { if (e.target === back) back.remove(); });
    document.body.appendChild(back);
  }

  // deleting questions keeps the sections consecutive
  function resplit(set) {
    if (set.sections && set.sections.length) {
      var n = set.sections.length;
      set.sections = buildPlan(set.questions.length, 'n', n, 0).map(function (c) {
        return { label: 'قسم ' + ar(c.index + 1), qFrom: c.qFrom, qTo: c.qTo, count: c.count };
      });
      set.partResults = {};
    }
  }

  /* ---------------- extract ---------------- */
  function renderExtract() {
    var wrap = el('div', 'screen');
    wrap.appendChild(header('بنقرا الملف', state.doc ? shortName(state.doc.fileName) : '', [iconBtn('close', 'إلغاء', function () { state.busy = false; go('home'); })]));
    var c = el('div', 'card');
    var p = el('div', 'progress-wrap');
    p.appendChild(el('div', 'progress-txt', '<span id="ex-txt">جاري الفتح…</span><span id="ex-pct">٠٪</span>'));
    var bar = el('div', 'bar gold');
    bar.appendChild(el('i', '')); bar.firstChild.style.width = '4%';
    bar.id = 'ex-bar';
    p.appendChild(bar);
    c.appendChild(p);
    wrap.appendChild(c);
    wrap.appendChild(el('div', 'note', 'كل حاجة بتحصل على جهازك، الملف مش بيترفع لأي مكان.'));
    return wrap;
  }

  function setProgress(done, total) {
    var t = $('#ex-txt'), pct = $('#ex-pct'), bar = $('#ex-bar > i');
    var p = total ? Math.round(done / total * 100) : 0;
    if (t) t.textContent = 'بنقرا الصفحة ' + ar(done) + ' من ' + ar(total);
    if (pct) pct.textContent = ar(p) + '٪';
    if (bar) bar.style.width = Math.max(4, p) + '%';
  }

  // the quiz is named after the subject, not the file: the first pages usually
  // carry the material's title, so pick the strongest short line from them
  function cleanFileName(n) {
    return String(n || '').replace(/\.pdf$/i, '')
      .replace(/[_]+/g, ' ')
      .replace(/\b\d{5,}\b/g, ' ')
      .replace(/\b[0-9a-f]{8,}\b/gi, ' ')
      .replace(/\s*[-–—]\s*\d{4}\s*-\s*\d{4}\s*/g, ' ')
      .replace(/\s+/g, ' ').trim().slice(0, 60) || 'كويز';
  }

  function badTitle(s) {
    s = String(s || '');
    if (!s.trim()) return true;
    if (looksReversed(s)) return true;
    if (/[\uFB50-\uFDFF\uFE70-\uFEFF]/.test(s)) return true;
    return false;
  }

  function detectTitle(lines, pages, fileName) {
    var FILLER = /^(مراجعة|مراجعه|تجميع|بنوك|بنك|أسئلة|اسئلة|امتحان|امتحانات|مذكرة|ملخص|محاضرة|شرح|نموذج|ملف|موضوعات|مرتبة|pdf|review|notes|note|summary|questions|question|exam|exams|lecture|lectures|worksheet|handout|chapter|unit|test|bank|collection|compiled|answers)$/i;
    var cands = [];
    for (var i = 0; i < lines.length && i < 140; i++) {
      var pg = pages[i] || 1;
      if (pg > 3) break;
      var raw = tidy(lines[i]).replace(/[»«"']/g, '').trim();
      if (raw.length < 6 || raw.length > 72) continue;
      if (/^[\d٠-٩\s.\-–—:()]+$/.test(raw)) continue;
      if (/الإجابة\s*الصحيحة|[✓✔√✗×]/.test(raw)) continue;
      if (/^\s*س\s*[٠-٩0-9]+\s*[:.]/.test(raw) || /^\s*[أ-د]\s*[.)\-]\s/.test(raw) || /^\s*([0-9]{1,3}|[A-Da-d])\s*[.)\-]\s+\S/.test(raw)) break;   // the title comes before the questions
      if (badTitle(raw)) continue;
      var ws = words(raw);
      if (ws.length > 8) continue;
      var letters = (raw.match(/[\u0621-\u064Aa-zA-Z]/g) || []).length;
      if (letters / raw.length < 0.62) continue;
      var bad = ws.filter(function (w) { return FILLER.test(cleanToken(w)); }).length;
      var sc = 40 - i * 0.6 - bad * 12 + Math.min(letters, 40) * 0.35;
      if (bad === ws.length) sc -= 30;
      if (ws.length >= 2 && ws.length <= 5) sc += 8;
      if (/\d{4}/.test(raw)) sc -= 12;
      if (/^(هذا|هذه|ملاحظة|تنبيه|جميع الحقوق|حقوق|إعداد|اعداد الطالب)/.test(raw)) sc -= 40;
      if (/(بنك|مراجعة|مراجعه|ملخص|مذكرة)/.test(raw)) sc += 14;
      if (/[:：]\s*$/.test(raw)) sc -= 20;                                  // a heading, not a title
      if (/^(أول|اول|ثاني|ثالث|رابع|خامس|سادس)\s*[ًا]?\s*:|أسئلة|اسئلة|اختيار من متعدد|صح أم خطأ/.test(raw)) sc -= 25;
      cands.push({ s: raw, sc: sc });
    }
    cands.sort(function (a, b) { return b.sc - a.sc; });
    if (cands.length && cands[0].s.length >= 6 && cands[0].sc > 0) return cands[0].s;
    return cleanFileName(fileName);
  }

  // how many questions each part holds, and the question numbers it covers
  function sectionStats(d, ranges) {
    var key = (ranges || []).map(function (r) { return r.from + '-' + r.to; }).join(',') + '|' + (d.lang || 'ar');
    if (d._statsKey === key && d._stats) return d._stats;
    var lines = d.lines || [], pages = d.linePages || [], lang = d.lang || 'ar';
    var cum = 0, list = [];
    (ranges || []).forEach(function (r) {
      var info = analyzeLines(lines, pages, r.from, r.to, lang);
      var n = info.bank + info.tfBank;
      if (!n) n = info.sentences;
      list.push({ from: r.from, to: r.to, count: n, qFrom: cum + 1, qTo: cum + n });
      cum += n;
    });
    var total = cum;
    if (!list.length) {
      var a = analyzeLines(lines, pages, 0, 0, lang);
      total = (a.bank + a.tfBank) || a.sentences;
    }
    d._statsKey = key;
    d._stats = { list: list, total: total };
    return d._stats;
  }

  function handleFile(file) {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') { toast('ده مش ملف PDF'); return; }
    if (file.size > 80 * 1024 * 1024) { toast('الملف كبير أوي'); return; }
    state.doc = { fileName: file.name, title: cleanFileName(file.name), lang: 'ar', file: file };
    state.busy = true;
    go('extract');
    var reader = new FileReader();
    reader.onload = function () {
      extractPdf(reader.result, function (p, total) { if (state.busy) setProgress(p, total); })
        .then(function (res) {
          if (!state.busy) return;
          if (res.chars < 200) { failDoc('الملف ده صور مش نص، مفيش كلام أقدر أقراه. جرّب PDF فيه نص قابل للتحديد.'); return; }
          state.doc.lines = res.lines;
          state.doc.linePages = res.linePages || [];
          state.doc.pages = res.pages;
          state.doc.chars = res.chars;
          state.doc.lang = res.lang || 'ar';
          state.doc.title = detectTitle(res.lines, res.linePages || [], file.name);
          state.doc._stats = null;
          state.section = { kind: 'all' };
          state.doc.lineMarked = res.lineMarked || [];
          try { state.doc.info = analyzeLines(res.lines, res.linePages || [], 0, 0, state.doc.lang, state.doc.lineMarked); } catch (e) { state.doc.info = null; }
          go('setup');
        })
        .catch(function (err) {
          if (!state.busy) return;
          var m = String(err && err.message || err);
          if (/password/i.test(m)) failDoc('الملف محمي بكلمة سر. شيل الحماية وجرّب تاني.');
          else if (/InvalidPDF|Invalid PDF/i.test(m)) failDoc('الملف مش سليم أو مش PDF حقيقي.');
          else failDoc('حصلت مشكلة وأنا بقرا الملف. جرّب ملف تاني.');
        });
    };
    reader.onerror = function () { failDoc('مش قادر أفتح الملف من الجهاز.'); };
    reader.readAsArrayBuffer(file);
  }

  function failDoc(msg) {
    state.busy = false;
    var wrap = el('div', 'screen');
    wrap.appendChild(header('مش هينفع', state.doc && state.doc.fileName, [iconBtn('close', 'رجوع', function () { go('home'); })]));
    wrap.appendChild(el('div', 'err', esc(msg)));
    var b = el('button', 'btn ghost', 'رجوع');
    b.addEventListener('click', function () { go('home'); });
    wrap.appendChild(b);
    root.innerHTML = ''; root.appendChild(wrap);
  }

  /* ---------------- setup ---------------- */
  // split the questions themselves into consecutive chunks: 200 questions in 10 parts
  // is 1-20, 21-40, ... and a count that does not divide evenly spreads the remainder.
  function buildPlan(total, mode, n, per) {
    total = Math.max(0, total | 0);
    if (total < 2) return [];
    var parts = mode === 'per' ? Math.ceil(total / Math.max(1, per | 0)) : Math.max(2, n | 0);
    parts = Math.max(1, Math.min(parts, total));
    var base = Math.floor(total / parts), extra = total % parts, at = 1, out = [];
    for (var i = 0; i < parts; i++) {
      var size = base + (i < extra ? 1 : 0);
      out.push({ index: i, qFrom: at, qTo: at + size - 1, count: size });
      at += size;
    }
    return out;
  }

  function makeSections(pages, n) {
    var out = [], total = Math.max(1, pages | 0);
    var size = Math.ceil(total / n);
    for (var i = 0; i < n; i++) {
      var from = i * size + 1, to = Math.min(total, (i + 1) * size);
      if (from > total) break;
      out.push({ from: from, to: to, label: 'الجزء ' + ar(i + 1) });
    }
    return out;
  }

  function currentRange(d) {
    var sec = state.section;
    if (!sec || sec.kind === 'all') return { from: 0, to: 0, label: '' };
    return sec;
  }

  function renderSetup() {
    var d = state.doc || {};
    var s = state.settings;
    var lang = d.lang || 'ar';
    var wrap = el('div', 'screen');
    wrap.appendChild(header('ظبط الكويز', d.title || cleanFileName(d.fileName), [iconBtn('close', 'رجوع', function () { go('home'); })]));

    var info = analyzeLines(d.lines || [], d.linePages || [], 0, 0, lang, d.lineMarked);
    var avail = {
      tf: info.tfBank > 0 || info.sentences > 0,
      mcq: info.bank > 0 || info.sentences > 0,
      fill: info.sentences > 0
    };
    var useTypes = { tf: s.types.tf && avail.tf, mcq: s.types.mcq && avail.mcq, fill: s.types.fill && avail.fill };
    var pool = [];
    try {
      pool = generateQuiz(d.lines || [], d.linePages || [], { count: 'all', types: useTypes, lang: lang, marked: d.lineMarked }).questions || [];
    } catch (e) { pool = []; }
    var total = pool.length;
    var maxParts = Math.floor(total / 3);            // at least three questions in a section
    var clampedN = Math.min(s.splitN, Math.max(2, maxParts));
    var chunks = (s.splitOn && total >= 6)
      ? buildPlan(total, s.splitMode, clampedN, Math.max(3, s.splitPer))
      : [];

    // --- the file, the subject name we found, and what came out of it ---
    var card0 = el('div', 'card');
    var fc = el('div', 'file-chip');
    fc.innerHTML = ICON.pdf + '<span>' + esc(d.fileName || '') + '</span>';
    card0.appendChild(fc);
    var meta = el('div', 'meta-row');
    meta.appendChild(el('span', 'chip', ar(d.pages || 0) + ' صفحة'));
    meta.appendChild(el('span', 'chip', ar(d.chars || 0) + ' حرف'));
    meta.appendChild(el('span', 'chip ok', lang === 'en' ? 'English' : 'عربي'));
    meta.appendChild(el('span', 'chip', ar(total) + ' سؤال'));
    card0.appendChild(meta);
    var nf = el('div', 'field col');
    nf.appendChild(el('div', 'field-label', 'اسم الكويز'));
    var ni = el('input', 'tin');
    ni.setAttribute('dir', 'auto');
    ni.value = d.title || '';
    ni.addEventListener('input', function () { d.title = ni.value; });
    nf.appendChild(ni);
    nf.appendChild(el('div', 'field-hint', 'الاسم من الملف نفسه (اسم المادة) مش من اسم الملف — وتقدر تغيّره.'));
    card0.appendChild(nf);
    wrap.appendChild(card0);

    // --- types ---
    var typeCard = el('div', 'card');
    typeCard.appendChild(el('div', 'field-label', 'نوع الأسئلة'));
    var types = [
      { k: 'tf', name: 'صح أم خطأ', hint: 'جملة تحكم عليها صح أو غلط' },
      { k: 'mcq', name: 'اختيار من متعدد', hint: 'أربع اختيارات وفيها إجابة صح' },
      { k: 'fill', name: 'أكمل الفراغ', hint: 'تكتب الكلمة الناقصة بنفسك' }
    ];
    types.forEach(function (t) {
      var f = el('div', 'field');
      var l = el('div', '');
      l.appendChild(el('div', 'field-label', t.name));
      l.appendChild(el('div', 'field-hint', avail[t.k] ? t.hint : 'مش موجود في الملف ده'));
      f.appendChild(l);
      var sw = el('div', 'switch' + (s.types[t.k] && avail[t.k] ? ' on' : '') + (avail[t.k] ? '' : ' off'));
      sw.setAttribute('role', 'switch');
      sw.setAttribute('tabindex', '0');
      function toggle() {
        if (!avail[t.k]) return;
        s.types[t.k] = !s.types[t.k];
        saveSettings(s);
        render();
      }
      sw.addEventListener('click', toggle);
      sw.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
      f.appendChild(sw);
      typeCard.appendChild(f);
    });
    wrap.appendChild(typeCard);

    // --- split the questions into consecutive sections ---
    var splitCard = el('div', 'card');
    var fs = el('div', 'field');
    var ls = el('div', '');
    ls.appendChild(el('div', 'field-label', 'قسّم الأسئلة لأقسام'));
    ls.appendChild(el('div', 'field-hint', s.splitOn ? 'كل قسم أسئلة متتالية، وتمتحنهم واحد ورا التاني' : 'امتحن الأسئلة كلها مرة واحدة'));
    fs.appendChild(ls);
    var sws = el('div', 'switch' + (s.splitOn ? ' on' : ''));
    sws.setAttribute('role', 'switch');
    sws.setAttribute('tabindex', '0');
    function toggleSplit() {
      s.splitOn = !s.splitOn;
      saveSettings(s);
      render();
    }
    sws.addEventListener('click', toggleSplit);
    sws.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleSplit(); } });
    fs.appendChild(sws);
    splitCard.appendChild(fs);

    if (s.splitOn) {
      var fm = el('div', 'field col');
      fm.appendChild(el('div', 'field-label', 'طريقة التقسيم'));
      var seg = el('div', 'seg');
      var sb1 = el('button', s.splitMode === 'n' ? 'on' : '', 'بعدد الأقسام');
      var sb2 = el('button', s.splitMode === 'per' ? 'on' : '', 'أسئلة لكل قسم');
      sb1.addEventListener('click', function () { s.splitMode = 'n'; saveSettings(s); render(); });
      sb2.addEventListener('click', function () { s.splitMode = 'per'; saveSettings(s); render(); });
      seg.appendChild(sb1); seg.appendChild(sb2);
      fm.appendChild(seg);
      splitCard.appendChild(fm);

      var fv = el('div', 'field');
      var lv = el('div', '');
      lv.appendChild(el('div', 'field-label', s.splitMode === 'n' ? 'عدد الأقسام' : 'عدد الأسئلة في القسم'));
      lv.appendChild(el('div', 'field-hint', s.splitMode === 'n' ? 'من ٢ لـ ٢٠ قسم' : 'من ٥ لـ ١٠٠ سؤال'));
      fv.appendChild(lv);
      var stv = el('div', 'stepper');
      var vm = el('button', '', '−');
      var vv = el('div', 'val', ar(s.splitMode === 'n' ? s.splitN : s.splitPer));
      var vp = el('button', '', '+');
      vm.addEventListener('click', function () {
        if (s.splitMode === 'n') s.splitN = Math.max(2, s.splitN - 1);
        else s.splitPer = Math.max(5, s.splitPer - 5);
        saveSettings(s); render();
      });
      vp.addEventListener('click', function () {
        if (s.splitMode === 'n') s.splitN = Math.min(20, s.splitN + 1);
        else s.splitPer = Math.min(100, s.splitPer + 5);
        saveSettings(s); render();
      });
      stv.appendChild(vm); stv.appendChild(vv); stv.appendChild(vp);
      fv.appendChild(stv);
      splitCard.appendChild(fv);
    }
    wrap.appendChild(splitCard);

    // --- the plan, section by section ---
    if (s.splitOn) {
      var pc = el('div', 'card');
      pc.appendChild(el('div', 'field-label', 'الأقسام'));
      if (!chunks.length) {
        pc.appendChild(el('div', 'field-hint', 'الأسئلة قليلة على التقسيم — محتاج ٦ أسئلة على الأقل. الكويز هيتعمل كله مرة واحدة.'));
      } else {
        var counts = chunks.map(function (c) { return c.count; });
        var sameSize = counts.every(function (c) { return c === counts[0]; });
        if (s.splitMode === 'n' && s.splitN > clampedN) {
          pc.appendChild(el('div', 'field-hint', 'أقصى عدد أقسام للأسئلة دي ' + ar(clampedN) + ' قسم.'));
        }
        pc.appendChild(el('div', 'field-hint', ar(chunks.length) + ' أقسام · ' +
          (sameSize ? ('كل قسم ' + ar(counts[0]) + ' سؤال') : ('من ' + ar(Math.min.apply(null, counts)) + ' لـ ' + ar(Math.max.apply(null, counts)) + ' سؤال')) +
          ' · إجمالي ' + ar(total)));
        var plist = el('div', 'parts-list');
        chunks.slice(0, 12).forEach(function (c, i) {
          var row = el('div', 'part-row');
          row.appendChild(el('div', 'part-row-name', 'قسم ' + ar(i + 1)));
          row.appendChild(el('div', 'part-row-range', 'س ' + ar(c.qFrom) + '-' + ar(c.qTo)));
          row.appendChild(el('div', 'part-row-count', ar(c.count) + ' سؤال'));
          plist.appendChild(row);
        });
        if (chunks.length > 12) plist.appendChild(el('div', 'note', 'و ' + ar(chunks.length - 12) + ' قسم كمان'));
        pc.appendChild(plist);
      }
      wrap.appendChild(pc);
    }

    // --- count (only when the quiz is taken whole) ---
    if (!s.splitOn) {
      var card = el('div', 'card');
      card.appendChild(el('div', 'field-label', 'الأسئلة'));
      var bits = [];
      if (info.bank) bits.push(ar(info.bank) + ' اختيار');
      if (info.tfBank) bits.push(ar(info.tfBank) + ' صح/خطأ');
      if (info.sentences) bits.push(ar(info.sentences) + ' جملة');
      if (bits.length) card.appendChild(el('div', 'field-hint', bits.join(' · ')));

      var f1 = el('div', 'field');
      var l1 = el('div', '');
      l1.appendChild(el('div', 'field-label', 'عدد الأسئلة'));
      l1.appendChild(el('div', 'field-hint', total ? ('متاح ' + ar(total) + ' سؤال') : 'مفيش أسئلة بالنوع المختار'));
      f1.appendChild(l1);
      var right1 = el('div', 'stack-h');
      var st = el('div', 'stepper');
      var minus = el('button', '', '−');
      var val = el('div', 'val', s.count === 'all' ? 'كل' : ar(s.count));
      var plus = el('button', '', '+');
      minus.addEventListener('click', function () {
        var cur = s.count === 'all' ? total : s.count;
        s.count = Math.max(5, cur - 5);
        if (total && s.count > total) s.count = total;
        val.textContent = ar(s.count);
        saveSettings(s);
      });
      plus.addEventListener('click', function () {
        var cur = s.count === 'all' ? total : s.count;
        s.count = cur + 5;
        if (total && s.count > total) s.count = total;
        val.textContent = ar(s.count);
        saveSettings(s);
      });
      st.appendChild(minus); st.appendChild(val); st.appendChild(plus);
      right1.appendChild(st);
      f1.appendChild(right1);
      card.appendChild(f1);

      var allBtn = el('button', 'chip-btn wide' + (s.count === 'all' ? ' on' : ''), 'كل الأسئلة' + (total ? ' (' + ar(total) + ')' : ''));
      allBtn.addEventListener('click', function () {
        s.count = s.count === 'all' ? 10 : 'all';
        saveSettings(s);
        render();
      });
      card.appendChild(allBtn);
      wrap.appendChild(card);
    }

    // --- timer ---
    var tcard = el('div', 'card');
    var ft = el('div', 'field');
    var lt = el('div', '');
    lt.appendChild(el('div', 'field-label', 'وقت للامتحان'));
    lt.appendChild(el('div', 'field-hint', s.timerOn ? 'لما الوقت يخلص، الكويز يقفل ويطلع النتيجة' : 'من غير وقت'));
    ft.appendChild(lt);
    var swt = el('div', 'switch' + (s.timerOn ? ' on' : ''));
    swt.setAttribute('role', 'switch');
    swt.setAttribute('tabindex', '0');
    swt.addEventListener('click', function () { s.timerOn = !s.timerOn; saveSettings(s); render(); });
    ft.appendChild(swt);
    tcard.appendChild(ft);

    if (s.timerOn) {
      var tseg = el('div', 'seg');
      var tb1 = el('button', s.timerMode === 'total' ? 'on' : '', 'وقت للكويز كله');
      var tb2 = el('button', s.timerMode === 'perq' ? 'on' : '', 'وقت لكل سؤال');
      tb1.addEventListener('click', function () { s.timerMode = 'total'; saveSettings(s); render(); });
      tb2.addEventListener('click', function () { s.timerMode = 'perq'; saveSettings(s); render(); });
      tseg.appendChild(tb1); tseg.appendChild(tb2);
      var tmf = el('div', 'field col');
      tmf.appendChild(el('div', 'field-label', 'طريقة الوقت'));
      tmf.appendChild(tseg);
      tcard.appendChild(tmf);

      var stm = el('div', 'stepper');
      var mm = el('button', '', '−');
      var vv2 = el('div', 'val', s.timerMode === 'total' ? (ar(s.timerMin) + ' د') : (ar(s.timerPerQ) + ' ث'));
      var pp = el('button', '', '+');
      mm.addEventListener('click', function () {
        if (s.timerMode === 'total') s.timerMin = Math.max(5, s.timerMin - 5);
        else s.timerPerQ = Math.max(15, s.timerPerQ - 15);
        saveSettings(s); render();
      });
      pp.addEventListener('click', function () {
        if (s.timerMode === 'total') s.timerMin = Math.min(180, s.timerMin + 5);
        else s.timerPerQ = Math.min(300, s.timerPerQ + 15);
        saveSettings(s); render();
      });
      stm.appendChild(mm); stm.appendChild(vv2); stm.appendChild(pp);
      var fm2 = el('div', 'field');
      var lm = el('div', '');
      lm.appendChild(el('div', 'field-label', s.timerMode === 'total' ? 'المدة' : 'الوقت لكل سؤال'));
      var perRun = s.splitOn && chunks.length ? chunks[0].count : (total || 10);
      lm.appendChild(el('div', 'field-hint', s.timerMode === 'total'
        ? 'الوقت نفسه لكل قسم'
        : (ar(perRun) + ' سؤال × ' + ar(s.timerPerQ) + ' ثانية ≈ ' + ar(Math.round(perRun * s.timerPerQ / 60)) + ' دقيقة' + ((s.splitOn && chunks.length > 1) ? ' لكل قسم' : ''))));
      fm2.appendChild(lm);
      fm2.appendChild(stm);
      tcard.appendChild(fm2);
    }
    wrap.appendChild(tcard);

    var makeN = s.splitOn ? total : (s.count === 'all' ? total : Math.min(s.count, total || s.count));
    var summary = (s.splitOn && chunks.length > 1)
      ? (ar(chunks.length) + ' أقسام · ' + ar(total) + ' سؤال')
      : ('هتعمل ' + ar(s.splitOn ? total : makeN) + ' سؤال');
    if (s.timerOn) summary += s.timerMode === 'total' ? (' · ' + ar(s.timerMin) + ' دقيقة') : (' · ' + ar(s.timerPerQ) + ' ثانية لكل سؤال');
    var actbar = el('div', 'actionbar');
    actbar.appendChild(el('div', 'actionbar-note', esc(summary)));
    var genBtn = el('button', 'btn', (s.splitOn && chunks.length > 1) ? 'اعمل الكويز بأقسامه' : (s.count === 'all' && !s.splitOn ? 'ابدأ كل الأسئلة' : 'اعمل الكويز'));
    genBtn.addEventListener('click', function () {
      var use = { tf: s.types.tf && avail.tf, mcq: s.types.mcq && avail.mcq, fill: s.types.fill && avail.fill };
      if (!use.tf && !use.mcq && !use.fill) { toast('اختار نوع سؤال متاح في الملف ده'); return; }
      var title = String(d.title || '').trim() || cleanFileName(d.fileName);
      var questions, sections = null;
      if (s.splitOn && chunks.length > 1) {
        questions = pool;
        sections = chunks.map(function (c) { return { label: 'قسم ' + ar(c.index + 1), qFrom: c.qFrom, qTo: c.qTo, count: c.count }; });
      } else {
        var res = s.splitOn ? { questions: pool } : generateQuiz(d.lines || [], d.linePages || [], { count: s.count, types: use, lang: lang, marked: d.lineMarked });
        if (!res.questions.length) { toast('مفيش أسئلة كفاية، جرّب نوع تاني'); return; }
        questions = res.questions;
      }
      var set = {
        id: 's' + Date.now().toString(36),
        title: title,
        fileName: d.fileName || '',
        pages: d.pages || 0,
        lang: lang,
        createdAt: new Date().toISOString(),
        questions: questions,
        sections: sections,
        partResults: {},
        lastResult: null,
        timer: s.timerOn ? (s.timerMode === 'perq' ? { mode: 'perq', value: s.timerPerQ } : { mode: 'total', value: s.timerMin }) : 0,
        doc: (d.lines && d.lines.length && d.lines.length <= 6000) ? { lines: d.lines, linePages: d.linePages, lineMarked: d.lineMarked, pages: d.pages, fileName: d.fileName, title: title, lang: lang } : null
      };
      upsertSet(set);
      if (state.doc && state.doc.file) idbPut(set.id, state.doc.file);
      go('editor', { set: JSON.parse(JSON.stringify(set)) });
    });
    actbar.appendChild(genBtn);
    wrap.appendChild(actbar);
    wrap.appendChild(el('div', 'note', s.splitOn
      ? 'الأسئلة بتتقسم بالترتيب: قسم ١ من أول سؤال، وبعده قسم ٢، لحد آخر سؤال في الملف.'
      : (s.count === 'all' ? 'كل الأسئلة من أول الملف لآخره.' : 'الأسئلة بتتوزع على صفحات الملف كلها.')));
    return wrap;
  }

  /* ---------------- editor ---------------- */
  var TYPE_LABEL = { tf: 'صح/خطأ', mcq: 'اختيار', fill: 'فراغ' };

  function renderEditor() {
    var set = state.set;
    if (!set) { go('home'); return el('div'); }
    var wrap = el('div', 'screen');
    wrap.appendChild(header('الأسئلة', ar(set.questions.length) + ' سؤال' + (set.sections && set.sections.length > 1 ? ' · ' + ar(set.sections.length) + ' أقسام' : ''), [
      (set.doc || set.fileName) ? iconBtn('pdf', 'الملف الأصلي', function () { openPdf(set); }) : null,
      iconBtn('close', 'رجوع', function () { go('home'); })
    ]));

    var list = el('div', 'stack');
    set.questions.forEach(function (q, i) {
      list.appendChild(qCard(q, i));
    });
    wrap.appendChild(list);

    var weakCount = set.questions.filter(function (q) { return q.weak; }).length;
    if (weakCount) {
      var dw = el('button', 'btn ghost', 'امسح الأسئلة الضعيفة (' + ar(weakCount) + ')');
      dw.style.color = '#f0c96a';
      dw.addEventListener('click', function () {
        set.questions = set.questions.filter(function (q) { return !q.weak; });
        resplit(set);
        upsertSet(set);
        render();
      });
      wrap.appendChild(dw);
    }

    var addRow = el('div', 'row');
    [['mcq', 'ضيف اختيار'], ['tf', 'ضيف صح/خطأ'], ['fill', 'ضيف فراغ']].forEach(function (pair) {
      var b = el('button', 'btn ghost slim', '+ ' + pair[1]);
      b.addEventListener('click', function () {
        var q = pair[0] === 'mcq'
          ? { id: uid(), type: 'mcq', q: '', options: ['', '', '', ''], answer: null, pending: true }
          : pair[0] === 'tf'
            ? { id: uid(), type: 'tf', q: 'صح أم خطأ:\n', answer: null, pending: true }
            : { id: uid(), type: 'fill', q: 'اكتب الكلمة الناقصة:\n« ' + '»', answer: '', pending: true };
        set.questions.push(q);
        resplit(set);
        upsertSet(set);
        state.editing = q.id;
        render();
        window.scrollTo(0, 0);
      });
      addRow.appendChild(b);
    });
    wrap.appendChild(addRow);

    var pendingCount = set.questions.filter(function (q) { return q.answer == null || q.answer === ''; }).length;
    if (pendingCount) {
      var pc = el('div', 'card');
      pc.appendChild(el('div', 'field-label', ar(pendingCount) + ' سؤال محتاج إجابة'));
      pc.appendChild(el('div', 'field-hint', 'افتح السؤال واختار الإجابة الصح. لحد ما تحددها السؤال بيتسجل من غير تصحيح.'));
      var pb = el('button', 'btn slim', 'حدد الإجابات الناقصة');
      pb.addEventListener('click', function () {
        var first = set.questions.filter(function (q) { return q.answer == null || q.answer === ''; })[0];
        if (first) { state.editing = first.id; render(); window.scrollTo(0, 0); }
      });
      pc.appendChild(pb);
      wrap.appendChild(pc);
    }

    var start = el('button', 'btn', 'ابدأ الكويز');
    start.addEventListener('click', function () {
      if (!set.questions.length) { toast('مفيش أسئلة'); return; }
      upsertSet(set);
      startSet(set);
    });
    wrap.appendChild(start);

    var del = el('button', 'btn ghost', 'امسح الكويز كله');
    del.style.color = '#ffb4b4';
    del.addEventListener('click', function () {
      if (!confirm('تمسح الكويز ده خلاص؟')) return;
      removeSet(set.id);
      go('home');
    });
    wrap.appendChild(del);
    wrap.appendChild(el('div', 'status', 'التعديلات بتتحفظ لوحدها'));
    return wrap;
  }

  function qCard(q, i) {
    var card = el('div', 'qcard');
    if (state.editing === q.id) return qEditForm(q, i);

    var top = el('div', 'qcard-top');
    var chip = el('span', 'chip', TYPE_LABEL[q.type] || 'سؤال');
    var needsAnswer = (q.answer == null || q.answer === '');
    if (q.weak) {
      var w = el('span', 'chip gold', 'مش مضمون');
      w.style.marginInlineStart = '6px';
      var chips = el('div', 'qcard-actions');
      chips.appendChild(chip); chips.appendChild(w);
      var topLeft = chips;
    }
    var eb = el('button', 'round xs'); eb.innerHTML = ICON.edit; eb.setAttribute('aria-label', 'تعديل');
    if (needsAnswer) {
      var wa = el('span', 'chip gold', 'محتاج إجابة');
      wa.style.marginInlineStart = '6px';
      (typeof topLeft !== 'undefined' ? topLeft : (function () { var c = el('div', 'qcard-actions'); c.appendChild(chip); topLeft = c; return c; })()).appendChild(wa);
    }
    eb.addEventListener('click', function () { state.editing = q.id; render(); });
    var db = el('button', 'round xs'); db.innerHTML = ICON.trash; db.setAttribute('aria-label', 'حذف');
    db.addEventListener('click', function () {
      state.set.questions = state.set.questions.filter(function (x) { return x.id !== q.id; });
      resplit(state.set);
      upsertSet(state.set);
      render();
    });
    top.appendChild(typeof topLeft !== 'undefined' ? topLeft : (function () { var c = el('div', 'qcard-actions'); c.appendChild(chip); return c; })());
    var right = el('div', 'qcard-actions');
    right.appendChild(eb); right.appendChild(db);
    top.appendChild(right);
    card.appendChild(top);

    card.appendChild(el('div', 'qtext' + dirCls(q.q), dt(q.q)));
    if (q.type === 'mcq' && q.options) {
      var opts = el('div', 'opts');
      q.options.forEach(function (o, oi) {
        var row = el('div', 'opt' + (oi === q.answer ? ' correct' : ''));
        row.innerHTML = '<span class="mk">' + (oi === q.answer ? '✓' : '') + '</span><span>' + dt(o) + '</span>';
        opts.appendChild(row);
      });
      card.appendChild(opts);
    } else if (q.type === 'fill') {
      card.appendChild(el('div', 'answer-line', '<span>الإجابة:</span><b>' + dt(q.answer) + '</b>'));
    } else {
      card.appendChild(el('div', 'answer-line', '<span>الإجابة:</span><b>' + esc(rightText(q)) + '</b>'));
    }
    if (q.src) card.appendChild(el('div', 'qsrc' + dirCls(q.src), 'من الملف: ' + dt(q.src)));
    return card;
  }

  function qEditForm(q, i) {
    var card = el('div', 'qcard');
    var top = el('div', 'qcard-top');
    top.appendChild(el('span', 'chip', TYPE_LABEL[q.type] || 'سؤال'));
    card.appendChild(top);

    var form = el('div', 'edit-form');
    var ta = el('textarea', 'tin');
    ta.value = q.q; ta.rows = 3;
    form.appendChild(ta);

    if (q.type === 'tf') {
      var seg = el('div', 'seg');
      var yes = el('button', q.answer === true ? 'on' : '', 'صح');
      var no = el('button', q.answer === false ? 'on' : '', 'خطأ');
      yes.type = 'button'; no.type = 'button';
      yes.addEventListener('click', function () { q.answer = true; yes.classList.add('on'); no.classList.remove('on'); });
      no.addEventListener('click', function () { q.answer = false; no.classList.add('on'); yes.classList.remove('on'); });
      seg.appendChild(yes); seg.appendChild(no);
      form.appendChild(seg);
    } else if (q.type === 'mcq') {
      q.options = q.options || ['', '', '', ''];
      q.options.forEach(function (o, oi) {
        var row = el('div', 'opt-row');
        var pickb = el('button', 'pick' + (oi === q.answer ? ' on' : ''), oi === q.answer ? '✓' : '');
        pickb.type = 'button';
        pickb.addEventListener('click', function () {
          q.answer = oi;
          Array.prototype.forEach.call(row.parentNode.querySelectorAll('.pick'), function (p) { p.classList.remove('on'); p.textContent = ''; });
          pickb.classList.add('on'); pickb.textContent = '✓';
        });
        var inp = el('input', 'tin');
        inp.value = o;
        inp.addEventListener('input', function () { q.options[oi] = inp.value; });
        row.appendChild(pickb); row.appendChild(inp);
        form.appendChild(row);
      });
    } else {
      var ai = el('input', 'tin');
      ai.value = q.answer || '';
      ai.placeholder = 'الإجابة الصحيحة';
      ai.addEventListener('input', function () { q.answer = ai.value; });
      form.appendChild(ai);
    }

    var row = el('div', 'row');
    var save = el('button', 'btn slim', 'حفظ');
    save.addEventListener('click', function () {
      q.q = ta.value.trim() || q.q;
      state.set.questions = state.set.questions.map(function (x) { return x.id === q.id ? q : x; });
      upsertSet(state.set);
      state.editing = null;
      render();
    });
    var cancel = el('button', 'btn slim ghost', 'إلغاء');
    cancel.addEventListener('click', function () { state.editing = null; render(); });
    row.appendChild(save); row.appendChild(cancel);
    form.appendChild(row);
    card.appendChild(form);
    return card;
  }

  /* ---------------- quiz runner ---------------- */
  function startSet(set, partIdx) {
    var full = JSON.parse(JSON.stringify(set));
    if (full.sections && full.sections.length > 1 && typeof partIdx !== 'number') {
      go('parts', { set: set });
      return;
    }
    var run = { set: full, i: 0, answers: [], answered: false, given: null, givenIdx: null, ok: false, timedOut: false, part: null };
    if (typeof partIdx === 'number' && partIdx >= 0 && full.sections && full.sections[partIdx]) {
      var c = full.sections[partIdx];
      var from = Math.max(0, c.qFrom - 1), to = Math.min(full.questions.length, c.qTo);
      run.part = { index: partIdx, of: full.sections.length, qFrom: from + 1, qTo: to, total: full.questions.length };
      run.set.questions = full.questions.slice(from, to);
    }
    var t = set.timer, ms = 0;
    if (typeof t === 'number') ms = t * 60000;
    else if (t && t.mode === 'perq') ms = (t.value || 60) * 1000 * run.set.questions.length;
    else if (t && t.mode === 'total') ms = (t.value || 10) * 60000;
    if (ms > 0) run.deadline = Date.now() + ms;
    state.run = run;
    go('quiz');
  }

  /* ---------------- sections list ---------------- */
  function renderParts() {
    var set = state.set;
    if (!set) { go('home'); return el('div'); }
    var wrap = el('div', 'screen');
    wrap.appendChild(header('أقسام الكويز', set.title || 'كويز', [iconBtn('close', 'رجوع', function () { go('home'); })]));
    var chunks = set.sections || [];
    var bits = [ar(set.questions.length) + ' سؤال', ar(chunks.length) + ' أقسام'];
    if (set.timer) bits.push(timerLabel(set.timer));
    wrap.appendChild(el('div', 'note', bits.join(' · ') + ' — اختار قسم وابدأ'));
    var list = el('div', 'stack');
    chunks.forEach(function (c, i) {
      var card = el('div', 'card part-card');
      var top = el('div', 'part-top');
      top.appendChild(el('div', 'part-name', 'قسم ' + ar(i + 1)));
      top.appendChild(el('span', 'chip', ar(c.count) + ' سؤال'));
      card.appendChild(top);
      card.appendChild(el('div', 'quiz-info', 'الأسئلة ' + ar(c.qFrom) + '-' + ar(c.qTo) + ' من ' + ar(set.questions.length)));
      var pr = (set.partResults || {})[c.qFrom];
      if (pr) card.appendChild(el('div', 'quiz-info', 'آخر نتيجة ' + ar(pr.correct) + '/' + ar(pr.total)));
      var b = el('button', 'btn slim', pr ? 'أعد القسم' : 'ابدأ القسم');
      b.addEventListener('click', function () { startSet(set, i); });
      card.appendChild(b);
      list.appendChild(card);
    });
    wrap.appendChild(list);
    var all = el('button', 'btn ghost', 'امتحن كل الأسئلة مرة واحدة (' + ar(set.questions.length) + ')');
    all.addEventListener('click', function () { startSet(set, -1); });
    wrap.appendChild(all);
    var row = el('div', 'row');
    var ed = el('button', 'btn ghost slim', 'عدّل الأسئلة');
    ed.addEventListener('click', function () { go('editor', { set: JSON.parse(JSON.stringify(set)) }); });
    var sh = el('button', 'btn ghost slim', 'شارك الكويز');
    sh.addEventListener('click', function () { exportSet(set); });
    row.appendChild(ed); row.appendChild(sh);
    wrap.appendChild(row);
    if (set.doc || set.fileName) {
      var pf = el('button', 'btn ghost', 'افتح الملف الأصلي');
      pf.addEventListener('click', function () { openPdf(set); });
      wrap.appendChild(pf);
    }
    return wrap;
  }

  function timerLabel(t) {
    if (!t) return '';
    if (typeof t === 'number') return 'وقت ' + ar(t) + ' د';
    if (t.mode === 'perq') return ar(t.value) + ' ث لكل سؤال';
    return 'وقت ' + ar(t.value) + ' د';
  }

  function fmtTime(ms) {
    if (ms < 0) ms = 0;
    var total = Math.ceil(ms / 1000);
    var m = Math.floor(total / 60), sec = total % 60;
    return ar(m) + ':' + (sec < 10 ? '٠' : '') + ar(sec);
  }

  function renderQuiz() {
    var r = state.run;
    if (!r) { go('home'); return el('div'); }
    var q = r.set.questions[r.i];
    var wrap = el('div', 'screen');

    var head = el('div', 'q-run-head');
    var xb = iconBtn('close', 'خروج', function () {
      if (confirm('تخرج من الكويز؟ اللي جاوبته مش هيتحسب.')) go('home');
    }, 'xs');
    head.appendChild(xb);
    var bar = el('div', 'bar');
    bar.appendChild(el('i', ''));
    bar.firstChild.style.width = Math.round((r.i / r.set.questions.length) * 100) + '%';
    head.appendChild(bar);
    head.appendChild(el('div', 'q-run-count', ar(r.i + 1) + ' / ' + ar(r.set.questions.length)));
    wrap.appendChild(head);
    if (r.part) {
      wrap.appendChild(el('div', 'q-section', esc('قسم ' + ar(r.part.index + 1) + ' من ' + ar(r.part.of) + ' · الأسئلة ' + ar(r.part.qFrom) + '-' + ar(r.part.qTo) + ' من ' + ar(r.part.total))));
    }
    if (r.deadline) {
      var timer = el('div', 'timer', '<span class="tlabel">الوقت الباقي</span><b id="tleft">' + fmtTime(r.deadline - Date.now()) + '</b>');
      wrap.appendChild(timer);
    }

    var ql = L(q.lang || r.set.lang || 'ar');
    var en = (q.lang || r.set.lang) === 'en';
    var card = el('div', 'card');
    var typeName = q.type === 'tf' ? (en ? 'True or false' : 'صح أم خطأ')
      : q.type === 'mcq' ? (en ? 'Multiple choice' : 'اختيار من متعدد')
      : (en ? 'Fill in the blank' : 'أكمل الفراغ');
    card.appendChild(el('div', 'q-type', typeName));
    card.appendChild(el('div', 'q-big' + dirCls(q.q), dt(stripPrompt(q.q))));
    wrap.appendChild(card);

    var body = el('div', 'stack');

    if (q.type === 'tf') {
      var tf = el('div', 'tf-row');
      var b1 = el('button', 'answer-btn', en ? 'True' : 'صح');
      var b2 = el('button', 'answer-btn', en ? 'False' : 'خطأ');
      b1.addEventListener('click', function () { answerTF(true, b1, b2); });
      b2.addEventListener('click', function () { answerTF(false, b1, b2); });
      if (r.answered && typeof r.givenIdx === 'number') {
        [b1, b2].forEach(function (b, i) {
          if ((i === 0) === !!q.answer) b.classList.add('correct');
          else if (i === r.givenIdx) b.classList.add('wrong');
          else b.classList.add('dim');
        });
      }
      tf.appendChild(b1); tf.appendChild(b2);
      body.appendChild(tf);
    } else if (q.type === 'mcq') {
      var opts = el('div', 'stack');
      var btns = [];
      q.options.forEach(function (o, oi) {
        var b = el('button', 'answer-btn');
        b.innerHTML = '<span class="mk">' + (en ? 'ABCD' : 'أبجد').charAt(oi) + '</span><span>' + dt(o) + '</span>';
        if (en) b.classList.add('ltr');
        b.addEventListener('click', function () { answerMCQ(oi, btns, q); });
        btns.push(b);
        opts.appendChild(b);
      });
      if (r.answered && typeof r.givenIdx === 'number') {
        btns.forEach(function (b, i) {
          if (i === q.answer) b.classList.add('correct');
          else if (i === r.givenIdx) b.classList.add('wrong');
          else b.classList.add('dim');
        });
      }
      body.appendChild(opts);
    } else {
      var fr = el('div', 'fill-row' + (en ? ' ltr' : ''));
      var inp = el('input', 'tin');
      inp.placeholder = en ? 'Type the answer…' : 'اكتب الإجابة…';
      inp.setAttribute('autocomplete', 'off');
      var go1 = el('button', 'btn slim', 'تحقق');
      go1.style.width = '96px';
      go1.addEventListener('click', function () { answerFill(inp.value); });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') answerFill(inp.value); });
      fr.appendChild(inp); fr.appendChild(go1);
      body.appendChild(fr);
    }

    if (r.answered) {
      var fb = el('div', 'feedback ' + (r.ok ? 'ok' : 'bad'));
      var pickedTxt = '';
      if (typeof r.givenIdx === 'number') {
        if (q.type === 'mcq') pickedTxt = (en ? 'ABCD' : 'أبجد').charAt(r.givenIdx) + ') ' + q.options[r.givenIdx];
        else pickedTxt = r.givenIdx === 0 ? (en ? 'True' : 'صح') : (en ? 'False' : 'خطأ');
      } else if (r.given != null) pickedTxt = String(r.given);
      if (r.ok === null) {
        fb.className = 'feedback warn';
        fb.innerHTML = '<b>' + (en ? 'Answer not set' : 'الإجابة لسه مش محددة') + '</b><span>' +
          (en ? 'Your choice is saved. Set the right answer from the question list and it will be marked.' : 'إجابتك اتسجلت. حدد الإجابة الصح من قائمة الأسئلة وهتتحسب.') + '</span>';
      } else if (r.ok) {
        fb.innerHTML = '<b>' + (en ? 'Correct ✓' : 'صح ✓') + '</b><span>' +
          (pickedTxt ? (en ? 'Your answer: ' : 'إجابتك: ') + esc(pickedTxt) : (q.type === 'fill' ? (en ? 'The answer: ' : 'الإجابة: ') + esc(q.answer) : (en ? 'That is it' : 'كده تمام'))) + '</span>';
      } else {
        var right = q.type === 'tf' ? rightText(q) : q.type === 'mcq' ? (en ? 'ABCD' : 'أبجد').charAt(q.answer) + ') ' + q.options[q.answer] : q.answer;
        fb.innerHTML = '<b>' + (en ? 'Wrong ✗' : 'غلط ✗') + '</b>' +
          (pickedTxt ? '<span>' + (en ? 'You picked: ' : 'اخترت: ') + esc(pickedTxt) + '</span>' : '') +
          '<span>' + (en ? 'The correct answer: ' : 'الإجابة الصحيحة: ') + esc(right) + '</span>';
      }
      body.appendChild(fb);
      var next = el('button', 'btn', r.i + 1 >= r.set.questions.length ? (en ? 'See result' : 'شوف النتيجة') : (en ? 'Next' : 'التالي'));
      next.addEventListener('click', function () {
        if (r.i + 1 >= r.set.questions.length) finishRun();
        else { r.i++; r.answered = false; r.given = null; r.ok = false; render(); window.scrollTo(0, 0); }
      });
      body.appendChild(next);
    }

    wrap.appendChild(body);
    return wrap;
  }

  function markAnswer(ok, given, idx) {
    var r = state.run;
    r.answered = true; r.ok = ok; r.given = given;
    r.givenIdx = (typeof idx === 'number') ? idx : null;
    r.answers.push({ id: r.set.questions[r.i].id, ok: ok, given: given, givenIdx: r.givenIdx });
    render();
  }
  function answerTF(v, b1, b2) {
    var q = state.run.set.questions[state.run.i];
    if (state.run.answered) return;
    var known = q.answer === true || q.answer === false;
    var ok = known ? (v === !!q.answer) : null;
    var btns = [b1, b2];
    btns.forEach(function (b, i) {
      var val = i === 0;
      if (known && val === !!q.answer) b.classList.add('correct');
      else if (val === v) b.classList.add(known ? 'wrong' : 'picked');
      else b.classList.add('dim');
    });
    markAnswer(ok, v ? 'صح' : 'خطأ', v ? 0 : 1);
  }
  function answerMCQ(oi, btns, q) {
    if (state.run.answered) return;
    var known = q.answer != null;
    btns.forEach(function (b, i) {
      if (known && i === q.answer) b.classList.add('correct');
      else if (i === oi) b.classList.add(known ? 'wrong' : 'picked');
      else b.classList.add('dim');
    });
    markAnswer(known ? (oi === q.answer) : null, q.options[oi], oi);
  }
  function answerFill(v) {
    if (state.run.answered) return;
    if (!String(v || '').trim()) { toast('اكتب إجابة الأول'); return; }
    var q = state.run.set.questions[state.run.i];
    markAnswer(q.answer == null ? null : answerMatches(v, q.answer, q.alts), String(v).trim(), null);
  }

  function rightText(q) {
    if (q.type === 'tf') {
      var tl = L(q.lang || 'ar');
      return q.answer ? tl.tfTrue : tl.tfFalse;
    }
    if (q.type === 'mcq') return q.options[q.answer];
    return q.answer;
  }

  function finishRun(timeout) {
    var r = state.run;
    if (r.done) return;
    r.done = true;
    r.timedOut = !!timeout;
    var scored = r.set.questions.filter(function (q) { return q.answer != null && q.answer !== ''; });
    var total = scored.length;
    var unscored = r.set.questions.length - total;
    var correct = r.answers.filter(function (a) { return a.ok === true; }).length;
    var byId = {};
    r.answers.forEach(function (a) { byId[a.id] = a; });
    var mistakes = [];
    r.set.questions.forEach(function (q) {
      if (q.answer == null || q.answer === '') return;      // no answer to correct against yet
      var a = byId[q.id];
      if (a && a.ok) return;
      mistakes.push({
        qid: q.id, q: q.q, type: q.type, options: q.options || null,
        answer: q.answer, right: rightText(q), given: a ? a.given : null,
        givenIdx: (a && typeof a.givenIdx === 'number') ? a.givenIdx : null,
        src: q.src || '', page: q.page || 0, weak: !!q.weak
      });
    });
    var set = loadSets().filter(function (s) { return s.id === r.set.id; })[0] || r.set;
    if (r.part && set.sections && set.sections[r.part.index]) {
      set.partResults = set.partResults || {};
      set.partResults[set.sections[r.part.index].qFrom] = { correct: correct, total: total, at: new Date().toISOString() };
    }
    set.lastResult = { correct: correct, total: total, unscored: unscored, at: new Date().toISOString(), mistakes: mistakes, timedOut: !!timeout };
    upsertSet(set);
    r.correct = correct; r.total = total; r.unscored = unscored; r.mistakes = mistakes;
    go('result');
  }

  /* ---------------- result ---------------- */
  function mistakeList(mistakes, opts) {
    var list = el('div', 'card');
    mistakes.forEach(function (w) {
      var item = el('div', 'review-item');
      var head = el('div', 'review-head');
      if (w.page) head.appendChild(el('span', 'chip', 'ص ' + ar(w.page)));
      head.appendChild(el('span', 'review-q' + dirCls(w.q), dt(stripPrompt(w.q))));
      item.appendChild(head);
      if (w.src) item.appendChild(el('div', 'qsrc' + dirCls(w.src), 'من الملف: ' + dt(w.src)));
      var givenTxt = w.given == null ? 'مفيش إجابة' : String(w.given);
      if (w.givenIdx != null && w.options) givenTxt = 'أبجد'.charAt(w.givenIdx) + ') ' + givenTxt;
      var rightTxt = String(w.right);
      if (w.type === 'mcq' && w.options && typeof w.answer === 'number') rightTxt = 'أبجد'.charAt(w.answer) + ') ' + rightTxt;
      item.appendChild(el('div', 'review-ans you' + dirCls(givenTxt), '<span class="lbl">إجابتك</span><span>' + dt(givenTxt) + '</span>'));
      item.appendChild(el('div', 'review-ans right' + dirCls(rightTxt), '<span class="lbl">الصح</span><span>' + dt(rightTxt) + '</span>'));
      list.appendChild(item);
    });
    return list;
  }

  function renderResult() {
    var r = state.run;
    if (!r) { go('home'); return el('div'); }
    var wrap = el('div', 'screen');
    wrap.appendChild(header('النتيجة', shortName(r.set.title), [iconBtn('close', 'رجوع', function () { go('home'); })]));

    var pct = r.total ? Math.round((r.correct / r.total) * 100) : 0;
    var card = el('div', 'card');
    var sw = el('div', 'score-wrap');
    if (r.total) {
      sw.appendChild(el('div', 'score-num', ar(r.correct) + ' <small>/ ' + ar(r.total) + '</small>'));
      var msg = pct >= 90 ? 'ممتاز، إنت حافظ النص ده' : pct >= 70 ? 'حلو، فاضل شوية مراجعة' : pct >= 50 ? 'نص ونص، راجع الأخطاء' : 'محتاج ترجع للنص تاني';
      sw.appendChild(el('div', 'score-msg', msg));
    } else {
      sw.appendChild(el('div', 'score-msg', 'مفيش نتيجة لسه'));
      sw.appendChild(el('div', 'field-hint', 'الأسئلة اللي في الكويز ده محتاجة إجابة محددة الأول، وبعدها هتتصحح.'));
    }
    if (r.timedOut) sw.appendChild(el('div', 'chip gold', 'انتهى الوقت'));
    card.appendChild(sw);
    if (r.total) {
      var bar = el('div', 'bar gold');
      bar.style.marginTop = '14px';
      bar.appendChild(el('i', ''));
      bar.firstChild.style.width = Math.max(2, pct) + '%';
      card.appendChild(bar);
    }
    wrap.appendChild(card);

    if (r.unscored) {
      var un = el('div', 'card');
      un.appendChild(el('div', 'field-label', ar(r.unscored) + ' سؤال من غير إجابة محددة'));
      un.appendChild(el('div', 'field-hint', 'الأسئلة دي اتسجلت لكن مش بتتحسب صح ولا غلط لحد ما تحدد إجابتها.'));
      var fx = el('button', 'btn slim', 'حدد إجاباتها');
      fx.addEventListener('click', function () {
        var orig = loadSets().filter(function (x) { return x.id === r.set.id; })[0] || r.set;
        var first = (orig.questions || []).filter(function (q) { return q.answer == null || q.answer === ''; })[0];
        state.editing = first ? first.id : null;
        go('editor', { set: JSON.parse(JSON.stringify(orig)) });
      });
      un.appendChild(fx);
      wrap.appendChild(un);
    }

    var mistakes = r.mistakes || [];
    if (mistakes.length) {
      wrap.appendChild(el('div', 'section-label', 'الأخطاء (' + ar(mistakes.length) + ')'));
      wrap.appendChild(mistakeList(mistakes));
    } else if (r.total) {
      wrap.appendChild(el('div', 'note', 'مفيش ولا غلطة. تمام.'));
    }

    var nextIdx = (r.part && r.part.index + 1 < r.part.of) ? r.part.index + 1 : null;
    if (nextIdx != null) {
      var orig = loadSets().filter(function (x) { return x.id === r.set.id; })[0] || r.set;
      var nc = (orig.sections || [])[nextIdx];
      if (nc) {
        var nb = el('button', 'btn', 'القسم التالي · الأسئلة ' + ar(nc.qFrom) + '-' + ar(nc.qTo));
        nb.addEventListener('click', function () { startSet(orig, nextIdx); });
        wrap.appendChild(nb);
      }
    }

    var row = el('div', 'row');
    var again = el('button', 'btn slim', 'أعد الكويز');
    again.addEventListener('click', function () { startSet(r.set); });
    var home = el('button', 'btn slim ghost', 'الرئيسية');
    home.addEventListener('click', function () { go('home'); });
    row.appendChild(again); row.appendChild(home);
    wrap.appendChild(row);

    var ed = el('button', 'btn ghost', 'عدّل الأسئلة');
    ed.addEventListener('click', function () { go('editor', { set: JSON.parse(JSON.stringify(r.set)) }); });
    wrap.appendChild(ed);
    return wrap;
  }

  function renderMistakes() {
    var set = state.set;
    var wrap = el('div', 'screen');
    wrap.appendChild(header('الأخطاء', set ? shortName(set.title) : '', [iconBtn('close', 'رجوع', function () { go('home'); })]));
    var mistakes = (set && set.lastResult && set.lastResult.mistakes) || [];
    if (!mistakes.length) {
      wrap.appendChild(el('div', 'note', 'مفيش أخطاء محفوظة للكويز ده.'));
    } else {
      wrap.appendChild(el('div', 'note', 'من آخر مرة · ' + ar(set.lastResult.correct) + ' صح من ' + ar(set.lastResult.total)));
      wrap.appendChild(mistakeList(mistakes));
    }
    var again = el('button', 'btn', 'ابدأ الكويز تاني');
    again.addEventListener('click', function () { startSet(set); });
    wrap.appendChild(again);
    return wrap;
  }

  /* ---------------- boot ---------------- */
  function boot() {
    root = $('#root');
    var input = document.createElement('input');
    input.type = 'file';
    input.id = 'file';
    input.accept = 'application/pdf,.pdf';
    input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      input.value = '';
      if (f) handleFile(f);
    });
    document.body.appendChild(input);
    var impInput = document.getElementById('import-file');
    if (impInput) {
      impInput.addEventListener('change', function () {
        var f = impInput.files && impInput.files[0];
        impInput.value = '';
        if (f) importQuiz(f);
      });
    }
    render();
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.QZ = {
    extractPdf: extractPdf, generateQuiz: generateQuiz, buildSentences: buildSentences,
    parseBank: parseBank, parseBankTF: parseBankTF, analyzeLines: analyzeLines, stripDiac: stripDiac,
    answerKey: answerKey, answerMatches: answerMatches, normalizeAr: normalizeAr,
    detectTitle: detectTitle, sectionStats: sectionStats, makeSections: makeSections, isLatin: isLatin,
    makeBlank: makeBlank, buildVocab: buildVocab, isStop: isStop, buildSentences: buildSentences
  };
})();
