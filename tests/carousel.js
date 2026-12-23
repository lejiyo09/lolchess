// Carousel: line-ups follow the Set 19 tables; a pick with a full bench stands on the field, moves to a free bench place, or is sold when planning ends.
const { chromium } = require('playwright'); const path = require('path');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.waitForTimeout(500); await p.evaluate(() => TL.go('sim'));
  const L = await p.evaluate(() => {
    const A = TL.views.sim._api, C = TL.data.rules().carouselCosts, out = { bad: [], unlock: 0, dup: 0, lay: {}, items: {} }; TL.state.sim = null; A.newGame({ encounter: 'random' }); const s = TL.state.sim;
    for (let n = 0; n < 1800; n++) {
      s.stage = 2 + n % 6; s.round = 4; A.genCarousel(); const { size, champLay, itemLay } = s.carouselLayout, cs = s.carousel.map(o => TL.data.champ(o.champ)), k = `${s.stage} ${champLay}`; out.lay[k] = (out.lay[k] || 0) + 1; out.items[itemLay] = (out.items[itemLay] || 0) + 1;
      if (cs.map(c => c.cost).sort().join() !== C[champLay].slice(0, size).sort().join() || s.carousel.length !== size || s.carousel.some(o => !TL.data.item(o.item))) out.bad.push(k + ' ' + itemLay + ' ' + size);
      if (cs.some(c => c.unlock)) out.unlock++; if (champLay.includes('Normal') && new Set(cs).size < size) out.dup++;
      const spats = s.carousel.filter(o => ['spatula', 'frying-pan'].includes(o.item)).length; if (itemLay === 'One Of All' && spats !== (size === 13 ? 2 : 1) || itemLay === 'Spats And Random' && spats !== { 9: 3, 11: 4, 13: 5 }[size]) out.bad.push(itemLay + ' spats ' + spats + '/' + size);
    } return out;
  });
  ok(!L.bad.length, '1800 line-ups match the cost table ' + L.bad.slice(0, 3)); ok(!L.unlock && !L.dup, 'no unlockable champion, no champion twice');
  const share = L.lay['3 Stage 3 Normal'] / 300; ok(share > .83 && share < .96, 'stage 3 normal ≈ 90 % (' + (share * 100).toFixed(0) + ' %)'); console.log('   ', JSON.stringify(L.lay), JSON.stringify(L.items));
  const setup = lv => p.evaluate(lv => { const A = TL.views.sim._api; A.newGame({ encounter: 'random' }); const s = TL.state.sim, C = TL.data.champs().filter(c => c.cost === 1 && !c.unlock && !c.formOf), D = TL.data.champs().filter(c => c.cost === 2 && !c.unlock && !c.formOf); s.timerOn = false;
    Object.assign(s, { stage: 2, round: 4, level: 3, gold: 20, choices: [], phase: 'carousel', items: [], board: C.slice(0, lv).map((c, i) => ({ id: 'b' + i, champ: c.id, star: 1, items: [], pos: i + 1 })), bench: Array.from({ length: 9 }, (_, i) => ({ id: 'n' + i, champ: D[i].id, star: 1, items: [] })) });
    A.genCarousel(); s.carousel[0].champ = TL.data.champs().find(c => c.cost === 3 && !c.unlock).id; A.pickCarousel(0); TL.views.sim.render(); const u = s.board.find(x => x.over || x.pos === 21); return { ph: s.phase, n: s.board.length, pos: u?.pos, over: u?.over, item: s.items.length, count: document.querySelector('.ig-count')?.textContent, red: document.querySelector('.ig-count')?.classList.contains('over') }; }, lv);
  let r = await setup(3); ok(r.ph === 'planning' && r.n === 4 && r.pos === 21 && r.over && r.item === 1 && r.red && /4\/3/.test(r.count), 'bench and field full → bottom row, far left, count in red ' + JSON.stringify(r));
  if (process.argv[2]) { await p.waitForTimeout(1500); await p.screenshot({ path: process.argv[2] }); }
  r = await p.evaluate(() => { TL.views.sim._api.sell('n4'); const s = TL.state.sim; return { n: s.board.length, b: TL.data.champ(s.bench[4]?.champ)?.cost, over: s.board.some(u => u.over) }; }); ok(r.n === 3 && r.b === 3 && !r.over, 'a free bench place → it goes there ' + JSON.stringify(r));
  await setup(3); r = await p.evaluate(() => { const s = TL.state.sim, g = s.gold; TL.views.sim._api.fight(); return { ph: s.phase, n: s.board.length, dg: s.gold - g, bench: s.bench.filter(Boolean).length }; }); ok(r.ph === 'combat' && r.n === 3 && r.dg === 3 && r.bench === 9, 'planning ends → sold for its price ' + JSON.stringify(r));
  r = await setup(2); ok(r.n === 3 && !r.red && !r.over, 'field has room → it simply stays there ' + JSON.stringify(r));
  r = await p.evaluate(async () => { const A = TL.views.sim._api; A.newGame({ combatMode: 'battle', scenario: { stage: 2, round: 3, hp: 90, gold: 10, level: 5, xp: 0, streak: 0 } }); TL.views.sim.render(); document.querySelector('.hb.hp[data-scout]').click(); const away = !!document.querySelector('#sGoField'); A.nextRound(); await new Promise(r => setTimeout(r, 400)); return { away, n: document.querySelectorAll('.cc-u').length }; });
  ok(r.away && r.n > 0, 'the carousel opens even while another field is being watched ' + JSON.stringify(r));
  // Two players may share a name (ranked bots did): still one unit each, also while they walk and take by themselves
  r = await p.evaluate(async () => {
    const A = TL.views.sim._api, most = () => { const n = {}; TL.state.sim.carousel.forEach(o => { if (o.takenBy) n[o.takenBy] = (n[o.takenBy] || 0) + 1; }); return [Object.keys(n).length, Math.max(0, ...Object.values(n))]; };
    A.newGame({ combatMode: 'battle', scenario: { stage: 2, round: 3, hp: 90, gold: 10, level: 5, xp: 0, streak: 0 } }); const s = TL.state.sim; s.timerOn = false; s.bots.forEach(b => { b.name = '같은 이름'; b.alive = true; });
    A.nextRound(); if (s.phase !== 'carousel') return { ph: s.phase }; TL.go('sim'); await new Promise(r => setTimeout(r, 300)); s.car.at -= 25000; let seen = [0, 0], units = s.bots.map(b => b.units.length);
    for (let i = 0; i < 60 && seen[0] < 7; i++) { await new Promise(r => setTimeout(r, 150)); s.car && (s.car.at -= 300); const m = most(); seen = [m[0], Math.max(seen[1], m[1])]; }
    A.pickCarousel(s.carousel.findIndex(o => !o.takenBy)); const m = most(); return { live: seen, all: m[0], most: m[1], places: s.carousel.length };
  });
  ok(r.live?.[0] === 7 && r.live[1] === 1 && r.all === 8 && r.most === 1, 'one unit for every player, even with the same names ' + JSON.stringify(r));
  ok(!errs.length, 'no page errors ' + errs.join()); await b.close(); console.log(`carousel: ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('✗', e.message); process.exit(1); });
