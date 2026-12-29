// Models and pictures are fetched ahead, kept in the browser, and opened before the shop's champions reach the board.
require('./still');
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), root = path.resolve(__dirname, '..');
(async () => {
  let fail = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; }, asked = [];
  const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'); asked.push(u); fs.readFile(path.join(root, u), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(u)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] }), c = await b.newContext({ viewport: { width: 640, height: 360 } }), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { for (const k of ['drawElements', 'drawArrays']) WebGL2RenderingContext.prototype[k] = () => {}; }); // no graphics chip here: drawing would hide the loading time
  await p.route(/^https:/, r => r.abort()); const open = async () => { await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction(() => window.TL?.state && TL.preload); };
  try {
    const M = JSON.parse(fs.readFileSync(path.join(root, 'assets/models/index.js'), 'utf8').match(/TFT_MODELS=(.*);/)[1]), all = Object.values(M).flatMap(g => Object.values(g || {})).filter(x => typeof x === 'string'), ahead = all.filter(x => !/tacticians\/(?!1\.)/.test(x)); // of the tacticians only the chosen one
    ok(all.length > 100 && all.every(f => fs.readFileSync(path.join(root, f)).readUInt16BE(0) === 0x1f8b), 'every packed model is there');
    await open(); let loads = 0; p.on('load', () => loads++);
const kept = () => p.evaluate(async () => (await (await caches.open('tft-models-' + TFT_MODELS.v)).keys()).length); let n = 0; for (let i = 0; i < 80 && (n = await kept()) < ahead.length + 2; i++) await p.waitForTimeout(500);
    ok(n === ahead.length + 2 /* the tactician's emotes */, 'all models fetched ahead, nobody playing: ' + n);
    await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 }); await p.waitForTimeout(500); ok(loads === 0, 'the first visit does not reload by itself');
    asked.length = 0; await open(); await p.evaluate(() => { TL.state.sim = null; TL.go('sim'); }); await p.evaluate(() => { TL.still = true; }); await p.click('#ngStart');
    await p.evaluate(() => { const s = TL.state.sim; Object.assign(s, { phase: 'planning', stage: 3, round: 2, choices: [] }); s.board = [{ id: 'a', champ: 'garen', star: 1, items: [], pos: 3 }]; s.shop = ['jax', 'lux', 'vayne', 'ahri', 'ekko']; TL.views.sim.render(); });
    await p.waitForFunction(() => document.querySelectorAll('.is3d').length >= 1, null, { timeout: 15000 }); await p.waitForTimeout(2500);
    // The winners' dance is a file of its own: fetched while planning when the idle saving has not reached it yet
    ok(!asked.some(u => /\.glb$|\.js$/.test(u) && u !== '/sw.js' && !/tacticians|\.dance\./.test(u)), 'second visit: no model or script asked from the server ' + asked.filter(u => /\.glb$|\.js$/.test(u)).slice(0, 3));
    const ms = await p.evaluate(async () => { const s = TL.state.sim, n = () => document.querySelectorAll('.is3d').length, was = n(), t = performance.now(); s.board.push({ id: 'b', champ: 'ahri', star: 1, items: [], pos: 5 }); TL.views.sim.render(); while (n() <= was && performance.now() - t < 5000) await new Promise(r => setTimeout(r, 0)); return performance.now() - t; });
    ok(ms < 300, 'a champion from the shop stands at once (' + Math.round(ms) + ' ms)'); const far = await p.evaluate(() => { const a = [...TL.data.champs().flatMap(c => [TL.img.champSplash(c.id), TL.img.champIcon(c.id)]), ...TL.data.augs().map(x => TL.img.aug(x.id))].filter(Boolean); return a.filter(u => /^https?:/.test(u)); });
    ok(!far.length, 'shop, face and augment pictures come with the app ' + far.slice(0, 3)); ok(!errs.length, 'no page errors ' + errs[0]);
  } catch (e) { ok(false, e.message.slice(0, 300)); }
  await b.close(); srv.close(); process.exit(fail ? 1 : 0);
})();
