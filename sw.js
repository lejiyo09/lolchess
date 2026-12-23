/* PWA service worker — offline app shell for GitHub Pages / any http(s) host (not used on file://).
   Strategy: precache everything on install; network-first for navigations/data/code so updates arrive when online,
   cache fallback when offline. Bump VERSION on every release so clients pick up the new shell. */
const VERSION = '2.51.1';
const CACHE = 'tft-lab-' + VERSION;
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './css/app.css?v=2.51.1', './css/ingame.css?v=2.51.1', './data/bundle.js?v=2.51.1', './data/cosmetics.js?v=2.51.1',
  './assets/index.js?v=2.51.1', './assets/models/index.js?v=2.51.1', './assets/consumables.js?v=2.51.1', './js/core.js?v=2.51.1', './js/dashboard.js?v=2.51.1', './js/meta.js?v=2.51.1', './js/builder.js?v=2.51.1', './js/abilities.js?v=2.51.1', './js/battle.js?v=2.51.1', './js/vendor/peerjs.min.js?v=2.51.1', './js/mp.js?v=2.51.1', './js/sim.js?v=2.51.1', './js/ranked.js?v=2.51.1', './js/augments.js?v=2.51.1', './js/scout.js?v=2.51.1',
  './js/drill.js?v=2.51.1', './js/records.js?v=2.51.1', './js/settings.js?v=2.51.1', './js/local-models.js?v=2.51.1', './js/arena.js?v=2.51.1', './js/cdragon-models.js?v=2.51.1', './js/battle3d.js?v=2.51.1', './js/trait-fx.js?v=2.51.1', './js/ability-fx.js?v=2.51.1', './js/ingame.js?v=2.51.1', './js/concert.js?v=2.51.1', './js/hud.js?v=2.51.1', './js/unlock.js?v=2.51.1', './js/collection.js?v=2.51.1', './js/vendor/model-viewer.min.js?v=2.51.1', './js/app.js?v=2.51.1',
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
  const isTftImage = ((url.origin === 'https://ddragon.leagueoflegends.com' && path.startsWith('/cdn/16.24.1/img/tft-')) ||
    (url.origin === 'https://raw.communitydragon.org' && (path.startsWith('/latest/game/assets/maps/') || path.startsWith('/latest/game/assets/loadouts/tftmapskins/') || path.startsWith('/latest/game/assets/ux/') || path.startsWith('/latest/game/ko_kr/assets/ux/') || path.startsWith('/latest/game/uiautoatlas/') || path.startsWith('/16.24/game/')))) &&
    ['.png', '.webp', '.jpg', '.jpeg', '.skn'].some(ext => path.endsWith(ext));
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
  if (path.includes('/assets/models/') && path.endsWith('.glb')) { // large and the same in every version: kept in a cache of their own
    e.respondWith(caches.open('tft-models').then(async c => (await c.match(req, { ignoreSearch: true })) || fetch(req).then(r => { if (r && r.ok) c.put(req, r.clone()); return r; })));
    return;
  }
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
