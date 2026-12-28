// Watching the other players fight, played alone: the bots' fights are replayed with their own seed, with the picture this time
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..'), MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log(c ? '  ✓' : '  ✗', m); };
const srv = http.createServer((q, r) => fs.readFile(path.join(R, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': MIME[path.extname(q.url.split('?')[0]) || '.html'] || 'application/octet-stream' }); r.end(b); }));
(async () => {
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForTimeout(700);
  await p.evaluate(() => { TL.state.settings.battle3d = false; const A = TL.views.sim._api; TL.go('sim'); A.newGame({ combatMode: 'battle', scenario: { stage: 4, round: 3, hp: 80, gold: 50, level: 8, xp: 0, streak: 0 } }); const s = TL.state.sim; if (s.phase === 'augment') A.pickAug(s.augOffer[0], 't'); s.round--; A.nextRound(); if (s.phase === 'augment') A.pickAug(s.augOffer[0], 't'); });
  await p.waitForTimeout(4500); // the fights of the others are worked out in the meantime
  await p.evaluate(() => { const s = TL.state.sim, A = TL.views.sim._api; s.board = ['garen', 'jinx', 'ahri', 'sett'].map((champ, i) => ({ id: 'q' + i, champ, star: 2, items: [], pos: [3, 24, 27, 2][i] })); A.fight(); });
  const L = await p.evaluate(() => TL.state.sim.bots.map((x, i) => i).filter(i => TL.views.sim._api.boutOf(i)));
  ok(L.length === 6, 'the fights of all six others can be watched: ' + L.length);
  for (const i of L.slice(0, 3)) {
    await p.evaluate(i => document.querySelector(`[data-scout="${i}"]`).click(), i); const there = await p.waitForFunction(() => document.querySelectorAll('#wArena .ar-u').length > 1, null, { timeout: 8000 }).then(() => true, () => false);
    ok(there && await p.evaluate(i => { const s = TL.state.sim, w = TL.views.sim._api.watched(), far = w.res.units.filter(u => u.side === 'E' && !u.summon && !u.clone).map(u => u.champ), own = s.bots[i].board.map(u => TL.data.baseId(u.champ)); return own.every(c => far.some(x => TL.data.baseId(x) === c)); }, i), `the player who is looked at stands on the far side (${i})`);
    ok(await p.evaluate(() => { const w = TL.views.sim._api.watched(), a = w.w.args(); a[2].record = false; const r = TL.battle.seeded(w.w.seed, () => TL.battle.run(...a)), t = { P: 'E', E: 'P' }; return (w.w.flip ? t[r.winner] || r.winner : r.winner) === w.res.winner && r.time === w.res.time; }), 'and it ends as it counts');
  }
  await p.evaluate(() => document.querySelector('#sGoField').click()); ok(await p.evaluate(() => !document.querySelector('#wArena') && !!document.querySelector('#sArena .ar-u')), 'back to the own fight');
  // Settings, Gameplay: without the fights of the others only their field is shown
  const flip = () => p.evaluate(async () => { document.querySelector('#sGear').click(); document.querySelector('[data-st-tab=play]').click(); document.querySelector('#sWatch').click(); const on = document.querySelector('#sWatch').getAttribute('aria-checked'); TL.closeModal(); return on; });
  ok(await flip() === 'false', 'the switch turns it off'); await p.evaluate(i => document.querySelector(`[data-scout="${i}"]`).click(), L[0]); await p.waitForTimeout(700); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  ok(await p.evaluate(i => !document.querySelector('#wArena') && document.querySelectorAll('#sArena .ar-u').length > 0 && document.querySelectorAll('#sBoard [data-uid]').length === TL.state.sim.bots[i].board.length, L[0]), 'then the field of the player shows, with nobody fighting on it');
  ok(await flip() === 'true' && await p.waitForFunction(() => document.querySelectorAll('#wArena .ar-u').length > 1, null, { timeout: 8000 }).then(() => true, () => false), 'and on again: the fight is there at once');
  await p.waitForTimeout(500); ok(!errs.length, 'no JS errors ' + errs.slice(0, 2).join(' | ')); await b.close(); srv.close(); console.log(`watch: ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
})();
