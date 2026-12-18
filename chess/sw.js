/* 小柒棋牌 service worker — PWA 离线缓存
   策略：HTML/JSON network-first（新版及时生效，断网用缓存）；静态资源 cache-first。
   发新版时 bump CACHE 版本名；activate 只清自己前缀的旧缓存，不影响主站/其他子站。 */
var CACHE = 'chess-v20261218-3';
var APP_SHELL = ["./", "./index.html", "./board.html", "./mahjong.html", "./tarot.html", "./portraits.js", "../favicon.svg", "../icon.svg"];
self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return Promise.all(APP_SHELL.map(function (url) {
      return cache.add(url).catch(function () {});
    }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (key) {
      return (key.indexOf('chess-') === 0 && key !== CACHE) ? caches.delete(key) : null;
    }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  var networkFirst = request.mode === 'navigate' || /\.html$/.test(url.pathname) || url.pathname.endsWith('/') || /\.json$/.test(url.pathname);
  if (networkFirst) {
    event.respondWith(fetch(request).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(request, copy); });
      return res;
    }).catch(function () { return caches.match(request, {ignoreSearch: true}); }));
  } else {
    event.respondWith(caches.match(request).then(function (hit) {
      return hit || fetch(request).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(request, copy); });
        return res;
      });
    }));
  }
});
