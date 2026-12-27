/* Offline-Betrieb: erst Netz versuchen (für Updates), sonst die gespeicherte Fassung.
   Bei schlechtem Empfang wartet niemand länger als WAIT, die neue Fassung kommt dann beim nächsten Start. */
var WAIT = 3000;
var CACHE = 'dart-a3a23742b4';
/* Die Ansagen sind groß und ändern sich selten: eigener Speicher, geladen erst bei eingeschalteter Ansage */
var VOICE = 'ansage-e8e0fdcaed.bin', VOICE_CACHE = 'ansage-' + VOICE;
var FILES = ['./', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.map(function (k) { return (k.indexOf('dart-') === 0 && k !== CACHE) || (k.indexOf('ansage-') === 0 && k !== VOICE_CACHE) ? caches.delete(k) : null; }));
  }).then(function () { return self.clients.claim(); }));
});
/* Nur die eigenen Dateien landen im Speicher, nie Adressen mit Zusätzen oder Antworten eines Servers */
self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url), page = e.request.mode === 'navigate', key = page ? './' : null;
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.href === new URL(VOICE, location.href).href) {
    return e.respondWith(caches.open(VOICE_CACHE).then(function (c) {
      return c.match(VOICE).then(function (hit) {
        return hit || fetch(e.request).then(function (r) { return r.status === 200 ? c.put(VOICE, r.clone()).then(function () { return r; }, function () { return r; }) : r; });
      });
    }));
  }
  FILES.forEach(function (f) { if (new URL(f, location.href).href === url.href) key = f; });
  if (!key) return;
  var net = fetch(e.request).then(function (r) {
    if (r.ok && (!page || url.pathname === new URL('./', location.href).pathname)) { var copy = r.clone(); caches.open(CACHE).then(function (c) { return c.put(key, copy); }); }
    return r;
  });
  var saved = function () { return caches.match(key); };
  e.waitUntil(net.catch(function () {}));
  e.respondWith(Promise.race([net, new Promise(function (ok) { setTimeout(ok, WAIT); }).then(saved)])
    .then(function (r) { return r || net; }, saved));
});
