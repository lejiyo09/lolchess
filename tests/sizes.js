// Who grows, by how much and where it is seen: on the own field, on the bench, in a fight. And Jhin's fixed shots.
require('./still');
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), root = path.resolve(__dirname, '..');
const srv = http.createServer((q, r) => fs.readFile(path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' }[path.extname(q.url.split('?')[0])] || 'application/octet-stream' }); r.end(d); }));
srv.listen(0, async () => {
  let fail = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; }, near = (a, b, e = .011) => Math.abs(a - b) <= e;
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 800, height: 450 } }), errs = [];
  p.on('pageerror', e => errs.push(e.message)); await p.route(/^https:/, r => r.abort()); await p.goto(`http://127.0.0.1:${srv.address().port}/index.html`); await p.waitForFunction(() => window.TL?.views?.sim?._api);
  const run = (us, foes, o = {}) => p.evaluate(([us, foes, o]) => { const r = TL.battle.seeded(5, () => TL.battle.run(us, foes, { enemyNoTraits: true, record: true, ...o })), ev = r.frames.flatMap(f => (f.e || []).map(e => [f.t, ...e])); return { u: r.units.map(u => ({ id: u.id, champ: u.champ, big: u.big || 1, sci: u.sci, hypeHp: u.hypeHp })), ev, mana: r.frames.map(f => f.u.map(x => [x[0], x[5]])) }; }, [us, foes, o]);
  const wall = [{ champ: 'garen', star: 4, items: ['warmogs-armor', 'warmogs-armor'], pos: 3 }];
  for (const [star, gap] of [[2, 1.19], [3, .96]]) {
    const r = await run([{ champ: 'jhin', star, items: [], pos: 24 }], wall), id = r.u.find(u => u.champ === 'jhin').id, t = [...new Set(r.ev.filter(e => e[1] === 'a' && e[2] === id).map(e => e[0]))], d = t.slice(1, 9).map((x, i) => x - t[i]), avg = d.reduce((a, x) => a + x, 0) / d.length;
    ok(near(avg, gap, .06), `Jhin ${star}★ shoots every ${avg.toFixed(2)} s (attack speed ${(1 / gap).toFixed(2)})`); const m = [...new Set(r.mana.flat().filter(x => x[0] === id).map(x => x[1]))].sort(); ok(m.every(x => x >= 1 && x <= 4), `his bar counts the shots down: ${m}`);
  }
  let r = await run([{ champ: 'renekton', star: 3, items: ['blue-buff', 'warmogs-armor', 'warmogs-armor'], pos: 3 }], wall); const k = r.ev.filter(e => e[2] === 'grow').map(e => +e[4].k.toFixed(2)); ok(near(k[0], 1.17) && near(k[1], 1.34) && Math.max(...k) <= 2, `Renekton with every cast: ${k.slice(0, 8)}`);
  r = await run([{ champ: 'tristana', star: 2, items: ['warmogs-armor'], pos: 24 }, { champ: 'jinx', star: 2, items: [], pos: 26 }, { champ: 'garen', star: 2, items: [], pos: 3 }], wall); ok(near(r.u[0].big, 1.1) && r.u[1].big === 1, 'the Big Shot is 1.1 times as big, the other Hitmaker is not');
  // the app itself: what the stages are told
  const seen = await p.evaluate(async () => {
    await TL.loadModelViewer(); const mount = window.TFT_BATTLE_STAGE, G = window.G = {}; window.TFT_BATTLE_STAGE = (...a) => { const s = mount(...a), st = s.statics; (a[2] || []).forEach(u => { G['f:' + u.id] = u.grow; }); s.statics = l => { l.forEach(u => { if (u) G[u.id] = u.grow; }); st(l); }; return s; };
    const hit = ['tristana', 'jinx'], wait = ms => new Promise(f => setTimeout(f, ms));
    TL.go('sim'); const A = TL.views.sim._api; A.newGame({ combatMode: 'battle', scenario: { stage: 4, round: 2, hp: 80, gold: 0, level: 9, xp: 0, streak: 0 } }); const s = TL.state.sim; TL.still = true; s.choices = []; s.phase = 'planning'; s.augments = [];
    s.board = ['kobuko', 'swain', ...hit].map((champ, i) => ({ id: 'q' + i, champ, star: 2, items: i === 2 ? ['warmogs-armor'] : [], pos: i * 2 })); s.bench[0] = { id: 'bb', champ: 'baron-nashor', star: 1, items: [] }; s.trk.hype = 1000; TL.views.sim.render(); await wait(1500);
    const first = { ...G }, champs = s.board.map(u => u.champ); s.augments = [...['money-hungry', 'giant-and-mighty'].map(i => TL.data.augs().find(a => a.id === i))]; s.orbs = [{ id: 'c1', k: 'coin', g: 20, at: [1100, 1500] }]; A.openOrb('c1'); TL.views.sim.render(); await wait(900); const second = { ...G }; s.orbs = [{ id: 'c2', k: 'coin', g: 40, at: [1100, 1500] }]; A.openOrb('c2'); TL.views.sim.render(); await wait(900);
    return { first, second, third: { ...G }, champs };
  });
  const at = (o, id) => Object.entries(o).find(([k]) => k === id || k.endsWith(':' + id))?.[1] || 1; console.log('   ', JSON.stringify(seen));
  ok(near(at(seen.first, 'q0'), 1.3), 'Kobuko on the field: 1000 hype → ' + at(seen.first, 'q0')); ok(at(seen.first, 'q1') === 1, 'Swain does not grow with Health'); ok(near(at(seen.first, 'q2'), 1.1) && near(at(seen.first, 'q3'), 1), 'of two Hitmakers the one with the item is bigger');
  ok(at(seen.first, 'bb') === .9, 'Baron on the bench ' + at(seen.first, 'bb')); ok(near(at(seen.second, 'q1'), 1.12), 'Giant and Mighty ' + at(seen.second, 'q1')); ok(near(at(seen.second, 'tac:me'), 1.3) && near(at(seen.third, 'tac:me'), 1.85), 'Money Hungry: 20 gold ' + at(seen.second, 'tac:me') + ', 60 gold ' + at(seen.third, 'tac:me'));
  ok(!errs.length, 'no JS errors ' + (errs[0] || '')); await b.close(); srv.close(); process.exit(fail ? 1 : 0);
});
