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
    var d = { count: 10, types: { tf: true, mcq: true, fill: true }, parts: 0, timerOn: false, timerMin: 10 };
    var s = storeGet(K_SETTINGS, null);
    if (s && typeof s === 'object') {
      if (s.count) d.count = s.count;
      if (s.types) d.types = { tf: !!s.types.tf, mcq: !!s.types.mcq, fill: !!s.types.fill };
      if (typeof s.parts === 'number') d.parts = s.parts;
      if (s.timerOn) d.timerOn = true;
      if (s.timerMin) d.timerMin = s.timerMin;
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

  // loose key for comparing typed answers
  function answerKey(s) {
    s = String(s || '');
    try { s = s.normalize('NFKC'); } catch (e) {}
    s = s.replace(CTRL_RE, '').replace(DIAC_RE, '').replace(/\u0640/g, '');
    s = s.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
    s = s.replace(/[^\u0621-\u064Aa-zA-Z0-9 ]/g, ' ');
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
  async function extractPdf(buffer, onProgress) {
    var pdfjs = await loadPdfJs();
    var task = pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false });
    var doc = await task.promise;
    var raw = [];
    var presCount = 0, arCount = 0;
    for (var p = 1; p <= doc.numPages; p++) {
      var page = await doc.getPage(p);
      var tc = await page.getTextContent();
      var items = [];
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
        if (AR_RE.test(it.str)) arCount += (it.str.match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
      }
      raw.push(items);
      if (onProgress) onProgress(p, doc.numPages);
      if (page.cleanup) page.cleanup();
    }
    var visual = arCount > 0 && presCount / arCount > 0.25;
    var lines = [], linePages = [];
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
        if (visual) arr = arr.slice().sort(function (a, b) { return b.x - a.x; });
        var out = '', prev = null;
        for (var ai = 0; ai < arr.length; ai++) {
          var cur = arr[ai];
          if (visual && prev) {
            var gap = prev.x - (cur.x + cur.w);
            if (gap > (prev.h || 10) * 0.18 && !/\s$/.test(out) && !/^\s/.test(cur.s)) out += ' ';
          }
          out += cur.s;
          prev = cur;
        }
        var line = normalizeAr(out);
        if (visual) line = fixMirrors(line);
        if (line) { lines.push(line); linePages.push(pi + 1); }
      }
    }
    var text = lines.join('\n');
    try { doc.destroy(); } catch (e) {}
    return { lines: lines, linePages: linePages, text: text, pages: raw.length, visual: visual, arCount: arCount, chars: text.replace(/\s/g, '').length };
  }

  /* ---------------- quiz generation ---------------- */
  var STOP = ('من في على إلى عن أن إن ان كان كانت هذا هذه ذلك تلك التي الذي ما لا لم لن هو هي هم هن و أو ثم قد كل بعض بين بعد قبل حتى كما لكن مع منذ نحو أي اية أية عندما حيث إذا اذا إلا الا غير سوى نفس ذات وهو وهي ومن وفي وعلى إلى عليه عليها فيه فيها به بها له لها كانوا يكون تكون هناك هنا أيضا ايضا كذلك فإن فان وقد ولا ولم فلن وهو أنه انه أنها انها أيُّ فقط جدا ذات بهذا بذلك مما فيما بينما أما اما إذ اذ لو كي لكي حتى غير مثل حول خلال دون عبر ضد نحو فيها منه منها إليه عليها بها لهم لنا لكم بهم فيه أنّه').split(/\s+/);
  var STOP_SET = {};
  STOP.forEach(function (w) { STOP_SET[answerKey0(w)] = 1; STOP_SET[w] = 1; });
  function answerKey0(w) { return String(w || '').replace(/[\u064B-\u0652\u0670]/g, ''); }
  function isStop(w) {
    var k = answerKey(w);
    return !k || STOP_SET[k] === 1 || STOP_SET[w] === 1 || k.length < 3;
  }
  function cleanToken(t) { return t.replace(/^[\s«»"'()\[\]{}،؛:.؟!…\-—ـ]+/, '').replace(/[\s«»"'()\[\]{}،؛:.؟!…\-—ـ]+$/, ''); }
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
  var OPT_LINE = /^\s*[أ-د]\s*\)/;
  function parseOptions(line) {
    var out = [], re = /([أ-د])\s*\)\s*([^()]*?)(?=\s+[أ-د]\s*\)|$)/g, m;
    while ((m = re.exec(line))) out.push({ k: m[1], t: tidy(m[2]) });
    return out;
  }
  function optsText0(opts) { return opts.map(function (o) { return o.t; }); }
  function pageAt(pages, i) { return (pages && pages[i]) || 0; }
  function parseBank(lines, pages) {
    var items = [], seen = {};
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
    return items;
  }

  /* ---- prose sentences ---- */
  function buildSentences(lines, pages) {
    var out = [], seen = {};
    for (var i = 0; i < lines.length; i++) {
      var s = tidy(lines[i]);
      if (s.length < 40 || s.length > 220) continue;
      if (/[✓✔√✗×]/.test(s)) continue;
      if (/الإجابة\s*الصحيحة|الصواب\s*:/.test(s)) continue;
      if (/^[أ-د]\s*\)/.test(s)) continue;
      if (/[«»"]/.test(s)) continue;                 // verse or quoted dialogue
      if (/\.\.\.|…/.test(s)) continue;              // truncated
      if (!/[.؟!]\s*$/.test(s)) continue;            // must end like a sentence
      if (!/^[\u0621-\u064A]/.test(s)) continue;     // must start on a word
      var letters = (s.match(/[\u0621-\u064A]/g) || []).length;
      if (letters < 20 || letters / s.length < 0.62) continue;
      if ((s.match(/[٠-٩0-9]/g) || []).length > 5) continue;
      if (words(s).length < 6) continue;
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
  function negate(s) {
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
  function makeTF(sent, numbers, page) {
    var r = Math.random();
    if (r < 0.45) {
      var num = (sent.match(/[٠-٩0-9]{1,3}/g) || [])[0];
      if (num) {
        var alts = numbers.filter(function (n) { return n !== num; });
        var alt = alts.length ? pick(alts) : null;
        if (alt) return { id: uid(), type: 'tf', q: 'صح أم خطأ:\n' + sent.replace(num, alt), answer: false, src: sent, weak: false, page: page || 0 };
      }
    }
    var neg = negate(sent);
    if (!neg) return null;
    return { id: uid(), type: 'tf', q: 'صح أم خطأ:\n' + neg.text, answer: false, src: sent, weak: neg.weak, page: page || 0 };
  }
  function makeTrueTF(sent, page) {
    return { id: uid(), type: 'tf', q: 'صح أم خطأ:\n' + sent, answer: true, src: sent, weak: false, page: page || 0 };
  }

  function shapeOf(w) {
    w = String(w);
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
    var sc = Math.min(t.length, 16) * 3 + Math.min(f, 4) * 2;
    if (/(ها|هم|هن|كم|نا)$/.test(t) && t.length < 9) sc -= 10;
    if (/^(ي|ت|ن)/.test(t) && t.length <= 6) sc -= 10;
    if (/[()]/.test(t)) sc -= 12;
    return sc;
  }
  function makeBlank(sent, vocab, kind, page) {
    var freqOf = {};
    vocab.forEach(function (v) { freqOf[v.key] = v.freq; });
    var toks = words(sent).map(function (w) { return cleanToken(w); })
      .filter(function (t) {
        if (!t || t.length < 4 || isStop(t) || /^[٠-٩0-9]+$/.test(t)) return false;
        return words(sent).filter(function (x) { return answerKey(x) === answerKey(t); }).length === 1;
      });
    if (!toks.length) return null;
    toks = toks.map(function (t) { return { w: t, score: termScore(t, freqOf) }; });
    toks.sort(function (a, b) { return b.score - a.score; });
    var tries = toks.slice(0, 4).map(function (o) { return o.w; });
    for (var i = 0; i < tries.length; i++) {
      var word = tries[i];
      var key = answerKey(word);
      if (!key || key.length < 4) continue;
      var term = { key: key, word: word, len: word.length };
      var re = new RegExp('(^|\\s)' + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=[\\s،.:؛!؟]|$)');
      if (!re.test(sent)) continue;
      var blanked = sent.replace(re, function (m, p1) { return p1 + 'ـــــــ'; });
      var alts = [word];
      if (/^ال/.test(word)) alts.push(word.replace(/^ال/, '')); else alts.push('ال' + word);
      var strongTerm = key.length >= 5 && (freqOf[key] || 0) >= 2 && !/^(ي|ت|ن)/.test(word);
      if (kind === 'mcq') {
        var d = pickDistractors(term, vocab, sent, 3);
        if (d.list.length < 3) continue;
        var opts = shuffle([word].concat(d.list));
        return {
          id: uid(), type: 'mcq',
          q: 'أكمل الفراغ بالكلمة الصحيحة:\n« ' + blanked + ' »',
          options: opts, answer: opts.indexOf(word), alts: alts, src: sent,
          weak: !(strongTerm && d.exact), page: page || 0
        };
      }
      return {
        id: uid(), type: 'fill',
        q: 'اكتب الكلمة الناقصة:\n« ' + blanked + ' »',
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
  function collectPool(lines, pages, types, from, to) {
    var bank = (types.mcq ? parseBank(lines, pages) : []).filter(function (q) { return inRange(q.page, from, to); });
    var bankTF = (types.tf ? parseBankTF(lines, pages) : []).filter(function (q) { return inRange(q.page, from, to); });
    var sents = buildSentences(lines, pages).filter(function (it) { return inRange(it.page, from, to); });
    return { bank: bank, bankTF: bankTF, sents: sents };
  }

  function analyzeLines(lines, pages, from, to) {
    var t = { tf: true, mcq: true, fill: true };
    var p = collectPool(lines, pages, t, from, to);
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
    var from = opts.from || 0, to = opts.to || 0;
    var pool = collectPool(lines, pages, types, from, to);
    var vocab = buildVocab(pool.sents);
    var numbers = collectNumbers(lines);
    var strong = shuffle(pool.bank.concat(pool.bankTF));
    var prose = { tf: [], mcq: [], fill: [] };
    var want = opts.count === 'all' ? 1e9 : Math.max(1, opts.count | 0);
    var cap = Math.min(want, 400) + 10;
    var sentsPool = shuffle(pool.sents);
    for (var i = 0; i < sentsPool.length && (prose.tf.length + prose.mcq.length + prose.fill.length) < cap * 3; i++) {
      var s = sentsPool[i].s;
      if (types.mcq && prose.mcq.length < cap) { var a = makeBlank(s, vocab, 'mcq', sentsPool[i].page); if (a) prose.mcq.push(a); }
      if (types.fill && prose.fill.length < cap) { var b = makeBlank(s, vocab, 'fill', sentsPool[i].page); if (b) prose.fill.push(b); }
      if (types.tf && prose.tf.length < cap) {
        var c = Math.random() < 0.5 ? makeTF(s, numbers, sentsPool[i].page) : makeTrueTF(s, sentsPool[i].page);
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
      side.forEach(function (b) { s.appendChild(b); });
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
    wrap.appendChild(el('div', 'status', 'محفوظ على جهازك فقط · بيشتغل بدون نت'));
    return wrap;
  }

  function savedCard(s) {
    var c = el('div', 'card quiz-card');
    var top = el('div', 'quiz-card-top');
    top.appendChild(el('div', 'quiz-badge', ICON.quiz));
    var meta = el('div', 'quiz-meta');
    meta.appendChild(el('div', 'quiz-name', esc(s.title || 'كويز')));
    var bits = [ar(s.questions.length) + ' سؤال'];
    if (s.lastResult) bits.push('آخر نتيجة ' + ar(s.lastResult.correct) + '/' + ar(s.lastResult.total));
    if (s.section && s.section.label) bits.push(s.section.label);
    if (s.timer) bits.push('وقت ' + ar(s.timer) + ' د');
    meta.appendChild(el('div', 'quiz-info', esc(bits.join(' · '))));
    top.appendChild(meta);
    c.appendChild(top);
    var row = el('div', 'row');
    var start = el('button', 'btn slim', 'ابدأ');
    start.addEventListener('click', function () { startSet(s); });
    var edit = el('button', 'btn slim ghost', 'تعديل');
    edit.addEventListener('click', function () { go('editor', { set: JSON.parse(JSON.stringify(s)) }); });
    row.appendChild(start); row.appendChild(edit);
    c.appendChild(row);
    var nMis = (s.lastResult && s.lastResult.mistakes) ? s.lastResult.mistakes.length : 0;
    if (nMis) {
      var rb = el('button', 'btn ghost slim', 'راجع أخطاء آخر مرة (' + ar(nMis) + ')');
      rb.addEventListener('click', function () { go('mistakes', { set: s }); });
      c.appendChild(rb);
    }
    return c;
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

  function handleFile(file) {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') { toast('ده مش ملف PDF'); return; }
    if (file.size > 80 * 1024 * 1024) { toast('الملف كبير أوي'); return; }
    state.doc = { fileName: file.name, title: file.name.replace(/\.pdf$/i, '').replace(/[_\-]+/g, ' ').trim() };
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
          state.section = { kind: 'all' };
          try { state.doc.info = analyzeLines(res.lines, res.linePages || []); } catch (e) { state.doc.info = null; }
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
    if (!state.section) state.section = { kind: 'all' };
    var wrap = el('div', 'screen');
    wrap.appendChild(header('ظبط الكويز', shortName(d.fileName), [iconBtn('close', 'رجوع', function () { go('home'); })]));

    var card0 = el('div', 'card');
    var fc = el('div', 'file-chip');
    fc.innerHTML = ICON.pdf + '<span>' + esc(d.fileName || '') + '</span>';
    card0.appendChild(fc);
    card0.appendChild(el('div', 'quiz-info', esc(ar(d.pages || 0) + ' صفحة · ' + ar(d.chars || 0) + ' حرف اتقروا')));
    wrap.appendChild(card0);

    // --- split control ---
    var splitCard = el('div', 'card');
    var fs = el('div', 'field');
    var ls = el('div', '');
    ls.appendChild(el('div', 'field-label', 'قسّم الملف لأجزاء'));
    ls.appendChild(el('div', 'field-hint', s.parts > 1 ? 'امتحن جزء جزء ورا بعض' : 'امتحن الملف كله مرة واحدة'));
    fs.appendChild(ls);
    var sws = el('div', 'switch' + (s.parts > 1 ? ' on' : ''));
    sws.setAttribute('role', 'switch');
    sws.setAttribute('tabindex', '0');
    sws.addEventListener('click', function () {
      s.parts = s.parts > 1 ? 0 : 3;
      state.section = { kind: 'all' };
      saveSettings(s);
      render();
    });
    fs.appendChild(sws);
    splitCard.appendChild(fs);
    if (s.parts > 1) {
      var fp = el('div', 'field');
      var lp = el('div', '');
      lp.appendChild(el('div', 'field-label', 'عدد الأجزاء'));
      fp.appendChild(lp);
      var stp = el('div', 'stepper');
      var pm = el('button', '', '−');
      var pv = el('div', 'val', ar(s.parts));
      var pp2 = el('button', '', '+');
      pm.addEventListener('click', function () { s.parts = Math.max(2, s.parts - 1); saveSettings(s); if (state.section.kind === 'part' && state.section.index >= s.parts) state.section = { kind: 'all' }; render(); });
      pp2.addEventListener('click', function () { s.parts = Math.min(10, s.parts + 1); saveSettings(s); render(); });
      stp.appendChild(pm); stp.appendChild(pv); stp.appendChild(pp2);
      fp.appendChild(stp);
      splitCard.appendChild(fp);
    }
    wrap.appendChild(splitCard);

    // --- sections ---
    var ranges = makeSections(d.pages, s.parts || 0);
    if (s.parts > 0 && ranges.length > 1) {
      var secCard = el('div', 'card');
      secCard.appendChild(el('div', 'field-label', 'امتحن جزء جزء'));
      secCard.appendChild(el('div', 'field-hint', 'الملف متقسم ' + ar(ranges.length) + ' أجزاء — اختار اللي تحب تبدأ بيه'));
      var chips = el('div', 'chips');
      var allChip = el('button', 'chip-btn' + (state.section.kind === 'all' ? ' on' : ''), 'كل الملف');
      allChip.addEventListener('click', function () { state.section = { kind: 'all' }; render(); });
      chips.appendChild(allChip);
      ranges.forEach(function (r, i) {
        var on = state.section.kind === 'part' && state.section.index === i;
        var b = el('button', 'chip-btn' + (on ? ' on' : ''), ar(i + 1) + ' · ' + ar(r.from) + '-' + ar(r.to));
        b.addEventListener('click', function () {
          state.section = { kind: 'part', index: i, from: r.from, to: r.to, of: ranges.length, ranges: ranges, label: 'الجزء ' + ar(i + 1) };
          render();
        });
        chips.appendChild(b);
      });
      secCard.appendChild(chips);
      wrap.appendChild(secCard);
    }

    var range = currentRange(d);
    var info = analyzeLines(d.lines || [], d.linePages || [], range.from, range.to);
    var avail = {
      tf: info.tfBank > 0 || info.sentences > 0,
      mcq: info.bank > 0 || info.sentences > 0,
      fill: info.sentences > 0
    };
    var totalAvail = (s.types.mcq ? info.bank : 0) + (s.types.tf ? info.tfBank : 0) + (s.types.fill ? info.sentences : 0);
    var bits = [];
    if (info.bank) bits.push(ar(info.bank) + ' اختيار');
    if (info.tfBank) bits.push(ar(info.tfBank) + ' صح/خطأ');
    if (info.sentences) bits.push(ar(info.sentences) + ' جملة');
    wrap.appendChild(el('div', 'note', bits.length ? (range.label ? range.label + ' · ' : '') + bits.join(' · ') : 'مفيش أسئلة أقدر أستخدمها في الجزء ده'));

    var card = el('div', 'card');

    // --- count ---
    var f1 = el('div', 'field');
    var l1 = el('div', '');
    l1.appendChild(el('div', 'field-label', 'عدد الأسئلة'));
    l1.appendChild(el('div', 'field-hint', totalAvail ? ('متاح ' + ar(totalAvail) + ' سؤال') : ''));
    f1.appendChild(l1);
    var right1 = el('div', 'stack-h');
    var st = el('div', 'stepper');
    var minus = el('button', '', '−');
    var val = el('div', 'val', s.count === 'all' ? 'كل' : ar(s.count));
    var plus = el('button', '', '+');
    minus.addEventListener('click', function () {
      var cur = s.count === 'all' ? totalAvail : s.count;
      s.count = Math.max(5, cur - 5);
      if (totalAvail && s.count > totalAvail) s.count = totalAvail;
      val.textContent = ar(s.count);
      saveSettings(s);
    });
    plus.addEventListener('click', function () {
      var cur = s.count === 'all' ? totalAvail : s.count;
      s.count = cur + 5;
      if (totalAvail && s.count > totalAvail) s.count = totalAvail;
      val.textContent = ar(s.count);
      saveSettings(s);
    });
    st.appendChild(minus); st.appendChild(val); st.appendChild(plus);
    right1.appendChild(st);
    f1.appendChild(right1);
    card.appendChild(f1);

    var allBtn = el('button', 'chip-btn wide' + (s.count === 'all' ? ' on' : ''), 'كل الأسئلة' + (totalAvail ? ' (' + ar(totalAvail) + ')' : ''));
    allBtn.addEventListener('click', function () {
      s.count = s.count === 'all' ? 10 : 'all';
      saveSettings(s);
      render();
    });
    card.appendChild(allBtn);

    // --- types ---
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
      card.appendChild(f);
    });

    // --- timer ---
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
    card.appendChild(ft);

    if (s.timerOn) {
      var fm = el('div', 'field');
      var lm = el('div', '');
      lm.appendChild(el('div', 'field-label', 'المدة'));
      fm.appendChild(lm);
      var stm = el('div', 'stepper');
      var mm = el('button', '', '−');
      var vv = el('div', 'val', ar(s.timerMin) + ' د');
      var pp = el('button', '', '+');
      mm.addEventListener('click', function () { s.timerMin = Math.max(5, s.timerMin - 5); saveSettings(s); render(); });
      pp.addEventListener('click', function () { s.timerMin = Math.min(180, s.timerMin + 5); saveSettings(s); render(); });
      stm.appendChild(mm); stm.appendChild(vv); stm.appendChild(pp);
      fm.appendChild(stm);
      card.appendChild(fm);
    }
    wrap.appendChild(card);

    var genBtn = el('button', 'btn', s.count === 'all' ? 'ابدأ كل الأسئلة' : 'اعمل الكويز');
    genBtn.addEventListener('click', function () {
      var use = { tf: s.types.tf && avail.tf, mcq: s.types.mcq && avail.mcq, fill: s.types.fill && avail.fill };
      if (!use.tf && !use.mcq && !use.fill) { toast('اختار نوع سؤال متاح في الملف ده'); return; }
      var res = generateQuiz(d.lines || [], d.linePages || [], { count: s.count, types: use, from: range.from, to: range.to });
      if (!res.questions.length) { toast('مفيش أسئلة كفاية في الجزء ده، جرّب جزء تاني'); return; }
      var set = {
        id: 's' + Date.now().toString(36),
        title: (d.title || 'كويز') + (range.label ? ' — ' + range.label : ''),
        fileName: d.fileName || '',
        pages: d.pages || 0,
        createdAt: new Date().toISOString(),
        questions: res.questions,
        lastResult: null,
        timer: s.timerOn ? s.timerMin : 0,
        section: range.label ? { label: range.label, from: range.from, to: range.to, index: range.index, of: range.of, ranges: range.ranges } : null,
        doc: (d.lines && d.lines.length && d.lines.length <= 6000) ? { lines: d.lines, linePages: d.linePages, pages: d.pages, fileName: d.fileName, title: d.title } : null
      };
      upsertSet(set);
      go('editor', { set: JSON.parse(JSON.stringify(set)) });
    });
    wrap.appendChild(genBtn);
    wrap.appendChild(el('div', 'note', s.count === 'all' ? 'هتاخد كل الأسئلة من أول الملف لآخره.' : 'الأسئلة بتتوزع على صفحات الملف كلها.'));
    return wrap;
  }

  /* ---------------- editor ---------------- */
  var TYPE_LABEL = { tf: 'صح/خطأ', mcq: 'اختيار', fill: 'فراغ' };

  function renderEditor() {
    var set = state.set;
    if (!set) { go('home'); return el('div'); }
    var wrap = el('div', 'screen');
    wrap.appendChild(header('الأسئلة', ar(set.questions.length) + ' سؤال', [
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
        upsertSet(set);
        render();
      });
      wrap.appendChild(dw);
    }

    var add = el('button', 'btn ghost', '+ ضيف سؤال بنفسك');
    add.addEventListener('click', function () {
      var q = { id: uid(), type: 'tf', q: 'صح أم خطأ:\n', answer: true };
      set.questions.push(q);
      upsertSet(set);
      state.editing = q.id;
      render();
    });
    wrap.appendChild(add);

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
    if (q.weak) {
      var w = el('span', 'chip gold', 'مش مضمون');
      w.style.marginInlineStart = '6px';
      var chips = el('div', 'qcard-actions');
      chips.appendChild(chip); chips.appendChild(w);
      var topLeft = chips;
    }
    var eb = el('button', 'round xs'); eb.innerHTML = ICON.edit; eb.setAttribute('aria-label', 'تعديل');
    eb.addEventListener('click', function () { state.editing = q.id; render(); });
    var db = el('button', 'round xs'); db.innerHTML = ICON.trash; db.setAttribute('aria-label', 'حذف');
    db.addEventListener('click', function () {
      state.set.questions = state.set.questions.filter(function (x) { return x.id !== q.id; });
      upsertSet(state.set);
      render();
    });
    top.appendChild(typeof topLeft !== 'undefined' ? topLeft : (function () { var c = el('div', 'qcard-actions'); c.appendChild(chip); return c; })());
    var right = el('div', 'qcard-actions');
    right.appendChild(eb); right.appendChild(db);
    top.appendChild(right);
    card.appendChild(top);

    card.appendChild(el('div', 'qtext', dt(q.q)));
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
      card.appendChild(el('div', 'answer-line', '<span>الإجابة:</span><b>' + (q.answer ? 'صح' : 'خطأ') + '</b>'));
    }
    if (q.src) card.appendChild(el('div', 'qsrc', 'من الملف: ' + dt(q.src)));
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
  function startSet(set) {
    var run = { set: JSON.parse(JSON.stringify(set)), i: 0, answers: [], answered: false, given: null, ok: false, timedOut: false };
    if (set.timer) run.deadline = Date.now() + set.timer * 60000;
    state.run = run;
    go('quiz');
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
    if (r.set.section && r.set.section.label) {
      wrap.appendChild(el('div', 'q-section', esc(r.set.section.label + ' · صفحات ' + ar(r.set.section.from) + '-' + ar(r.set.section.to))));
    }
    if (r.deadline) {
      var timer = el('div', 'timer', '<span class="tlabel">الوقت الباقي</span><b id="tleft">' + fmtTime(r.deadline - Date.now()) + '</b>');
      wrap.appendChild(timer);
    }

    var card = el('div', 'card');
    card.appendChild(el('div', 'q-type', TYPE_LABEL[q.type] === 'صح/خطأ' ? 'صح أم خطأ' : TYPE_LABEL[q.type] === 'اختيار' ? 'اختيار من متعدد' : 'أكمل الفراغ'));
    card.appendChild(el('div', 'q-big', dt(q.q.replace(/^(صح أم خطأ|أكمل الفراغ بالكلمة الصحيحة|اكتب الكلمة الناقصة):\n?/, ''))));
    wrap.appendChild(card);

    var body = el('div', 'stack');

    if (q.type === 'tf') {
      var tf = el('div', 'tf-row');
      var b1 = el('button', 'answer-btn', 'صح');
      var b2 = el('button', 'answer-btn', 'خطأ');
      b1.addEventListener('click', function () { answerTF(true, b1, b2); });
      b2.addEventListener('click', function () { answerTF(false, b1, b2); });
      tf.appendChild(b1); tf.appendChild(b2);
      body.appendChild(tf);
    } else if (q.type === 'mcq') {
      var opts = el('div', 'stack');
      var btns = [];
      q.options.forEach(function (o, oi) {
        var b = el('button', 'answer-btn');
        b.innerHTML = '<span class="mk">' + 'أبجد'.charAt(oi) + '</span><span>' + dt(o) + '</span>';
        b.addEventListener('click', function () { answerMCQ(oi, btns, q); });
        btns.push(b);
        opts.appendChild(b);
      });
      body.appendChild(opts);
    } else {
      var fr = el('div', 'fill-row');
      var inp = el('input', 'tin');
      inp.placeholder = 'اكتب الإجابة…';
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
      if (r.ok) fb.innerHTML = '<b>صح ✓</b><span>' + (q.type === 'fill' ? 'الإجابة: ' + esc(q.answer) : 'كده تمام') + '</span>';
      else {
        var right = q.type === 'tf' ? (q.answer ? 'صح' : 'خطأ') : q.type === 'mcq' ? q.options[q.answer] : q.answer;
        fb.innerHTML = '<b>غلط ✗</b><span>الإجابة الصحيحة: ' + esc(right) + '</span>';
      }
      body.appendChild(fb);
      var next = el('button', 'btn', r.i + 1 >= r.set.questions.length ? 'شوف النتيجة' : 'التالي');
      next.addEventListener('click', function () {
        if (r.i + 1 >= r.set.questions.length) finishRun();
        else { r.i++; r.answered = false; r.given = null; r.ok = false; render(); window.scrollTo(0, 0); }
      });
      body.appendChild(next);
    }

    wrap.appendChild(body);
    return wrap;
  }

  function markAnswer(ok, given) {
    var r = state.run;
    r.answered = true; r.ok = ok; r.given = given;
    r.answers.push({ id: r.set.questions[r.i].id, ok: ok, given: given });
    render();
  }
  function answerTF(v, b1, b2) {
    var q = state.run.set.questions[state.run.i];
    if (state.run.answered) return;
    var ok = (v === !!q.answer);
    var btns = [b1, b2];
    btns.forEach(function (b, i) {
      var val = i === 0;
      if (val === !!q.answer) b.classList.add('correct');
      else if (val === v) b.classList.add('wrong');
      else b.classList.add('dim');
    });
    markAnswer(ok, v ? 'صح' : 'خطأ');
  }
  function answerMCQ(oi, btns, q) {
    if (state.run.answered) return;
    btns.forEach(function (b, i) {
      if (i === q.answer) b.classList.add('correct');
      else if (i === oi) b.classList.add('wrong');
      else b.classList.add('dim');
    });
    markAnswer(oi === q.answer, q.options[oi]);
  }
  function answerFill(v) {
    if (state.run.answered) return;
    if (!String(v || '').trim()) { toast('اكتب إجابة الأول'); return; }
    var q = state.run.set.questions[state.run.i];
    markAnswer(answerMatches(v, q.answer, q.alts), String(v).trim());
  }

  function rightText(q) {
    if (q.type === 'tf') return q.answer ? 'صح' : 'خطأ';
    if (q.type === 'mcq') return q.options[q.answer];
    return q.answer;
  }

  function finishRun(timeout) {
    var r = state.run;
    if (r.done) return;
    r.done = true;
    r.timedOut = !!timeout;
    var total = r.set.questions.length;
    var correct = r.answers.filter(function (a) { return a.ok; }).length;
    var byId = {};
    r.answers.forEach(function (a) { byId[a.id] = a; });
    var mistakes = [];
    r.set.questions.forEach(function (q) {
      var a = byId[q.id];
      if (a && a.ok) return;
      mistakes.push({
        qid: q.id, q: q.q, type: q.type, options: q.options || null,
        answer: q.answer, right: rightText(q), given: a ? a.given : null,
        src: q.src || '', page: q.page || 0, weak: !!q.weak
      });
    });
    var set = loadSets().filter(function (s) { return s.id === r.set.id; })[0] || r.set;
    set.lastResult = { correct: correct, total: total, at: new Date().toISOString(), mistakes: mistakes, timedOut: !!timeout };
    upsertSet(set);
    r.correct = correct; r.total = total; r.mistakes = mistakes;
    go('result');
  }

  /* ---------------- result ---------------- */
  function mistakeList(mistakes, opts) {
    var list = el('div', 'card');
    mistakes.forEach(function (w) {
      var item = el('div', 'review-item');
      var head = el('div', 'review-head');
      if (w.page) head.appendChild(el('span', 'chip', 'ص ' + ar(w.page)));
      head.appendChild(el('span', 'review-q', dt(String(w.q || '').replace(/^(صح أم خطأ|أكمل الفراغ بالكلمة الصحيحة|اكتب الكلمة الناقصة):\n?/, ''))));
      item.appendChild(head);
      if (w.src) item.appendChild(el('div', 'qsrc', 'من الملف: ' + dt(w.src)));
      item.appendChild(el('div', 'review-ans you', '<span class="lbl">إجابتك</span><span>' + dt(w.given == null ? 'مفيش إجابة' : w.given) + '</span>'));
      item.appendChild(el('div', 'review-ans right', '<span class="lbl">الصح</span><span>' + dt(w.right) + '</span>'));
      list.appendChild(item);
    });
    return list;
  }

  function renderResult() {
    var r = state.run;
    if (!r) { go('home'); return el('div'); }
    var wrap = el('div', 'screen');
    wrap.appendChild(header('النتيجة', shortName(r.set.title), [iconBtn('close', 'رجوع', function () { go('home'); })]));

    var pct = Math.round((r.correct / r.total) * 100);
    var card = el('div', 'card');
    var sw = el('div', 'score-wrap');
    sw.appendChild(el('div', 'score-num', ar(r.correct) + ' <small>/ ' + ar(r.total) + '</small>'));
    var msg = pct >= 90 ? 'ممتاز، إنت حافظ النص ده' : pct >= 70 ? 'حلو، فاضل شوية مراجعة' : pct >= 50 ? 'نص ونص، راجع الأخطاء' : 'محتاج ترجع للنص تاني';
    sw.appendChild(el('div', 'score-msg', msg));
    if (r.timedOut) sw.appendChild(el('div', 'chip gold', 'انتهى الوقت'));
    card.appendChild(sw);
    var bar = el('div', 'bar gold');
    bar.style.marginTop = '14px';
    bar.appendChild(el('i', ''));
    bar.firstChild.style.width = Math.max(2, pct) + '%';
    card.appendChild(bar);
    wrap.appendChild(card);

    var mistakes = r.mistakes || [];
    if (mistakes.length) {
      wrap.appendChild(el('div', 'section-label', 'الأخطاء (' + ar(mistakes.length) + ')'));
      wrap.appendChild(mistakeList(mistakes));
    } else {
      wrap.appendChild(el('div', 'note', 'مفيش ولا غلطة. تمام.'));
    }

    var next = null;
    if (r.set.section && r.set.section.ranges && typeof r.set.section.index === 'number') {
      var nxt = r.set.section.ranges[r.set.section.index + 1];
      if (nxt) next = nxt;
    }
    if (next) {
      var nb = el('button', 'btn', 'الجزء التالي · صفحات ' + ar(next.from) + '-' + ar(next.to));
      nb.addEventListener('click', function () { nextSection(r.set, next); });
      wrap.appendChild(nb);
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

  function nextSection(set, range) {
    var doc = state.doc || set.doc;
    if (!doc || !doc.lines) { toast('الملف مش متاح، حمّله تاني'); go('home'); return; }
    var s = state.settings;
    var use = { tf: s.types.tf, mcq: s.types.mcq, fill: s.types.fill };
    var res = generateQuiz(doc.lines, doc.linePages || [], { count: s.count, types: use, from: range.from, to: range.to });
    if (!res.questions.length) { toast('مفيش أسئلة كفاية في الجزء ده'); return; }
    var idx = (set.section.index || 0) + 1;
    var newSet = {
      id: 's' + Date.now().toString(36),
      title: (doc.title || set.title || 'كويز') + ' — الجزء ' + ar(idx + 1),
      fileName: set.fileName, pages: set.pages,
      createdAt: new Date().toISOString(),
      questions: res.questions, lastResult: null,
      timer: set.timer || 0,
      section: { label: 'الجزء ' + ar(idx + 1), from: range.from, to: range.to, index: idx, of: set.section.of, ranges: set.section.ranges },
      doc: set.doc
    };
    upsertSet(newSet);
    state.doc = doc;
    go('editor', { set: JSON.parse(JSON.stringify(newSet)) });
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
    answerKey: answerKey, answerMatches: answerMatches, normalizeAr: normalizeAr
  };
})();
