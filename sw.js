/* PWA service worker — offline app shell for GitHub Pages / any http(s) host (not used on file://).
   Strategy: precache everything on install; network-first for navigations/data/code so updates arrive when online,
   cache fallback when offline. Bump VERSION on every release so clients pick up the new shell. */
const VERSION = '2.45.17';
const CACHE = 'tft-lab-' + VERSION;
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './css/app.css?v=2.45.17', './data/bundle.js?v=2.45.17', './data/cosmetics.js?v=2.45.17',
  './assets/index.js?v=2.45.17', './assets/models/index.js?v=2.45.17', './assets/consumables.js?v=2.45.17', './js/core.js?v=2.45.17', './js/dashboard.js?v=2.45.17', './js/meta.js?v=2.45.17', './js/builder.js?v=2.45.17', './js/abilities.js?v=2.45.17', './js/battle.js?v=2.45.17', './js/vendor/peerjs.min.js?v=2.45.17', './js/mp.js?v=2.45.17', './js/sim.js?v=2.45.17', './js/ranked.js?v=2.45.17', './js/augments.js?v=2.45.17', './js/scout.js?v=2.45.17',
  './js/drill.js?v=2.45.17', './js/records.js?v=2.45.17', './js/settings.js?v=2.45.17', './js/collection.js?v=2.45.17', './js/app.js?v=2.45.17',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-192.png', './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-32.png',
];
self.addEventListener('install', e => {
  // cache: 'reload' bypasses the HTTP cache so a new version never precaches stale files
  // app shell + every bundled art asset (portraits, trait & item icons) so the PWA looks right offline
  e.waitUntil(caches.open(CACHE).then(async c => {
    await c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })));
    try { const list = await (await fetch('./assets/files.json', { cache: 'reload' })).json(); await c.addAll(list.map(u => './' + u)); } catch (err) { /* art is optional; runtime cache fills it */ }
  }));
});
self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('tft-lab-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Official TFT Data Dragon art: cache champion icons/splashes, arenas and tacticians for offline use.
  const path = url.pathname.toLowerCase();
  const isTftImage = url.origin === 'https://ddragon.leagueoflegends.com' &&
    path.startsWith('/cdn/16.24.1/img/tft-') &&
    ['.png', '.webp', '.jpg', '.jpeg'].some(ext => path.endsWith(ext));
  if (isTftImage) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(req);
      if (cached) return cached;
      try {
        const response = await fetch(req);
        if (response && (response.ok || response.type === 'opaque')) await cache.put(req, response.clone());
        return response;
      } catch (err) {
        const fallback = await cache.match(req);
        if (fallback) return fallback;
        throw err;
      }
    })());
    return;
  }
  if (url.origin !== location.origin) return;
  if (new URL(req.url).pathname.includes('/assets/')) { // art: cache-first
    e.respondWith(caches.match(req).then(m => m || fetch(req).then(r => { if (r && r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; })));
    return;
  }
  e.respondWith(
    fetch(req).then(r => {
      if (r && r.ok && r.type === 'basic') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return r;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(m => m || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
