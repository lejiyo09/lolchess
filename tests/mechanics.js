// Trait / ability mechanics (Captivate, K/DA songs, Ionic Spark, Beach Pop, Pentakill, Nunu's disco ball …) and automatic champion unlocks.
// Usage: node tests/mechanics.js
require('./still');
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(600);
  const r = await p.evaluate(() => {
    const POS = [3, 2, 4, 1, 5, 10, 9, 11, 8, 12];
    const mk = (ids, star = 2) => ids.map((id, k) => ({ champ: id, star, items: [], pos: POS[k] }));
    const of = t => TL.data.champs().filter(c => c.traits.includes(t) && c.cost <= 5).map(c => c.id).slice(0, 7);
    const B = { classical: ['katarina', 'nasus', 'renata-glasc', 'samira', 'jhin', 'thresh', 'vladimir'], kda: of('K/DA'), hyper: ['kobuko', 'ziggs', 'lulu', 'tristana', 'teemo'], beach: of('Beach Pop'), ionic: of('Ionic Spark'), penta: of('Pentakill'), heart: of('Heartsteel'), misc: ['nunu-and-willump', 'rell', 'garen', 'gwen', 'janna', 'twisted-fate', 'zeri'] };
    const o = { stats: {} }; let runs = 0;
    for (const [k, a] of Object.entries(B)) for (const [k2, e] of Object.entries(B)) { if (k === k2) continue; const res = TL.battle.run(mk(a), mk(e), { record: false, pLevel: 8, eLevel: 8 }); runs++; const st = o.stats[k] = o.stats[k] || {}; Object.entries(res.stats.P).forEach(([x, v]) => { if (typeof v === 'number') st[x] = (st[x] || 0) + v; else st[x] = (st[x] || 0) + v.length; }); }
    o.runs = runs;
    const nunu = TL.battle.run(mk(['nunu-and-willump']), mk(['katarina', 'kobuko', 'ziggs']), { record: false }); o.nunuDealt = nunu.units.find(u => u.champ === 'nunu-and-willump').dealt;
    const hs = TL.battle.teamTraitFx(mk(B.heart), 8).find(t => t.id === 'heartsteel'); o.heartTeam = hs && hs.team;
    const k1 = TL.battle.run(mk(['kobuko']), mk(['ziggs']), { record: false, pHype: 400 }); o.kobukoHp = k1.units.find(u => u.champ === 'kobuko').maxHp; o.kobukoHp0 = TL.battle.run(mk(['kobuko']), mk(['ziggs']), { record: false }).units.find(u => u.champ === 'kobuko').maxHp;
    const a1 = TL.battle.seeded(7, () => TL.battle.run(mk(B.classical), mk(B.kda), {})), a2 = TL.battle.seeded(7, () => TL.battle.run(mk(B.classical), mk(B.kda), {}));
    o.det = a1.winner === a2.winner && a1.time === a2.time && JSON.stringify(a1.stats) === JSON.stringify(a2.stats);
    o.flip = JSON.stringify(TL.battle.flip(a1).stats.P) === JSON.stringify(a1.stats.E);
    // unlocks in the simulator
    TL.state.sim = null; TL.views.sim._api.newGame({ combatMode: 'battle', scenario: { stage: 3, round: 3, hp: 90, gold: 40, level: 7, xp: 0, streak: 0 }, encounter: 'random' }); TL.go('sim');
    const s = TL.state.sim;
    s.board = [{ id: 'a', champ: 'ziggs', star: 2, items: ['b-f-sword'], pos: 3 }]; TL.views.sim.render(); const early = !!s.unlocked.kobuko; TL.views.sim._api.checkUnlocks(true); /* the board counts when a fight is over */ o.kobuko = !early && !!s.unlocked.kobuko && s.guaranteed.includes('kobuko');
    s.board.push({ id: 'b', champ: 'annie', star: 2, items: ['chain-vest'], pos: 4 }); TL.views.sim.render(); TL.views.sim._api.checkUnlocks(true); o.tibbers = !!s.unlocked.tibbers; o.alistarNo = !s.unlocked.alistar; // Annie is a Tank, not Caster/Marksman
    o.fromStart = ['nasus', 'renata-glasc', 'galio', 'syndra'].every(id => !TL.data.champ(id).unlock) && TL.data.champs().filter(c => c.unlock).length === 32;
    s.board = [{ id: 'h1', champ: 'ziggs', star: 2, items: [], pos: 3 }, { id: 'h2', champ: 'lulu', star: 2, items: [], pos: 10 }, { id: 'h3', champ: 'tristana', star: 2, items: [], pos: 11 }, { id: 'h4', champ: 'kobuko', star: 2, items: [], pos: 2 }];
    for (let k = 0; k < 8; k++) { s.phase = 'planning'; s.stage = 3; s.round = 3; s.hp = 90; TL.views.sim._api.fight(); TL.views.sim._api.finishBattle(); }
    o.trk = s.trk; o.lulu = !!s.unlocked.lulu; o.panel = TL.data.champs().filter(c => c.unlock && !c.formOf && TL.views.sim._api.targetUnlockProgress(c)?.text).length;
    return o;
  });
  const checks = [
    ['trait matchups run without errors', r.runs === 56],
    ['Classical captivates enemies (Captivate seconds counted)', r.stats.classical.captSec > 0],
    ['Ionic Spark fans cheer every 4 s', r.stats.ionic.cheers > 0],
    ['Hyperpop casts counted while the trait is active', r.stats.hyper.hyperCasts > 0],
    ['Beach Pop instruments empower adjacent allies', r.stats.beach.beachCosts > 0],
    ["Nunu's disco ball deals damage", r.nunuDealt > 0],
    ['Heartsteel members grant team bonuses', r.heartTeam && Object.keys(r.heartTeam).length > 0],
    ['Kobuko gains Health from Hype (75%)', Math.abs(r.kobukoHp - r.kobukoHp0 - 300) <= 1],
    ['seeded battles stay deterministic with trait mechanics', r.det],
    ['flip() swaps side stats', r.flip],
    ['auto-unlock: 2★ Ziggs with an item → Kobuko (+ guaranteed shop)', r.kobuko],
    ['auto-unlock: 2★ Annie with an item → Tibbers', r.tibbers],
    ['no false unlock (Alistar needs a Caster/Marksman)', r.alistarNo],
    ['32 unlockable champions; Nasus, Renata, Galio and Syndra are in the shop from the start', r.fromStart],
    ['combat unlock: Hyperpop casts → Lulu', r.lulu && r.trk.hyperCasts >= 10],
    ['Hype accumulates after player combat', r.trk.hype > 0],
    ['unlock progress known for every unlockable champion', r.panel >= 30],
    ['no JS errors', errs.length === 0],
  ];
  checks.forEach(([n, ok]) => console.log(`  ${ok ? '✓' : '✗'} ${n}`)); if (errs.length) console.log(errs);
  const pass = checks.filter(c => c[1]).length; console.log(`mechanics: ${pass}/${checks.length}`); await b.close(); process.exit(pass === checks.length ? 0 : 1);
})();
