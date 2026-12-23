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
  ok(fx.hp === 51 && fx.gold === 1, `Freestyle: B-Side Health, A-Side gold every 4 takedowns (${fx.hp}, ${fx.gold})`); ok(fx.fame === 20 && fx.plat === 2 && fx.fx, `Illaoi: Fame ${fx.fame}, Platinum gold ${fx.plat}`);

  await p.evaluate(() => { const s = TL.state.sim, C = TL.data.champs().filter(c => c.cost === 2 && !c.formOf).slice(0, 9), I = TL.data.items().filter(i => i.type === 'component'); Object.assign(s, { phase: 'carousel', stage: 2, round: 4, board: [], carouselOrder: [0, 1, 2, 3, 4, 5, 6, 'me'], car: { at: Date.now(), go: {} }, carousel: C.map((c, i) => ({ champ: c.id, item: I[i % I.length].id })) }); TL.views.sim.render(); });
  const eye = await p.evaluate(() => { const e = [...document.querySelectorAll('.cc-eye')], n = e[3]; n.dispatchEvent(new MouseEvent('click', { bubbles: true })); const x = TL.state.sim.carousel[3], q = TL.$('#sSel'); return { eyes: e.length, name: q.textContent.includes(TL.data.name(TL.data.champ(x.champ))), item: q.innerHTML.includes(TL.data.itn(x.item)) || q.innerHTML.includes(x.item), open: q.childElementCount > 0 }; });
  ok(eye.eyes === 9 && eye.open && eye.name && eye.item, 'carousel: the eye shows the unit and the item it holds ' + JSON.stringify(eye));
  ok(!errs.length, 'no JS errors ' + (errs[0] || '')); await b.close(); console.log(`trait_objects: ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  ✗', e.message); process.exit(1); });
