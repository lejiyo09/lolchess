// The booms of the prestige tacticians (assets/boomfx, tools/model-viewer/boom.js): each opens, strikes once, takes exactly the damage and leaves nothing behind; without the client's pictures the usual boom plays.
// The pictures come from the net: here every one is a white dot. Also the benches: nine places in a row for each arena, following the arena that is shown
require('./still');
const { chromium } = require('playwright'), path = require('path'), http = require('http'), fs = require('fs'); let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log(c ? '  ✓' : '  ✗', m); };
const DOT = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==', 'base64');
(async () => {
  const R = path.resolve(__dirname, '..'), T = { js: 'text/javascript', css: 'text/css', html: 'text/html', webp: 'image/webp', json: 'application/json', webm: 'video/webm' };
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); fs.readFile(path.join(R, u === '/' ? 'index.html' : u), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[u.split('.').pop()] || (u === '/' ? 'text/html' : 'application/octet-stream') }); r.end(d); }); }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), errs = [];
  const open = async there => { const c = await b.newContext({ viewport: { width: 640, height: 360 }, serviceWorkers: 'block' }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await c.route(/^https:/, r => there && /\.png$/.test(r.request().url()) ? r.fulfill({ body: DOT, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }) : r.abort()); await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction(() => window.TL?.state && TL.battle3d); return p; };
  const play = (p, ids) => p.evaluate(async ids => {
    TL.state.settings.gfx = 'high'; /* never steps down */ document.body.innerHTML = '<div id="f" style="position:relative;width:160px;height:90px"></div>'; const field = document.querySelector('#f'), view = TL.arena.view(false), d3 = TL.battle3d.attach(field, view, null, {}, null), out = {}, wait = ms => new Promise(r => setTimeout(r, ms));
    d3.statics([{ id: 'tac:me', tactician: true, tac: '1', star: 1, side: 'P', at: [1165, 1350], node: field }]); await wait(300); let Q = [], now = performance.now(); window.requestAnimationFrame = f => { Q.push(f); return Q.length; };
    for (const id of ids) {
      await TL.battle3d.readyBoom(id); const hits = []; let hurt = 0, kind = null; const n0 = field.children.length;
      TL.tactician.boom({ own: x => kind = d3.boom(id, x), hurt: () => hurt++, field, view, from: [1165, 1350], to: () => [2835, 2560], units: [[1700, 1500], [2200, 1700]], stage: 5, boom: 'default', onHit: (n, last) => hits.push([n, last]) });
      let k = 0; while ((Q.length && field.children.length > n0) && k++ < 400) { now += 100; const q = Q; Q = []; q.forEach(f => f(now)); await wait(2); } out[id] = { kind, sum: hits.at(-1)?.[0], n: hits.length, last: hits.filter(h => h[1]).length, time: +(k * .1).toFixed(1), clean: field.children.length === n0 };
    } return out; }, ids);
  const all = fs.readdirSync(R + '/assets/boomfx').map(f => f.replace('.json', '')), [p, q, z] = await Promise.all([open(true), open(true), open(false)]), half = all.length / 2, [x, y, none] = await Promise.all([play(p, all.slice(0, half)), play(q, all.slice(half)), play(z, all.slice(0, 1))]), got = { ...x, ...y };
  const own = await z.evaluate(() => Object.keys(TL.tactician.OWN)); ok(own.sort().join() === all.slice().sort().join(), 'every one has its file and its moment: ' + all.length);
  for (const id of all) ok(got[id].kind === (['38003', '45003'].includes(id) ? 2 : 1) && got[id].last === 1 && got[id].n === 3 && got[id].time < 9 && got[id].clean, id + ' ' + JSON.stringify(got[id]));
  const o = Object.values(none)[0]; ok(o.kind === 0 && o.last === 1 && o.n === 3 && o.time < 4, 'without the pictures the usual boom: ' + JSON.stringify(o));
  const seats = await z.evaluate(() => { const V = TL.arena.view(false, undefined, 'cafe'), at = () => [0, 8].flatMap(i => [V.bench(i), V.bench(i, true)]).join(), a = at(), f = document.createElement('div'); document.body.append(f); V.dress ? V.dress('court') : 0; return { a, b: at(), dress: !!V.dress, row: Object.keys(TL.arena.ARENAS).map(id => { const W = TL.arena.view(false, undefined, id); return [id, ...[false, true].map(w => Math.abs(W.bench(8, w)[0] - W.bench(0, w)[0]))]; }) }; });
  ok(seats.row.length === 14 && seats.row.every(r => r[1] > 1450 && r[1] < 1600 && r[2] > 1450 && r[2] < 1600), 'nine places within the row of every arena: ' + JSON.stringify(seats.row)); if (seats.dress) ok(seats.a !== seats.b, 'the places go with the arena that is shown');
  ok(!errs.length, 'no JS errors ' + errs.slice(0, 2)); await b.close(); srv.close(); console.log(fail ? fail + ' failed' : 'ALL PASS'); process.exit(fail ? 1 : 0);
})();
