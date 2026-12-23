// Things traits put on the board (instruments, idol, clones, spotlight), effects added in 2.57.0, emotes and the carousel's eye.
const { chromium } = require('playwright'); const path = require('path');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1366, height: 768 } }), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.route(/^https:/, r => r.abort());
  await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.waitForTimeout(500);
  const board = l => p.evaluate(l => { const A = TL.views.sim._api; A.newGame({ combatMode: 'battle', scenario: { stage: 4, round: 2, hp: 62, gold: 53, level: 10, xp: 0, streak: 0 } }); TL.state.settings.battle3d = false; TL.go('sim'); const s = TL.state.sim; TL.data.champs().forEach(c => { s.unlocked[c.id] = true; }); s.choices = []; s.phase = 'planning'; s.timerOn = false; s.bench = Array(9).fill(null); s.board = l.map(([c, pos], i) => ({ id: 'q' + i, champ: c, star: 2, items: [], pos })); TL.views.sim.render(); return (s.objs || []).map(o => [o.name, o.pos]); }, l);
  const of = (t, n) => p.evaluate(([t, n]) => TL.data.champs().filter(c => c.traits.includes(t) && !c.formOf).slice(0, n).map(c => c.id), [t, n]), at = [1, 2, 3, 4, 5, 24, 25, 26];
  const objs = () => p.evaluate(() => TL.state.sim.objs.map(o => [o.name, o.pos])), n = q => p.locator(q).count();

  const beach = await of('Beach Pop', 5); let o = await board(beach.slice(0, 3).map((c, i) => [c, at[i]])); ok(o.length === 1, '3 Beach Pop: one instrument ' + JSON.stringify(o));
  o = await board(beach.map((c, i) => [c, at[i]])); ok(o.length === 2 && await n('.ig-obj') === 2 && await n('.fx-reach') === 2, '5 Beach Pop: two instruments on the board, their hexes shown');
  const hex = q => p.evaluate(q => { const r = TL.$(q + ' .ig-hit').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, q);
  const a = await hex('.ig-obj'), free = await p.evaluate(() => { const n = [...document.querySelectorAll('.ig .hex.empty')].filter(x => x.dataset.pos >= 14 && x.dataset.pos < 21)[2]; const r = n.getBoundingClientRect(); return { pos: +n.dataset.pos, xy: [r.x + r.width / 2, r.y + r.height / 2] }; });
  await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move(a[0] + 20, a[1] + 20, { steps: 3 }); await p.mouse.move(...free.xy, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(200);
  ok((await objs()).some(x => x[1] === free.pos), 'an instrument is dragged to another hex ' + JSON.stringify(await objs()));
  await p.evaluate(() => { const s = TL.state.sim, A = TL.views.sim._api; A.moveUnit(s.board[0].id, { zone: 'board', pos: s.objs[0].pos }); }); const all = await p.evaluate(() => [...TL.state.sim.board, ...TL.state.sim.objs].map(x => x.pos)); ok(new Set(all).size === all.length, 'a unit moved onto it swaps places');
  const f = await p.evaluate(() => { const s = TL.state.sim, r = TL.battle.run(TL.clone(s.board), [{ champ: 'annie', star: 1, items: [], pos: 3 }], { pTr: { objs: s.objs.map(o => ({ kind: o.kind, pos: o.pos })) } }); return [r.insts.map(h => (h.r - 4) * 7 + h.c).sort(), s.objs.map(o => o.pos).sort()]; }); ok(f[0].join() === f[1].join(), 'the fight has them where the player put them');
  await board([]); ok((await objs()).length === 0, 'trait gone → objects gone');
  o = await board((await of('Rock', 3)).map((c, i) => [c, at[i]])); ok(o.length === 1 && o[0][0] === '지옥의 우상', '3 Rock: the Infernal Idol can be placed');
  o = await board([['rakan', 9]]); ok(o.length === 2, 'Rakan: two clones');
  await board((await of('Manager', 2)).map((c, i) => [c, [27, 3][i]])); ok(await n('.fx-spot') === 1, 'Manager: spotlight hex');
  const wheel = await p.evaluate(() => { TL.ingame.emoteWheel(); return document.querySelectorAll('.tac-wheel button').length; }); ok(wheel === 4, 'four emotes on the wheel');

  const fx = await p.evaluate(() => {
    const D = TL.data, out = {}, foe = ['katarina', 'kobuko', 'ziggs', 'annie', 'nasus'].map((c, i) => ({ champ: c, star: 2, items: [], pos: [3, 2, 4, 1, 5][i] })), P = [3, 2, 4, 1, 5, 10, 9, 11, 8, 12];
    // every tier of every trait that acts in a fight changes the fight
    const skip = { freestyle: 1, country: 1, collab: 1, 'record-mogul': 1, composer: 1, '8-bit': 1, 'r-and-b': 1, indie: 1, 'rising-star': 1, superstar: 1, producer: 1, 'hype-man': 1, tango: 1 }, emb = Object.fromEntries(D.items().filter(i => i.grantsTrait).map(i => [i.grantsTrait, i.id])); out.dead = [];
    for (const t of D.traits()) { const full = t.tiers; if (!full?.length || skip[t.id]) continue; const mem = D.champs().filter(c => c.traits.includes(t.name) && !c.formOf).map(c => c.id);
      for (let i = 0; i < full.length; i++) { const need = full[i].min; if ((t.id === 'heartsteel' && i === 1) || (t.id === 'gu-feng' && i === 2)) continue; // a Bias and a scroll are the player's choice
        const stars = t.countMode === 'stars', bd = mem.slice(0, stars ? Math.min(8, Math.ceil(need / 3)) : Math.min(need, 9)).map((c, k) => ({ champ: c, star: stars ? 3 : 2, items: ['blue-buff'], pos: P[k] })), other = ['kobuko', 'braum', 'ashe', 'annie', 'nasus', 'sett', 'gnar'].filter(x => !mem.includes(x));
        while (bd.length < need && !stars && emb[t.name] && bd.length < 10) bd.push({ champ: other[bd.length % other.length], star: 2, items: [emb[t.name]], pos: P[bd.length] });
        const run = k => { t.tiers = full.slice(0, k); const r = [3, 8, 21].map(sd => { const x = TL.battle.seeded(sd, () => TL.battle.run(TL.clone(bd), TL.clone(foe), { record: false, pLevel: 8, eLevel: 8, pTr: {} })); return JSON.stringify([x.units.map(u => [u.maxHp, u.dealt, u.taken]), x.time, x.stats]); }).join(); t.tiers = full; return r; };
        if (run(i) === run(i + 1)) out.dead.push(t.id + ' ' + need); } }
    const link = TL.battle.run([{ champ: 'mel', star: 2, items: [], pos: 24 }, { champ: 'rell', star: 2, items: [], pos: 3 }], TL.clone(foe), {}); out.link = link.link.length;
    const pl = [1, 0].map(k => { const t = D.traits().find(x => x.id === 'trickshot'), ids = D.champs().filter(c => c.traits.includes('Trickshot') && !c.formOf).map(c => c.id).slice(0, 4); const full = t.tiers; if (!k) t.tiers = full.slice(0, 2); const r = TL.battle.seeded(5, () => TL.battle.run(ids.map((c, i) => ({ champ: c, star: 2, items: [], pos: P[i] })), TL.clone(foe), { record: true })); t.tiers = full; return r.frames.reduce((n, f) => n + (f.e || []).filter(e => e[1] === 'ricochet').length, 0); }); out.ric = pl;
    // gold and Health from Akali's takedowns, Illaoi's Fame
    const s = TL.state.sim, A = TL.views.sim._api, after = (units, win = true) => A.applyTrack({ trk: { units, beachCosts: [], captJoin: [] } }, win, true), put = c => { s.board = [{ id: 'k', champ: c, star: 1, items: [], pos: 3 }]; };
    put('akali-true-damage'); s.tdSide = 'B'; s.hp = 50; after([{ champ: 'akali-true-damage', star: 1, kills: 1, dealt: 1, taken: 1, startPos: 3, td: 5 }]); out.hp = s.hp; s.tdSide = 'A'; const g = s.gold; after([{ champ: 'akali-true-damage', star: 1, kills: 1, dealt: 1, taken: 1, startPos: 3, td: 3 }]); out.gold = s.gold - g;
    put('illaoi'); s.gold = 90; const u = { champ: 'illaoi', star: 1, kills: 0, dealt: 1, taken: 1, startPos: 3, casts: 2 }; after([u]); out.fame = s.board[0].fame; s.board[0].fame = 175; const g2 = s.gold; after([u]); out.plat = s.gold - g2; out.fx = A.battleBoard ? !!A.battleBoard(s.board)[0].fx.platinum : null;
    return out;
  });
  ok(!fx.dead.length, 'every trait tier changes the fight ' + fx.dead.join(', ')); ok(fx.link === 1, '2 R&B: Mel and Rell are linked'); ok(fx.ric[0] > fx.ric[1] && fx.ric[1] > 0, '4 Trickshot bounces twice ' + fx.ric);
  ok(fx.hp === 51 && fx.gold === 2, `Freestyle: B-Side Health, A-Side gold every 4 takedowns (${fx.hp}, ${fx.gold})`); ok(fx.fame === 20 && fx.plat === 2 && fx.fx, `Illaoi: Fame ${fx.fame}, Platinum gold ${fx.plat}`);

  // Bard's Horn
  await board([['bard', 24], ['nasus', 3], ['sett', 2]]);
  const horn = await p.evaluate(() => {
    const s = TL.state.sim, A = TL.views.sim._api, H = TL.HORN, o = { lies: s.items.filter(x => x === H).length }; o.other = TL.itemsUI.equip(s.board[1], H).ok;
    const b = s.board[0]; b.items = TL.itemsUI.equip(b, H).items; TL.views.sim.render(); o.worn = b.items.includes(H) && !s.items.includes(H);
    const run = (foe, items) => TL.battle.seeded(4, () => TL.battle.run([{ champ: 'bard', star: 3, items, pos: 24 }, { champ: 'nasus', star: 3, items: [], pos: 3 }], foe, {})).units.find(u => u.champ === 'bard'), foe = ['braum', 'sett', 'nasus'].map((c, i) => ({ champ: c, star: 2, items: [], pos: 2 + i }));
    const on = run(foe, [H]), off = run(foe, []); o.meeps = on.meeps; o.none = off.meeps; o.pve = run([{ monster: { name: '돌거북', hp: 3000, ad: 30, as: .7, range: 1, armor: 20, mr: 20 }, pos: 3 }], [H]).meeps;
    A.applyTrack({ trk: { units: [{ champ: 'bard', star: 2, kills: 0, dealt: 1, taken: 1, startPos: 24, meeps: 3 }], beachCosts: [], captJoin: [] } }, true, true); TL.views.sim.render(); o.shown = TL.$('.ig-meep b')?.textContent; s.level = 8; s.xp = 0; const x = s.xp, l = s.level; A.sell('meep'); o.xp = s.level > l ? 3 : s.xp - x; o.left = !TL.$('.ig-meep');
    A.moveUnit(b.id, { zone: 'bench', slot: 0 }); o.off = !b.items.includes(H) && s.items.includes(H); A.sell(b.id); o.gone = !s.items.includes(H); return o;
  });
  ok(horn.lies === 1 && !horn.other && horn.worn, 'Horn: lies with the items, only Bard wears it'); ok(horn.meeps > 0 && !horn.none && !horn.pve, `Horn: casts send meeps, not against monsters (${horn.meeps})`);
  ok(horn.shown === '3' && horn.xp === 3 && horn.left, 'three meeps on the bench sell for 3 XP ' + JSON.stringify(horn)); ok(horn.off && horn.gone, 'benched → the Horn comes off; Bard sold → gone');

  // Twisted Fate's hands
  const tf = await p.evaluate(() => { const A = TL.views.sim._api, out = {}, by = c => TL.data.champs().filter(x => x.cost === c && !x.unlock && !x.formOf).map(x => x.id), two = by(2);
    const hands = { pair: [two[0], two[1], by(1)[0]], pairThree: [two[0], by(1)[0]], three: [two[0], two[1], two[2]], four: two.slice(0, 4), five: two.slice(0, 5), again: two.slice(0, 5), same: Array(5).fill(two[0]), jokers: Array(5).fill('twisted-fate'), graves: Array(4).fill('graves'), jhin: Array(4).fill('jhin'), lucky: ['smeech', 'rakan', 'smeech'], split: ['smeech', two[0], 'rakan', 'rakan', two[1]], royal: ['ashe', 'viego', 'qiyana', 'wukong', 'mel'], kda: ['evelynn', 'ahri', 'akali-k-da', 'kai-sa'], late: ['smeech', 'rakan', 'smeech'] };
    for (const [k, shop] of Object.entries(hands)) { A.newGame({ combatMode: 'battle', scenario: { stage: 4, round: 2, hp: 62, gold: 53, level: 8, xp: 0, streak: 0 } }); const s = TL.state.sim; Object.assign(s, { choices: [], items: [], phase: 'combat', bench: Array(9).fill(null), board: [{ id: 't', champ: 'twisted-fate', star: k === 'pairThree' ? 3 : 1, items: [], pos: 3 }], shop: [...shop, null, null].slice(0, 5), rolledAt: k === 'late' ? null : `${s.stage}-${s.round}`, tfFive: k === 'again' });
      A.applyTrack({ trk: { units: [], beachCosts: [], captJoin: [] } }, true, true); out[k] = { gold: s.gold - 53, items: s.items, ch: s.choices.length, units: s.bench.filter(Boolean).map(u => u.champ + u.star), rr: s.freeRerolls || 0, ref: s.cons.reforger || 0 }; } return out; });
  const n0 = tf.late.rr, some = x => x.gold > 0 || x.items.length || x.ch || x.units.length;
  ok(tf.pair.gold === 1 && tf.pairThree.gold === 100 && tf.late.gold === 0, 'cards: pair 1 gold, 3-star 100, nothing without a refresh ' + JSON.stringify([tf.pair.gold, tf.pairThree.gold, tf.late])); ok(tf.three.units.length === 1 && some(tf.four) && tf.five.gold >= 10 && some(tf.again), 'cards: 3, 4 and 5 of a kind pay out');
  ok(tf.same.items.length === 1 && tf.same.units[0]?.endsWith('3') && tf.jokers.units[0] === 'twisted-fate4' && tf.graves.items.length === 2 && tf.graves.units[0] === 'graves2' && tf.jhin.items.length === 4 && tf.jhin.gold === 4 && tf.jhin.rr - n0 === 4 && tf.lucky.gold === 40 && tf.split.gold !== 40 && tf.royal.items[0] === 'tacticians-crown' && tf.kda.items[0] === 'hellfire-hatchet', 'cards: the seven special hands ' + JSON.stringify([tf.same, tf.jokers, tf.graves, tf.jhin, tf.lucky.gold, tf.split.gold, tf.royal.items, tf.kda.items]));

  await p.evaluate(() => { const s = TL.state.sim, C = TL.data.champs().filter(c => c.cost === 2 && !c.formOf).slice(0, 9), I = TL.data.items().filter(i => i.type === 'component'); Object.assign(s, { phase: 'carousel', stage: 2, round: 4, board: [], carouselOrder: [0, 1, 2, 3, 4, 5, 6, 'me'], car: { at: Date.now(), go: {} }, carousel: C.map((c, i) => ({ champ: c.id, item: I[i % I.length].id })) }); TL.views.sim.render(); });
  const eye = await p.evaluate(() => { const e = [...document.querySelectorAll('.cc-eye')], n = e[3]; n.dispatchEvent(new MouseEvent('click', { bubbles: true })); const x = TL.state.sim.carousel[3], q = TL.$('#sSel'); return { eyes: e.length, name: q.textContent.includes(TL.data.name(TL.data.champ(x.champ))), item: q.innerHTML.includes(TL.data.itn(x.item)) || q.innerHTML.includes(x.item), open: q.childElementCount > 0 }; });
  ok(eye.eyes === 9 && eye.open && eye.name && eye.item, 'carousel: the eye shows the unit and the item it holds ' + JSON.stringify(eye));
  ok(!errs.length, 'no JS errors ' + (errs[0] || '')); await b.close(); console.log(`trait_objects: ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  ✗', e.message); process.exit(1); });
