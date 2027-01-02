/* PWA service worker — offline app shell for GitHub Pages / any http(s) host (not used on file://).
   Strategy: precache everything on install; code and data are cache-first (their address carries the version), pages network-first
   so updates arrive when online, cache fallback when offline. Bump VERSION on every release so clients pick up the new shell. */
const VERSION = '2.80.0';
const CACHE = 'tft-lab-' + VERSION;
const ART = 'tft-art-1'; // the game's pictures from Riot and CommunityDragon: kept for all later versions
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './css/app.css?v=2.80.0', './css/ingame.css?v=2.80.0', './css/client.css?v=2.80.0', './js/online-config.js?v=2.80.0', './js/online.js?v=2.80.0', './js/client.js?v=2.80.0', './js/tour.js?v=2.80.0', './js/history.js?v=2.80.0', './data/bundle.js?v=2.80.0', './data/cosmetics.js?v=2.80.0',
  './assets/index.js?v=2.80.0', './assets/models/index.js?v=2.80.0', './assets/consumables.js?v=2.80.0', './js/core.js?v=2.80.0', './js/dashboard.js?v=2.80.0', './js/place.js?v=2.80.0', './js/meta.js?v=2.80.0', './js/builder.js?v=2.80.0', './js/abilities.js?v=2.80.0', './js/aug-rules.js?v=2.80.0', './js/battle.js?v=2.80.0', './js/ahead.js?v=2.80.0', './js/perf.js?v=2.80.0', './js/vendor/peerjs.min.js?v=2.80.0', './js/mp.js?v=2.80.0', './js/trait-on.js?v=2.80.0', './js/tactician-data.js?v=2.80.0', './js/looks.js?v=2.80.0', './js/tactician.js?v=2.80.0', './js/finisher.js?v=2.80.0', './js/advisor.js?v=2.80.0', './js/orbs.js?v=2.80.0', './js/sim.js?v=2.80.0', './js/ranked.js?v=2.80.0', './js/augments.js?v=2.80.0', './js/scout.js?v=2.80.0',
  './js/drill.js?v=2.80.0', './js/records.js?v=2.80.0', './js/settings.js?v=2.80.0', './js/local-models.js?v=2.80.0', './js/arena.js?v=2.80.0', './js/cdragon-models.js?v=2.80.0', './js/battle3d.js?v=2.80.0', './js/preload.js?v=2.80.0', './js/trait-fx.js?v=2.80.0', './js/ability-icons.js?v=2.80.0', './js/vfx.js?v=2.80.0', './js/arena-cast.js?v=2.80.0', './js/ability-scenes.js?v=2.80.0', './js/ability-fx.js?v=2.80.0', './js/mixer.js?v=2.80.0', './js/ingame.js?v=2.80.0', './js/concert.js?v=2.80.0', './js/hud.js?v=2.80.0', './js/unlock.js?v=2.80.0', './js/collection.js?v=2.80.0', './js/vendor/model-viewer.min.js?v=2.80.0', './js/app.js?v=2.80.0',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-192.png', './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-32.png',
];
self.addEventListener('install', e => {
  // cache: 'reload' bypasses the HTTP cache so a new version never precaches stale files
  // app shell + every bundled art asset (portraits, trait & item icons) so the PWA looks right offline
  e.waitUntil(caches.open(CACHE).then(async c => {
    await c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })));
    try { // pictures: copied from the last version's cache unless their hash changed
      const res = await fetch('./assets/files.json', { cache: 'reload' }), list = await res.clone().json(), was = {};
      for (const k of (await caches.keys()).filter(k => k.startsWith('tft-lab-') && k !== CACHE)) { const old = await caches.open(k), had = await old.match('./assets/files.json').then(r => r && r.json()).catch(() => null); if (had && !Array.isArray(had)) for (const u in had) was[u] = [old, had[u]]; }
      await Promise.all(Object.keys(list).map(async u => { const [old, hash] = was[u] || [], r = hash === list[u] && await old.match('./' + u); if (r) await c.put('./' + u, r); }));
      // what is new or changed is fetched by the page (js/preload.js): waiting for it here would leave the app without its offline copy when it is closed early
      await c.put('./assets/files.json', res);
    } catch (err) { /* art is optional; runtime cache fills it */ }
  }));
});
self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => (k.startsWith('tft-lab-') && k !== CACHE) || k === 'tft-models').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Official TFT Data Dragon art: cache champion, ability, arena and tactician pictures for offline use.
  const path = url.pathname.toLowerCase();
  const isTftImage = ((url.origin === 'https://ddragon.leagueoflegends.com' && path.startsWith('/cdn/16.24.1/img/')) ||
    url.origin === 'https://raw.communitydragon.org' || url.origin === 'https://explore.communitydragon.org') &&
    ['.png', '.webp', '.jpg', '.jpeg', '.skn', '.scb', '.sco', '.skl', '.anm', '.bin.json', '.otf'].some(ext => path.endsWith(ext));
  if (isTftImage) {
    e.respondWith((async () => {
      const cache = await caches.open(ART);
      const cached = await cache.match(req, { ignoreVary: true });
      if (cached && cached.type === 'opaque' && req.mode === 'cors') { const r = await fetch(req); if (r.ok) await cache.put(req, r.clone()); return r; }
      if (cached) return cached;
      // asked for with CORS, so the browser does not count each one as several megabytes of storage
      const response = req.mode === 'no-cors' ? await fetch(req.url, { mode: 'cors', credentials: 'omit' }).catch(() => fetch(req)) : await fetch(req);
      if (response && (response.ok || response.type === 'opaque')) cache.put(req, response.clone()).catch(() => {});
      return response;
    })());
    return;
  }
  if (url.origin !== location.origin) return;
  if (path.includes('/assets/models/') && path.endsWith('.glb')) return; // the page keeps these itself (TL.models.bytes)
  if (url.searchParams.has('v')) { // code and data carry the version in their address, so what is kept is never out of date
    e.respondWith(caches.open(CACHE).then(async c => (await c.match(req)) || fetch(req).then(r => { if (r && r.ok && r.type === 'basic' && url.searchParams.get('v') === VERSION) c.put(req, r.clone()).catch(() => {}); return r; }).catch(() => c.match(req, { ignoreSearch: true }).then(m => m || Response.error()))));
    return;
  }
  if (/\/assets\/(splashes|faces|augments|clips)\//.test(path)) { // the same in every version, so kept with the game's pictures
    e.respondWith(caches.open(ART).then(async c => (await c.match(req)) || fetch(req).then(r => { if (r && r.ok) c.put(req, r.clone()).catch(() => {}); return r; })));
    return;
  }
  if (new URL(req.url).pathname.includes('/assets/')) { // art: cache-first
    e.respondWith(caches.match(req).then(m => m || fetch(req).then(r => { if (r && r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return r; })));
    return;
  }
  const kept = () => caches.match(req, { ignoreSearch: true }).then(m => m || (req.mode === 'navigate' ? caches.match('./index.html') : undefined));
  const net = fetch(req).then(r => {
    if (r && r.ok && r.type === 'basic') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return r;
  });
  const wait = new Promise(ok => setTimeout(ok, 2500)).then(kept).then(m => m || net); // a slow line opens the page that is kept
  e.respondWith(Promise.race([net, wait]).catch(() => kept().then(m => m || Response.error())));
});
