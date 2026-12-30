/* كويزات — offline cache. BUILD=UPQKNhDo */
var CACHE = 'quiz-' + '__BUILD__';
var ASSETS = ["./pdf.min.W1eZ5vjG.js","./pdf.worker.qvfMJdw7.js","./plex-ar-400.YBDnQ3OX.woff2","./plex-ar-500.kK72TqXl.woff2","./plex-ar-600.FnNKWtsn.woff2","./plex-ar-700.BMcwtCkn.woff2","./style.HxcucWvS.css","./app.2tNSwENK.js","./icon.svg","./manifest.webmanifest","./index.html","./sw.js","./index.html"];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); });
      return res;
    }).catch(function () { return caches.match(req).then(function (r) { return r || caches.match('./index.html'); }); }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    return hit || fetch(req).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); });
      return res;
    });
  }));
});
