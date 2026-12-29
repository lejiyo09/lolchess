// Real mouse: a shop card lifted out of the shop is bought, items and consumables are dragged onto champions at any time, and how fast the tactician walks.
require('./still');
const { chromium } = require('playwright'); const path = require('path');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1600, height: 900 } }), errs = [], shots = process.argv[2]; p.on('pageerror', e => errs.push(e.message)); const S = (f, a) => p.evaluate(f, a);
  await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.waitForTimeout(500);
  const setup = o => S(o => {
    TL.go('sim'); TL.state.sim = null; TL.views.sim._api.newGame({ combatMode: 'battle', scenario: { stage: 2, round: 2, hp: 90, gold: 50, level: 5, xp: 0, streak: 0 } }); const s = TL.state.sim, C = TL.data.champs().filter(c => c.cost === 1 && !c.unlock && !c.formOf);
    Object.assign(s, { choices: [], orbs: [], cons: { remover: 2 }, items: ['b-f-sword', 'chain-vest'], phase: 'planning', board: [{ id: 'A', champ: C[0].id, star: 2, items: ['needlessly-large-rod'], pos: 10 }, { id: 'B', champ: C[1].id, star: 1, items: [], pos: 12 }], bench: Array(9).fill(null), shop: C.slice(3, 8).map(c => c.id) });
    s.bench[4] = { id: 'N', champ: C[2].id, star: 1, items: [] }; Object.assign(s, o || {}); TL.views.sim.render();
  }, o);
  const mid = (sel, fy = .5) => S(([sel, fy]) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r && [r.x + r.width / 2, r.y + r.height * fy]; }, [sel, fy]);
  const lift = async (from, to, look) => { await p.mouse.move(...from); await p.mouse.down(); await p.mouse.move(from[0] + 6, from[1] - 6); await p.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 3 }); await p.mouse.move(...to, { steps: 3 }); await p.mouse.move(to[0] + 1, to[1]); await p.mouse.move(...to); await p.waitForTimeout(60); const r = look && await look(); await p.mouse.up(); await p.waitForTimeout(30); return r; };
  const tip = () => S(() => { const t = document.querySelector('.it-tip:not(.hide)'); return t && { text: t.innerText, who: !!t.querySelector('.it-w') }; });

  const begun = async ms => { await p.waitForFunction(() => Date.now() > (TL.state.sim.pendingBattle?.go || 0)); await p.waitForTimeout(ms); }; // the tacticians have travelled, the fight runs
  await setup(); let r;
  const card = await mid('[data-buy="1"]'), id = await S(() => TL.state.sim.shop[1]);
  r = await lift(card, [900, 420], () => S(() => ({ g: document.querySelectorAll('.ig-card .sc').length, held: getComputedStyle(document.querySelector('[data-buy="1"]')).opacity }))); if (shots) await p.screenshot({ path: shots + '/a.png' });
  ok(r.g === 1 && +r.held < .1, 'a shop card comes along with the pointer, its place is empty ' + JSON.stringify(r));
  r = await S(id => { const s = TL.state.sim; return { own: s.bench.some(u => u?.champ === id), shop: s.shop[1], ghost: document.querySelectorAll('.ig-card').length, gold: s.gold }; }, id); ok(r.own && r.shop === null && !r.ghost && r.gold === 49, 'let go above the shop → bought ' + JSON.stringify(r));
  const c2 = await mid('[data-buy="2"]'); await lift(c2, [c2[0] + 90, c2[1] + 15]); r = await S(() => [TL.state.sim.shop[2] !== null, TL.state.sim.gold]); ok(r[0] && r[1] === 49, 'let go inside the shop → stays'); await p.mouse.click(...await mid('[data-buy="2"]')); ok(await S(() => TL.state.sim.shop[2] === null), 'a click still buys');
  await S(() => { TL.state.sim.gold = 0; TL.views.sim.render(); }); await lift(await mid('[data-buy="3"]'), [900, 420]); ok(await S(() => TL.state.sim.shop[3] !== null && !document.querySelector('.ig-card')), 'no gold → the card does not move');

  await setup(); r = await lift(await mid('#sItems [data-idx="0"]'), await mid('#sBoard [data-uid="A"]', .4), async () => { if (shots) await p.screenshot({ path: shots + '/b.png' }); return tip(); });
  const gun = await S(() => TL.data.name(TL.data.combine('needlessly-large-rod', 'b-f-sword'))); ok(r?.who && r.text.includes(gun), 'over a champion with a component: the window of ' + gun + ' and who wears it');
  if (shots) for (const n of [1, 2, 3]) { await p.screenshot({ path: `${shots}/c${n}.png` }); }
  r = await S(() => ({ it: TL.state.sim.board[0].items, inv: TL.state.sim.items, fx: !!document.querySelector('#sBoard [data-uid="A"] .eq-pop'), tip: !!document.querySelector('.it-tip:not(.hide) .it-w') })); ok(r.it.length === 1 && r.inv.length === 1 && r.fx && !r.tip, 'put on: combined at once, light on the champion, window gone ' + JSON.stringify(r));
  await lift(await mid('#sItems [data-idx="0"]'), await mid('#sBench [data-uid="N"]', .3)); ok(await S(() => TL.state.sim.bench[4].items.length === 1), 'on the bench too');

  await setup(); await S(() => { TL.state.sim.board[0].items = ['b-f-sword', 'chain-vest']; TL.state.sim.items = []; TL.views.sim.render(); });
  await p.mouse.click(...await mid('[data-cons="remover"]')); r = await lift(await mid('[data-cons="remover"]'), await mid('#sBoard [data-uid="A"]', .4), tip); ok(r?.who && /아이템 제거기/.test(r.text) && /모든 아이템 장착을 해제/.test(r.text), 'item remover: dragged over a champion shows its window');
  r = await S(() => ({ u: TL.state.sim.board[0].items.length, inv: TL.state.sim.items.length, left: TL.state.sim.cons.remover, fx: !!document.querySelector('#sBoard [data-uid="A"] .eq-pop') })); ok(!r.u && r.inv === 2 && r.left === 1 && r.fx, 'let go: every item back in the inventory, one remover used ' + JSON.stringify(r));

  // In a fight: every living champion of mine, from its bars to its feet, and the bench
  await setup({ level: 2 }); await S(() => TL.views.sim._api.fight()); await begun(700);
  const at = await S(() => { const v = document.querySelectorAll('#sArena .ar-u.me'); return [...v].map(n => { const r = n.getBoundingClientRect(); return [r.x + r.width / 2, r.y, r.height]; }); });
  ok(at.length === 2, 'two of mine are fighting'); r = await lift(await mid('#sItems [data-idx="1"]'), [at[1][0], at[1][1] + at[1][2] * .5], tip); r = await S(() => ({ ph: TL.state.sim.phase, worn: TL.state.sim.board.map(u => u.items.length), inv: TL.state.sim.items.length, toast: document.querySelector('.toast')?.innerText })); ok(r.ph === 'combat' && r.inv === 1 && !r.toast, 'during a fight ' + JSON.stringify(r));
  await lift(await mid('#sItems [data-idx="0"]'), await mid('#sBench [data-uid="N"]', .3)); ok(await S(() => !TL.state.sim.items.length && TL.state.sim.bench[4].items.length === 1), 'during a fight, bench');

  // Two components in the item bench: held one on the other they become an item; let go at once they only change places
  const inv = () => S(() => TL.state.sim.items.join()), res = await S(() => TL.data.combine('needlessly-large-rod', 'b-f-sword').id);
  await setup({ items: ['needlessly-large-rod', 'chain-vest', 'b-f-sword'] }); await lift(await mid('#sItems [data-idx="0"]'), await mid('#sItems [data-idx="2"]')); ok(await inv() === 'chain-vest,b-f-sword,needlessly-large-rod', 'dropped at once on another item: only the order changes: ' + await inv());
  r = await lift(await mid('#sItems [data-idx="2"]'), await mid('#sItems [data-idx="1"]'), async () => { const [x, y] = await mid('#sItems [data-idx="1"]'); for (let i = 0; i < 12; i++) { await p.waitForTimeout(180); await p.mouse.move(x + i % 2, y); } return S(() => document.querySelector('.it-tip:not(.hide)')?.innerText); });
  ok(await inv() === 'chain-vest,' + res && r?.includes(await S(id => TL.data.itn(id), res)), 'held on it: combined, the window of the result was open: ' + await inv());

  const still = async ms => { await setup({ items: ['needlessly-large-rod', 'chain-vest', 'b-f-sword'] }); const f = await mid('#sItems [data-idx="0"]'), t = await mid('#sItems [data-idx="2"]'); await p.mouse.move(...f); await p.mouse.down(); await p.mouse.move(f[0] + 6, f[1]); await p.mouse.move(...t, { steps: 4 }); await p.waitForTimeout(ms);
    const say = await S(() => [...document.querySelectorAll('.cb-t span')].filter(n => getComputedStyle(n).visibility === 'visible').map(n => n.textContent).join()); await p.mouse.up(); await p.waitForTimeout(40); return [say, await inv()].join('|'); };
  r = await still(700); ok(r === '조합 중...|chain-vest,b-f-sword,needlessly-large-rod', 'the bar is still running: not combined ' + r); r = await still(2600); ok(r === '놓을 시 조합 완료|chain-vest,' + res, 'the pointer at rest, the bar full: combined ' + r);

  // Right-click on a component: its recipes; those whose other half lies in the bench can be made
  const recipes = n => p.mouse.click(...n, { button: 'right' }); await setup({ items: ['needlessly-large-rod', 'chain-vest', 'b-f-sword'] }); await recipes(await mid('#sItems [data-idx="0"]')); r = await S(() => [document.querySelectorAll('.it-ctx li').length, document.querySelectorAll('.it-ctx li.can').length].join()); ok(r === '10,2', 'recipe list: 10, two of them possible ' + r);
  await p.click('.it-ctx [data-ctxpick="b-f-sword"]'); await p.click('.cb-make'); ok(await inv() === res + ',chain-vest' && !await S(() => document.querySelectorAll('.it-ctx,.cb-pick').length), 'recipe, Create Item: made, the windows are closed: ' + await inv());
  await setup({ items: ['b-f-sword'] }); await recipes(await mid('#sItems [data-idx="0"]')); await p.click('.it-ctx [data-ctxpick="b-f-sword"]'); ok(await S(() => !!document.querySelector('.cb-pick') && !document.querySelector('.cb-make')), 'only one sword: its recipe opens, without the button'); await p.keyboard.press('Escape');

  // Clicks neither combine, nor equip, nor move
  await setup(); await p.mouse.click(...await mid('#sItems [data-idx="0"]')); await p.mouse.click(...await mid('#sItems [data-idx="1"]')); await p.mouse.click(...await mid('#sBoard [data-uid="B"]', .4)); await p.mouse.click(...await mid('#sBoard [data-uid="B"]', .4), { button: 'right' }); r = await S(() => ({ inv: TL.state.sim.items.length, worn: TL.state.sim.board[1].items.length, card: document.querySelectorAll('#sSel>*').length })); ok(r.inv === 2 && !r.worn && r.card, 'clicks: nothing is combined or put on, the right button opens the panel ' + JSON.stringify(r));
  await p.mouse.click(...await mid('#sBoard [data-pos="24"]')); ok(await S(() => TL.state.sim.board[1].pos === 12 && !document.querySelector('#sSel>*')), 'a click on an empty hex closes it, nobody moves');
  await p.mouse.move(...await mid('#sBench [data-uid="N"]', .5)); await p.keyboard.press('w'); ok(await S(() => TL.state.sim.board.length === 3 && !TL.state.sim.bench[4]), 'W: from the bench to the field'); await p.mouse.move(...await mid('#sBoard [data-uid="N"]', .4)); await p.keyboard.press('e'); ok(await S(() => TL.state.sim.board.length === 2), 'E sells the champion under the pointer');
  await setup({ level: 2, items: ['guinsoos-rageblade'] }); await lift(await mid('#sItems [data-idx="0"]'), await mid('#sBoard [data-uid="B"]', .4)); ok(await S(() => document.querySelector('#sBoard [data-uid="B"] .ub-n')?.textContent === '0'), "Guinsoo's Rageblade shows 0 as soon as it is put on"); if (shots) await p.screenshot({ path: shots + '/g0.png' });
  await S(() => TL.views.sim._api.fight()); await begun(3600); r = await S(() => [...document.querySelectorAll('#sArena .me .ub-n')].map(n => +n.textContent)); if (shots) await p.screenshot({ path: shots + '/g1.png' }); ok(r[0] > 0 && r[0] % 7 === 0, 'and 7 more every second of the fight: ' + r);
  await setup({ level: 2, items: ['flickerblades'] }); await lift(await mid('#sItems [data-idx="0"]'), await mid('#sBoard [data-uid="B"]', .4)); ok(await S(() => document.querySelector('#sBoard [data-uid="B"] .ub-n')?.textContent === '0'), 'Flickerblades shows its stacks, 0 at first');
  await S(() => TL.views.sim._api.fight()); await begun(100); r = await S(async () => { const seen = []; for (let k = 0; k < 40; k++) { const n = document.querySelector('.ub-n')?.textContent; if (n != null) seen.push(+n); await new Promise(o => setTimeout(o, 150)); } return seen; }); ok(Math.max(...r) >= 2 && r.every((x, k) => !k || x >= r[k - 1]), 'and one more with every attack: ' + Math.max(...r));

  // Gold of an item: a coin jumps out of its holder at once; what lies there is not paid a second time
  await setup({ level: 2, items: ['gamblers-blade'] }); await lift(await mid('#sItems [data-idx="0"]'), await mid('#sBoard [data-uid="B"]', .4));
  await S(() => { const R = TL.battle.run; window.__back = () => { TL.battle.run = R; }; TL.battle.run = (a, b, o) => { const M = Math.random; Math.random = () => Math.min(.05, M()); try { return R(a, b, o); } finally { Math.random = M; } }; TL.ingame.TAC.me.at = [1240, 2700]; TL.views.sim._api.fight(); __back(); }); await begun(3500);
  r = await S(() => { const s = TL.state.sim, pb = s.pendingBattle; return { laid: pb.laid || 0, coins: s.orbs.filter(o => o.k === 'coin').length, seen: document.querySelectorAll('.orb-coin').length, n: TL.itemGold('gamblers-blade'), total: pb.trk.augGold, gold: s.gold }; }); ok(r.laid > 0 && r.seen > 0 && r.n === r.laid, "Gambler's Blade: coins lie on the field during the fight, the item counts them " + JSON.stringify(r));
  r = await S(() => { TL.ingame.TAC.me.at = [4000, 4000]; const s = TL.state.sim, pb = s.pendingBattle, laid = pb.laid, all = pb.trk.augGold, was = s.gold, lie = s.orbs.filter(o => o.k === 'coin').reduce((a, o) => a + o.g, 0); let paid = 0; TL.views.sim._api.finishBattle(); s.log.forEach(l => { const m = /전투 중 얻은 골드: \+(\d+)G/.exec(l.t); if (m) paid = +m[1]; }); return { laid, all, paid, trk: s.trk.itemGold?.['gamblers-blade'], lie, now: s.orbs.filter(o => o.k === "coin").reduce((a, o) => a + o.g, 0) }; }); ok(r.paid === r.all && r.trk === r.all && r.now === 0, 'no coin is left lying when the round is over, the count goes on ' + JSON.stringify(r));
  // The result of a fight: gold and streak the moment it is decided, a second later every coin comes to the tactician; nothing is paid twice at the change of round
  await setup({ level: 2 }); r = await S(async () => { const s = TL.state.sim, A = TL.views.sim._api, wait = ms => new Promise(r => setTimeout(r, ms)); Object.assign(s, { stage: 2, round: 2, gold: 10, streak: 0 }); s.board.forEach(u => { u.star = 3; }); s.awayRoll = { r: '2-2', v: 1 }; A.fight(); const pb = s.pendingBattle; pb.winner = 'P'; TL.ingame.TAC.me.at = [1240, 2700];
    s.orbs = [[1500, 1500], [2300, 1800]].map((at, i) => ({ id: 'q' + i, k: 'coin', g: 1, at })); TL.views.sim.render(); const o = { was: [s.gold, s.streak] }; for (let i = 0; i < 900 && !pb.paid; i++) await wait(50); await wait(60); o.end = [s.gold, s.streak, s.orbs.length, s.phase, document.querySelectorAll('.gold-up').length]; await wait(2600); o.swept = [s.gold, s.orbs.length, s.phase]; const w = s.stats.winGold; A.finishBattle(); return { ...o, again: s.stats.winGold - w, streak: s.streak, wins: s.stats.wins }; });
  ok(r.end.join() === '11,1,2,combat,1' && r.swept.join() === '13,0,combat' && r.again === 0 && r.streak === 1, 'a won fight pays at once, then the coins come in ' + JSON.stringify(r));

  // A Record Contract may be given during a fight; an emote does not turn the tactician
  await setup({ level: 2 }); await S(() => { TL.state.sim.cons.contract = 1; TL.views.sim._api.fight(); }); await begun(900); r = await S(() => { const s = TL.state.sim, u = s.board[1]; TL.views.sim._api.useCons('contract', u.id); return { on: !!u.contract, left: s.cons.contract || 0, ph: s.phase }; }); ok(r.on && !r.left && r.ph === 'combat', 'Record Contract during a fight ' + JSON.stringify(r));

  // Augments: no message about rewards
  await S(() => { const s = TL.state.sim; s.phase = 'augment'; s.stage = 2; s.round = 1; TL.views.sim._api.genAugOffer(null); TL.views.sim._api.pickAug(s.augOffer[0], ''); }); await p.waitForTimeout(100); r = await S(() => [...document.querySelectorAll('.toast')].map(t => t.innerText).join()); ok(!/보상/.test(r), 'no reward message after choosing an augment');

  // Walking speed: 360, 1200 while an orb lies on the ground
  const walk = orbs => S(async orbs => {
    const s = TL.state.sim, T = TL.ingame.TAC.me; s.phase = 'planning'; s.choices = []; s.orbs = orbs; TL.views.sim.render(); T.at = [1300, 1500]; T.to = null; T.fly = false; await new Promise(r => setTimeout(r, 100));
    const f = document.querySelector('.ig-home .ar-field').getBoundingClientRect(); document.querySelector('.ig').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: f.x + f.width * .66, clientY: f.y + f.height * .48 })); if (!T.to) return null;
    // timed from one step to another: a step that falls just outside a fixed span would count for a whole picture more or less
    const step = async () => { const o = T.at.join(); for (let i = 0; i < 1500 && T.at.join() === o; i++) await new Promise(r => setTimeout(r, 2)); return [T.at.slice(), performance.now()]; };
    await step(); const [a, t] = await step(); await new Promise(r => setTimeout(r, 400)); const [b, u] = await step(); return Math.hypot(b[0] - a[0], b[1] - a[1]) / (u - t) * 1000;
  }, orbs);
  const slow = await walk([]), fast = await walk([{ id: 'o1', k: 'b', at: [2800, 2900], stage: 2, in: [['gold', 1]] }]); ok(Math.abs(slow - 360) < 70, 'walks at 360: ' + slow?.toFixed(0)); ok(Math.abs(fast - 1200) < 230, 'loot on the ground: 1200: ' + fast?.toFixed(0));
  ok(!errs.length, 'no page errors ' + errs.join()); await b.close(); console.log(`equip: ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('✗', e.message); process.exit(1); });
