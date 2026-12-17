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
  await p.click('#ngTimer'); await p.click('#ngStart'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => TL.state.sim.timerOn && TL.state.settings.simTimer), 'single-player timer option on');
  const expire = () => p.evaluate(() => { const s = TL.state.sim; if (s.timer) s.timer.at = Date.now() - 1; });
  const st = () => p.evaluate(() => { const s = TL.state.sim; return { ph: s.phase, r: `${s.stage}-${s.round}`, augs: s.augments.length, timer: s.timer && s.timer.sec, txt: document.getElementById('rTimer')?.textContent }; });
  await p.evaluate(() => { document.querySelector('#sEncGo').click(); }); await p.waitForTimeout(400);
  let s = await st(); ok(s.ph === 'planning' && s.timer === 30 && /초/.test(s.txt || ''), `planning timer 30 s shown (${s.r}, "${s.txt}")`);
  await expire(); await p.waitForTimeout(500); s = await st();
  ok(s.ph === 'combat', 'time up in planning → combat starts');
  await expire(); await p.waitForTimeout(500); s = await st();
  ok(s.r !== '1-2' && s.ph !== 'combat', 'time up in combat → next round (' + s.r + ')');
  // jump to 2-1 augment round via scenario
  await p.evaluate(() => { TL.state.sim = null; TL.views.sim._api.newGame({ combatMode: 'battle', scenario: { stage: 2, round: 1, hp: 80, gold: 10, level: 4, xp: 0, streak: 0 }, encounter: 'random' }); TL.state.sim.timerOn = true; TL.views.sim.render(); });
  await p.waitForTimeout(400); s = await st();
  ok(s.ph === 'augment' && s.timer === 43, 'first augment round: 43 s for the round (' + s.ph + ' ' + s.timer + ')');
  await expire(); await p.waitForTimeout(600); s = await st();
  ok(s.augs === 1 && (s.ph === 'combat' || s.ph === 'planning'), 'time up in augment round → random augment taken + combat');
  // carousel
  let g = 0; while ((await st()).ph !== 'carousel' && g++ < 30) { await expire(); await p.waitForTimeout(350); }
  await p.waitForTimeout(400); s = await st(); ok(s.ph === 'carousel' && s.timer >= 6 && s.timer <= 27, 'carousel timer = 6 s × my pick pair (+3 final) → ' + s.timer + ' s');
  await expire(); await p.waitForTimeout(500); s = await st();
  ok(s.ph !== 'carousel', 'time up in carousel → auto pick (' + s.r + ')');
  const ot = await p.evaluate(() => { const ch = TL.data.champs().filter(c => c.cost <= 5 && /Tank/.test(c.role || '')); let draws = 0, long = 0;
    for (let k = 0; k < 40; k++) { const mk = row => Array.from({ length: 7 }, (_, i) => ({ champ: TL.pick(ch).id, star: 3, items: ['warmogs-armor', 'bramble-vest'].filter(x => TL.data.item(x)), pos: row * 7 + i })); const r = TL.battle.run(mk(3), mk(0), {}); if (r.winner === 'draw') draws++; if (r.time > 30) long++; }
    return { draws, long }; });
  ok(ot.draws === 0, `no draws even with all-tank 3★ boards (40 fights, ${ot.long} went to overtime)`);
  ok(!errs.length, 'no JS errors' + (errs.length ? ': ' + errs[0] : ''));
  await b.close(); console.log(`timer: ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
})();
