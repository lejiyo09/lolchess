// Round timer + overtime: time-up actions (augment, planning → combat, combat → next round, carousel) and no draws.
const { chromium } = require('playwright');
const path = require('path');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.waitForTimeout(600);
  await p.evaluate(() => { TL.state.sim = null; TL.go('sim'); }); await p.waitForTimeout(150);
  const T = await p.evaluate(() => TL.data.rules().timers);
  ok(T && T.planning === 30 && T.augmentRounds.join() === '43,58,58' && T.carouselPick === 6, 'timer values from data (30 s / 43-58-58 s / 6 s)');
  await p.click('#ngStart'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => !document.querySelector('#ngTimer,#sFight,#sEncGo,#sBattleDone')), 'a game against the AI runs by the clock too: no button starts or ends a round');
  const expire = () => p.evaluate(() => { const s = TL.state.sim; if (s.timer) s.timer.at = Date.now() - 1; });
  const st = () => p.evaluate(() => { const s = TL.state.sim; return { ph: s.phase, r: `${s.stage}-${s.round}`, augs: s.augments.length, timer: s.timer && s.timer.sec, txt: document.getElementById('rTimer')?.textContent }; });
  let s = await st(); ok(s.ph === 'encounter' && s.timer === 14, 'the clock runs from the encounter scene: 14 s ' + JSON.stringify(s));
  await p.evaluate(() => { const s = TL.state.sim; s.timer.at = Date.now() - 1; }); await p.waitForTimeout(700); s = await st(); ok(s.ph === 'planning' && s.timer === 30 && /\d/.test(s.txt || ''), `planning timer 30 s shown (${s.r}, "${s.txt}")`);
  await expire(); await p.waitForTimeout(500); s = await st();
  ok(s.ph === 'combat', 'time up in planning → combat starts');
  await expire(); for (let i = 0; i < 16 && (await st()).ph === 'combat'; i++) { await p.waitForTimeout(500); await expire(); } s = await st(); // the travel has its own clock, and monsters' loot is picked up for 5 s first
  ok(s.r !== '1-2' && s.ph !== 'combat', 'time up in combat → next round (' + s.r + ')');
  // jump to 2-1 augment round via scenario
  await p.evaluate(() => { TL.state.sim = null; TL.views.sim._api.newGame({ combatMode: 'battle', scenario: { stage: 2, round: 1, hp: 80, gold: 10, level: 4, xp: 0, streak: 0 }, encounter: 'random' }); TL.still = false; TL.views.sim.render(); });
  await p.waitForTimeout(400); s = await st();
  ok(s.ph === 'augment' && s.timer === 43, 'first augment round: 43 s for the round (' + s.ph + ' ' + s.timer + ')');
  await expire(); await p.waitForTimeout(600); s = await st();
  ok(s.augs === 1 && (s.ph === 'combat' || s.ph === 'planning'), 'time up in augment round → random augment taken + combat');
  // carousel
  await p.evaluate(() => { TL.state.sim = null; TL.views.sim._api.newGame({ combatMode: 'battle', scenario: { stage: 2, round: 3, hp: 80, gold: 10, level: 4, xp: 0, streak: 0 }, encounter: 'random' }); TL.still = false; TL.views.sim.render(); });
  let g = 0; while ((await st()).ph !== 'carousel' && g++ < 40) { await expire(); await p.waitForTimeout(500); }
  await p.waitForTimeout(400); s = await st(); ok(s.ph === 'carousel' && s.timer >= 1 && s.timer <= 6, 'carousel timer counts down to the next player → ' + s.timer + ' s');
  const car = sec => p.evaluate(v => { TL.state.sim.car.at = Date.now() - v * 1000; }, sec), taken = () => p.evaluate(() => { const s = TL.state.sim; return { n: s.carousel.filter(o => o.takenBy).length, first: s.carouselOrder[0], hp: s.carouselOrder.map(w => w === 'me' ? s.hp : s.bots[w].hp) }; });
  const T0 = await taken(); ok(T0.n === 0 && T0.hp.every((h, i) => !i || h >= T0.hp[i - 1]), 'nobody chosen yet; order by HP, lowest first (' + T0.hp + ')');
  await p.evaluate(() => { const s = TL.state.sim; s.carouselOrder = [...s.carouselOrder.filter(w => w !== 'me'), 'me']; }); await car(8.9); await p.waitForTimeout(400); const g1 = await p.evaluate(() => Object.keys(TL.state.sim.car.go).length); ok(g1 >= 1 && g1 <= 2, 'released one at a time (' + g1 + ')');
  await car(100); await p.waitForTimeout(3500); s = await st();
  ok(s.ph !== 'carousel', 'time up in carousel → auto pick (' + s.r + ')');
  // shopping during combat (real game: shop / reroll / XP / bench usable, board locked, playback keeps running)
  const cb = await p.evaluate(() => { const A = TL.views.sim._api; TL.state.sim = null; A.newGame({ combatMode: 'battle', scenario: { stage: 3, round: 3, hp: 80, gold: 60, level: 6, xp: 0, streak: 0 }, encounter: 'random' }); const s = TL.state.sim; s.phase = 'planning'; TL.views.sim.render(); A.fight(); TL.views.sim.render();
    const o = { ph: s.phase, dock: !!document.querySelector('.hud-dock #sRoll'), node: document.querySelector('.combat-panel') }; const g0 = s.gold; A.reroll(); o.rolled = s.gold === g0 - 2;
    const slot = s.shop.findIndex(id => id && !String(id).startsWith('inst:') && TL.data.champ(id).cost <= s.gold); const b0 = s.bench.filter(Boolean).length; if (slot >= 0) A.buy(slot); o.bought = slot < 0 || s.bench.filter(Boolean).length >= b0;
    const bu = s.board[0]; const p0 = bu && bu.pos; if (bu) A.moveUnit(bu.id, { zone: 'bench', slot: s.bench.findIndex(x => !x) }); o.locked = !bu || (s.board.includes(bu) && bu.pos === p0);
    o.kept = document.querySelector('.combat-panel') === o.node; delete o.node; return o; });
  ok(cb.ph === 'combat' && cb.dock && cb.rolled && cb.bought && cb.locked && cb.kept, 'combat: shop/reroll/buy usable, board locked, playback kept ' + JSON.stringify(cb));
  const ot = await p.evaluate(() => { const ch = TL.data.champs().filter(c => c.cost <= 5 && /Tank/.test(c.role || '')); let draws = 0, long = 0;
    for (let k = 0; k < 40; k++) { const mk = row => Array.from({ length: 7 }, (_, i) => ({ champ: TL.pick(ch).id, star: 3, items: ['warmogs-armor', 'bramble-vest'].filter(x => TL.data.item(x)), pos: row * 7 + i })); const r = TL.battle.run(mk(3), mk(0), {}); if (r.winner === 'draw') draws++; if (r.time > 30) long++; }
    return { draws, long }; });
  ok(ot.draws === 0, `no draws even with all-tank 3★ boards (40 fights, ${ot.long} went to overtime)`);
  ok(!errs.length, 'no JS errors' + (errs.length ? ': ' + errs[0] : ''));
  await b.close(); console.log(`timer: ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
})();
