/* Service worker: makes the site work offline after the first visit.
   Strategy: serve from cache immediately, refresh the cache in the background
   (stale-while-revalidate), so a new deploy shows up on the next reload.
   MQTT over WebSockets is not a fetch request, so it is never touched here.
   If you add a file, list it in ASSETS and bump CACHE (v2 -> v3). */
const CACHE = 'solarmind-v10';
const ASSETS = [
  './', './index.html', './css/styles.css',
  './js/config.js', './js/icons.js', './js/engine.js', './js/source-fake.js',
  './js/render.js', './js/fx.js', './js/main.js',
  './manifest.webmanifest', './icon.svg',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    caches.match(e.request).then(hit => {
      const net = fetch(e.request).then(res => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
