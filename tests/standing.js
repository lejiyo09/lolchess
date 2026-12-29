// Nobody walks on the spot: what every tactician's model does is compared with whether it moves, through a round with redraws, a fight, a visit and the carousel.
// Usage: node tests/standing.js [tactician id]
require('./still');
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), root = path.resolve(__dirname, '..');
const srv = http.createServer((q, r) => fs.readFile(path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' }[path.extname(q.url.split('?')[0])] || 'application/octet-stream' }); r.end(d); }));
srv.listen(0, async () => {
  let fail = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; }, b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 800, height: 450 } }), errs = [];
  p.on('pageerror', e => errs.push(e.message)); await p.route(/^https:/, r => r.abort()); await p.goto(`http://127.0.0.1:${srv.address().port}/index.html`); await p.waitForFunction(() => window.TL?.state);
  await p.evaluate(async tac => {
    if (tac) TL.state.settings.tactician = tac; await TL.loadModelViewer(); const mount = window.TFT_BATTLE_STAGE; window.LOG = { bad: [], seen: {}, walked: 0, part: '' };
    window.TFT_BATTLE_STAGE = (...a) => {
      const s = mount(...a), put = s.put, at = {}; let live = true; s.put = (id, q) => { if (q) { const o = at[id] ||= { x: q.x, z: q.z, t: performance.now() }; if (Math.hypot(o.x - q.x, o.z - q.z) > .001) Object.assign(o, { x: q.x, z: q.z, t: performance.now() }); } put(id, q); }; const stop = s.stop; s.stop = () => { live = false; stop(); };
      const look = () => { if (!live) return; const now = performance.now(), m = s.moves(); for (const id in m) { if (!/tac:|^s:[pt]/.test(id) && !at[id]) continue; LOG.seen[LOG.part] = (LOG.seen[LOG.part] || 0) + 1; if (m[id] !== 'run') { delete (at[id] || {}).since; continue; } const o = at[id]; LOG.walked++; if (!o || now - o.t > 700) LOG.bad.push([LOG.part, id, o ? Math.round(now - o.t) : 'never moved']); } setTimeout(look, 60); }; look(); return s;
    };
    TL.go('sim'); const A = TL.views.sim._api; A.newGame({ combatMode: 'battle', scenario: { stage: 4, round: 2, hp: 80, gold: 60, level: 8, xp: 0, streak: 0 } }); const s = TL.state.sim; TL.still = true; s.choices = []; s.phase = 'planning'; s.board = ['ahri', 'garen', 'nidalee'].map((c, i) => ({ id: 'q' + i, champ: c, star: 3, items: [], pos: i * 2 + 7 })); TL.views.sim.render();
  }, process.argv[2]);
  const part = n => p.evaluate(n => { LOG.part = n; }, n), wait = ms => p.waitForTimeout(ms), draw = () => p.evaluate(() => TL.views.sim.render());
  await p.waitForSelector('.ig-tac.is3d,[data-tac=me].is3d,canvas.ar-3d', { timeout: 20000 }); await part('stands'); await wait(2500);
  const box = await p.locator('.ig-home .ar-field').boundingBox(), click = (x, y) => p.mouse.click(box.x + box.width * x, box.y + box.height * y, { button: 'right' });
  await part('walks'); await click(.6, .55); await wait(500); await part('redraws on the way'); for (let i = 0; i < 4; i++) { await draw(); await wait(150); } await wait(3500); await part('redraws at the goal'); for (let i = 0; i < 6; i++) { await draw(); await wait(250); } await wait(800);
  await part('visits'); await click(.35, .6); await wait(300); await p.evaluate(() => document.querySelector('[data-scout]')?.click()); await wait(2500); await p.evaluate(() => document.querySelector('[data-scout=me],#sHome,.back-home')?.click()); await wait(1200);
  await part('fight'); await click(.5, .6); await wait(200); await p.evaluate(() => TL.views.sim._api.fight()); await wait(9000);
  await part('carousel'); await p.evaluate(() => { const A = TL.views.sim._api; A.newGame({ encounter: 'random', combatMode: 'battle' }); TL.views.sim.render(); }); await wait(6000);
  const L = await p.evaluate(() => LOG); console.log('   ', JSON.stringify(L.seen)); ok(L.walked > 0, 'they do walk when they move (' + L.walked + ')'); ok(!L.bad.length, 'nobody walks on the spot ' + JSON.stringify(L.bad.slice(0, 6)) + ' ' + L.bad.length); ok(!errs.length, 'no JS errors ' + (errs[0] || ''));
  await b.close(); srv.close(); process.exit(fail ? 1 : 0);
});
