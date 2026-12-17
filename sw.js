/* 六级阅读精练 service worker — 离线缓存
   策略：
   - HTML 页面与 JSON 数据（editions/content/content-b/vocab/zhenti）：network-first，保证新一期与题库及时更新，断网时用缓存
   - 静态资源（css/js/icon/manifest）：cache-first；app.js/style.css 在 index.html 里带版本号，
     发新版时改版本号即换新 URL，不会被旧缓存卡住
   - PDF：只走网络不缓存（文件大，避免占满存储）
   发新版时同步 bump CACHE 版本名，activate 会清掉旧缓存。 */
var CACHE = 'cet6-v20261216-1';
var APP_SHELL = [
  './',
  './index.html',
  './style.css?v=20261213f',
  './app.js?v=20261213f',
  './manifest.json',
  './icon.svg',
  './editions.json'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(APP_SHELL.map(function (url) {
        return cache.add(url).catch(function () { /* 单个失败不阻塞安装 */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return (key.indexOf('cet6-') === 0 && key !== CACHE) ? caches.delete(key) : null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isDataRequest(url, request) {
  return request.mode === 'navigate' ||
    /\.html$/.test(url.pathname) ||
    url.pathname.endsWith('/') ||
    /\.json$/.test(url.pathname);
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  /* PDF 不缓存 */
  if (/\.pdf$/i.test(url.pathname)) return;

  if (isDataRequest(url, request)) {
    /* network-first：先网络，成功则更新缓存；失败用缓存，导航再兜底 index */
    event.respondWith(
      fetch(request).then(function (response) {
        if (response && response.ok) {
          var copy = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
        }
        return response;
      }).catch(function () {
        return caches.match(request).then(function (cached) {
          if (cached) return cached;
          if (request.mode === 'navigate') return caches.match('./index.html');
          return new Response('离线且无缓存', { status: 503, statusText: 'Offline' });
        });
      })
    );
    return;
  }

  /* 静态资源 cache-first */
  event.respondWith(
    caches.match(request).then(function (cached) {
      if (cached) return cached;
      return fetch(request).then(function (response) {
        if (response && response.ok) {
          var copy = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
        }
        return response;
      });
    })
  );
});
