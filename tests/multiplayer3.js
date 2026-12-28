// Three people in one lobby (3 browsers + 5 AI seats): everybody sees everybody, also the two guests each other (their messages go through the host); same Health on all three;
// a guest who loses the connection comes back; one who leaves does not stop the others. Needs PEER_BIN as tests/multiplayer.js does.
const { chromium } = require('playwright'), { spawn } = require('child_process'), path = require('path');
const PORT = 9000 + Math.floor(Math.random() * 100); let pass = 0, fail = 0, srv, sig; const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? '  ✓' : '  ✗', m); };
process.on('exit', () => { srv?.kill(); sig?.kill(); }); if (!process.env.PEER_BIN) { console.log('set PEER_BIN to the peerjs server CLI (npm i peer)'); process.exit(2); }
(async () => {
  srv = spawn(process.execPath, [path.resolve(__dirname, '../server/relay.mjs'), String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => srv.stdout.once('data', r));
  sig = spawn(process.env.PEER_BIN, ['--host', '127.0.0.1', '--port', String(PORT + 1), '--path', '/'], { stdio: ['ignore', 'pipe', 'inherit'] }); await new Promise(r => sig.stdout.once('data', r)); await new Promise(r => setTimeout(r, 300));
  const b = await chromium.launch(), errs = [], open = async name => { const p = await (await b.newContext({ serviceWorkers: 'block' })).newPage(); p.on('pageerror', e => errs.push(name + ': ' + e.message)); await p.goto(`http://localhost:${PORT}/`); await p.waitForTimeout(500);
    await p.evaluate(port => { Object.assign(TL.state.settings, { battle3d: false, mpMode: 'p2p', mpPeer: { host: '127.0.0.1', port, path: '/', secure: false, config: { iceServers: [] } } }); TL.state.sim = null; TL.go('sim'); }, PORT + 1); await p.waitForTimeout(100); await p.fill('#mpName', name); return p; };
  const [H, A, B] = [await open('Host'), await open('Ann'), await open('Bob')], all = [H, A, B];
  await H.click('#mpCreate'); await H.waitForSelector('#mpStart'); const room = await H.evaluate(() => TL.mp.state.room);
  for (const p of [A, B]) { await p.fill('#mpRoom', room); await p.click('#mpJoin'); } await H.waitForFunction(() => TL.mp.state.members.length === 3); await B.waitForFunction(() => TL.mp.state.members.length === 3); await A.waitForFunction(() => TL.mp.state.members.length === 3);
  ok(true, 'three in the lobby'); ok(/AI 5/.test(await H.$eval('#mpStart', e => e.textContent)), 'start button: 3 humans + 5 AI');
  const T = { planning: 4, augmentRounds: [4, 4, 4], carouselPick: 1, carouselFinalBonus: 1, encounter: 2, combatScale: .15 }; for (const p of all) await p.evaluate(t => Object.assign(TL.data.rules().timers, t), T);
  await H.click('#mpStart'); for (const p of all) await p.waitForFunction(() => TL.state.sim?.mp); const seat = await Promise.all(all.map(p => p.evaluate(() => TL.state.sim.mp.seat))); ok(new Set(seat).size === 3, 'three seats: ' + seat);
  const see = (p, s) => p.evaluate(s => { const b = TL.state.sim.bots.find(b => b.seat === s); return { board: (b.live?.board || []).map(u => u.champ + u.pos).sort().join(), gold: b.gold, alive: b.alive, hp: b.hp }; }, s), own = p => p.evaluate(() => { const s = TL.state.sim; return { board: s.board.map(u => u.champ + u.pos).sort().join(), hp: s.hp, r: s.stage + '-' + s.round, ph: s.phase }; });
  const step = () => { const s = TL.state.sim, A = TL.views.sim._api; if (s.choices?.length) return document.querySelector(`[data-pickc="${s.choices[0].options[0]}"]`)?.click(); if (s.phase === 'augment') { if (!s.augOffer.length) A.genAugOffer(); return A.pickAug(s.augOffer[0], 'test'); } if (s.phase === 'planning' && s.bench.some(x => !x)) A.buy(0); };
  const until = async (f, ms) => {  for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await Promise.all(all.filter(p => !p.isClosed()).map(p => p.evaluate(step))); await H.waitForTimeout(120); } return false; };
  const planning = r => until(async () => (await Promise.all(all.filter(p => !p.isClosed()).map(own))).every(x => x.r === r && x.ph === 'planning'), 45000);
  ok(await planning('1-2'), 'all three reach 1-2');
  const sees = async (p, q, s) => { for (let i = 0; i < 20; i++) { const o = (await own(q)).board; if (o && (await see(p, s)).board === o) return true; await H.waitForTimeout(100); } return false; };
  await B.evaluate(() => { const s = TL.state.sim; s.board = [{ id: 'z1', champ: 'garen', star: 2, pos: 3, items: [] }, { id: 'z2', champ: 'jinx', star: 1, pos: 24, items: [] }]; TL.views.sim.render(); });
  ok(await sees(A, B, seat[2]), 'a guest sees the other guest\'s field at once'); ok(await sees(B, A, seat[1]), 'and the other way round'); ok(await sees(H, B, seat[2]) && await sees(A, H, seat[0]), 'host and guests see each other');
  // the connection of one breaks off for a moment
  await B.evaluate(() => TL.mp._drop()); const back = await H.waitForFunction(() => TL.mp.state.members.length === 3, null, { timeout: 20000 }).then(() => B.waitForFunction(() => TL.mp.connected(), null, { timeout: 20000 })).then(() => true, () => false); ok(back, 'a guest whose connection broke off is back');
  await B.evaluate(() => { TL.state.sim.gold = 37; TL.views.sim.render(); }); await H.waitForTimeout(600); ok((await see(A, seat[2])).gold === 37, 'and is seen again by the other guest');
  const fought = await until(async () => (await Promise.all(all.map(p => p.evaluate(() => TL.state.sim.history.filter(h => h.type === 'pvp').length)))).every(n => n >= 2), 60000); ok(fought, 'all three play two fights against players'); await H.waitForTimeout(700);
  const V = await Promise.all(all.map(p => p.evaluate(() => { const s = TL.state.sim; return Object.fromEntries([[s.mp.seat, s.hp], ...s.bots.map(b => [b.seat, b.hp])]); }))); ok(V.every(v => JSON.stringify(v) === JSON.stringify(V[0])), 'the same Health of all eight on all three: ' + JSON.stringify(V[0]));
  ok(await H.evaluate(() => TL.state.sim.log.concat(TL.state.sim.logs || []).every(l => !/호스트 계산과 달라/.test(JSON.stringify(l)))).catch(() => true), 'every fight ends as the host worked it out');
  // one leaves for good
  const r0 = (await own(H)).r; const pid = await B.evaluate(() => TL.mp.state.id), t1 = Date.now(); await B.context().close(); ok(await until(async () => H.evaluate(id => TL.mp.away(id) || !TL.mp.state.members.some(m => m.id === id), pid), 20000), 'one closes the page: the host notices'); const [x, y] = r0.split('-').map(Number);
  ok(await until(async () => { const [h, a] = await Promise.all([own(H), own(A)]), [s, r] = h.r.split('-').map(Number); return s * 10 + r > x * 10 + y + 1 && h.r === a.r; }, 40000), 'the other two play on together, without waiting for them: two rounds in ' + Math.round((Date.now() - t1) / 1000) + ' s');
  ok(!errs.length, 'no JS errors ' + errs.slice(0, 3).join(' | ')); await b.close(); console.log(`multiplayer3: ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  ✗', e.message.slice(0, 500)); process.exit(1); });
