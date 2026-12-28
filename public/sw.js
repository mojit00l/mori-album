/* iMoments (formerly Mori Album) — service worker
   - App shell (HTML, CSS, JS, manifest): NETWORK-FIRST with cache fallback (cache is only
     used when the network is unavailable). This guarantees an iPhone can never pair a new
     index.html with a stale cached styles.css / app.js.
   - Images & fonts: cache-first (fast, offline-friendly).
   - Private /api/* traffic: never cached — always straight to the network. */
var CACHE_NAME = 'mori-album-shell-v11';
var SHELL = [
  '/',
  '/index.html',
  '/styles.css',
  '/app.js',
  '/manifest.webmanifest',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/apple-touch-icon.png',
  '/favicon.png',
  '/favicon-32.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/fonts/Vazirmatn.woff2',
  '/fonts/Inter-latin.woff2',
  '/fonts/Inter-latin-ext.woff2'
];

// Markup / code that must always match the deployed version → network-first.
var NETWORK_FIRST_RE = /\.(?:html?|css|js|mjs|webmanifest|json)$/i;

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

function isNetworkFirst(req, url) {
  if (req.mode === 'navigate') return true;
  if (url.pathname === '/' || url.pathname === '') return true;
  return NETWORK_FIRST_RE.test(url.pathname);
}

function putInCache(req, res) {
  if (!res || !res.ok) return;
  try {
    var copy = res.clone();
    caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
  } catch (e) { /* opaque / non-cloneable responses are simply not cached */ }
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Private, authenticated API + photo streams: never cached by the service worker.
  if (url.pathname.indexOf('/api/') === 0) return;

  // HTML, CSS, JS, manifest (and app navigations): network-first; fall back to cache ONLY when offline.
  if (isNetworkFirst(req, url)) {
    event.respondWith(
      fetch(req).then(function (res) {
        putInCache(req, res);
        return res;
      }).catch(function () {
        return caches.match(req).then(function (cached) {
          if (cached) return cached;
          if (req.mode === 'navigate') {
            var navKey = (url.pathname === '/' || url.pathname === '') ? '/index.html' : url.pathname;
            return caches.match(navKey).then(function (c2) {
              return c2 || caches.match('/index.html');
            });
          }
          return cached;
        });
      })
    );
    return;
  }

  // Images, fonts and everything else: cache-first, refresh in the background when online.
  event.respondWith(
    caches.match(req).then(function (cached) {
      var network = fetch(req).then(function (res) {
        putInCache(req, res);
        return res;
      }).catch(function () { return cached; });
      return cached || network;
    })
  );
});
