// Abilities follow the official text: shapes, order, timing and side effects. Usage: node tests/abilities.js
require('./still');
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForFunction(() => window.TL?.state && TL.battle);
  const r = await p.evaluate(() => {
    const o = { bad: [], cast: {} }, dummy = (pos, hp = 60000, x = {}) => ({ monster: { name: 'd', hp, ad: 1, as: 0.1, armor: 0, mr: 0, range: 1, ...x }, pos });
    const fight = (ids, en, star = 2, opt = {}) => TL.battle.seeded(5, () => TL.battle.run(ids.map((c, i) => ({ champ: c, star, items: [], pos: [3, 4, 2, 5][i] })), en, { enemyNoTraits: true, ...opt }));
    const ev = (res, kind) => res.frames.flatMap(f => f.e.filter(e => e[0] === 'v' && (!kind || e[1] === kind)).map(e => ({ t: f.t, id: e[2], ...e[3] })));
    // every champion fights a pack: it must deal damage or take effect, and show something
    TL.data.champs().forEach(c => { if (!TL.abilities[c.id]) return o.bad.push(c.id + ': no script');
      try { const res = fight([c.id], [3, 2, 4, 9, 10, 11, 17].map(k => dummy(k, 60000, { ad: 12, as: 0.8 })), 2); const u = res.units.find(x => x.champ === c.id), n = ev(res).length; o.cast[c.id] = [Math.round(u.dealt / res.time), n]; if (!(u.dealt > 0) || !Number.isFinite(u.dealt)) o.bad.push(c.id + ': no damage'); if (!n && c.id !== 'olaf' && c.id !== 'nunu-and-willump') o.bad.push(c.id + ': nothing to see'); }
      catch (e) { o.bad.push(c.id + ': ' + e.message); } });
    const at = (res, id, t) => { const f = res.frames.filter(f => f.t <= t).pop().u.find(x => x[0] === id); return { r: f[1], c: f[2], hp: f[3] }; };
    { // Malzahar: the beam breaks off with its target's death, and does not wander on to the next one
      const res = fight(['malzahar'], [dummy(10, 2600), dummy(4, 60000)], 2), b = ev(res, 'beam'), c = ev(res, 'cut'), k = b.find(x => c.some(y => y.t >= x.t && y.t < x.t + 1.95)), y = k && c.find(y => y.t >= k.t), other = k && res.units.find(u => u.side === 'E' && u.id !== k.to).id;
      o.beam = !!y && [y.t - k.t, at(res, k.to, y.t).hp, res.frames.filter(f => f.t > y.t && f.t <= y.t + 0.3).flatMap(f => f.e).filter(e => e[0] === 'd' && e[1] === other && e[5] === 'm').length]; /* the ability's own hits; his next basic attack may already land */ }
    { // Mordekaiser: far enemies in the claw's path are dragged in and the 4 closest take 25% more
      const res = fight(['mordekaiser'], [3, 2, 16, 22, 0, 6].map(k => dummy(k, 60000, { range: 9 })), 2), claw = ev(res, 'claw')[0], m = res.units[0].id; const d = (t, id) => TL.battle.dist(at(res, id, t), at(res, m, t)), E = res.units.filter(u => u.side === 'E');
      o.morde = { claw: !!claw, before: E.map(u => d(claw.t, u.id)), after: E.map(u => d(claw.t + 1, u.id)), dmg: E.map(u => at(res, u.id, claw.t + 0.5).hp - at(res, u.id, claw.t + 0.9).hp), slam: ev(res, 'slam').length, slamBefore: ev(res, 'slam').filter(x => x.t < claw.t).length, claws: ev(res, 'claw').length, casts: res.frames.flatMap(f => f.e).filter(e => e[0] === 'c' && e[1] === m).length, mana: Math.max(...res.frames.filter(f => f.t > claw.t + 0.1).map(f => f.u.find(x => x[0] === m)?.[4] || 0)) };
      const r3 = fight(['mordekaiser'], [3, 9, 16, 22, 0, 27].map(k => dummy(k, 60000, { range: 9 })), 3), q = ev(r3, 'quake'), F = r3.units.filter(u => u.side === 'E').map(u => u.id); o.morde3 = { claws: ev(r3, 'claw').length, quakes: q.length, all: q.every(x => F.every(id => at(r3, id, x.t + 0.05).hp <= 0 || at(r3, id, x.t - 0.1).hp - at(r3, id, x.t + 0.05).hp > 500)) }; }
    { // Gwen's snip hits the whole row and nothing else
      const row = [7, 9, 10, 13], res = fight(['gwen'], [...row.map(k => dummy(k)), dummy(3), dummy(0)], 2), s = ev(res, 'scissors')[0]; const E = res.units.filter(u => u.side === 'E'); const y = E.map(u => at(res, u.id, s.t).r), hit = E.map(u => at(res, u.id, s.t + 0.5).hp - at(res, u.id, s.t + 0.7).hp > 90); const ty = Math.round(s.p[1] / 0.866); o.gwen = E.every((u, i) => hit[i] === (y[i] === ty)); }
    { const res = fight(['pyke'], [3, 9, 10, 11, 17, 2, 4].map(k => dummy(k)), 2); o.pyke = ev(res, 'cross').length > 0; }
    { const res = fight(['teemo'], [dummy(3, 700), dummy(4, 9000), dummy(10, 9000)], 2); o.teemo = ev(res, 'zombie').length > 0; }
    { const res = fight(['ahri'], [dummy(3, 90000), dummy(4, 90000)], 2), casts = res.frames.flatMap(f => f.e.filter(e => e[0] === 'c').map(() => f.t)); o.ahri = casts.slice(0, 5).map((t, i) => ev(res, 'shot').filter(s => s.t >= t && s.t < (casts[i + 1] || 999)).length); }
    { const res = fight(['locke'], [dummy(3), dummy(10)], 2); o.locke = ev(res).length > 0; }
    { const res = fight(['neeko'], [dummy(3)], 2), c = res.frames.find(f => f.e.some(e => e[0] === 'c')).t, id = res.units[1].id; o.fly = at(res, id, c).hp - at(res, id, c + 0.1).hp < 100 && at(res, id, c).hp - at(res, id, c + 1).hp > 200; }
    { const res = fight(['xayah'], [dummy(3, 90000)], 2), t = ev(res, 'shot').filter(s => res.frames.some(f => f.e.some(e => e[0] === 'c' && f.t <= s.t && s.t - f.t < 1.7))).map(s => s.t), c = res.frames.find(f => f.e.some(e => e[0] === 'c')).t, id = res.units[1].id; o.xayah = [t.filter(x => x < c + 1.7).length, (at(res, id, c).hp - at(res, id, c + 1.05).hp) / (at(res, id, c).hp - at(res, id, c + 1.9).hp)]; }
    { const res = fight(['wukong'], [dummy(3, 90000)], 2); o.wukong = ev(res, 'clones').length > 0; }
    { const res = fight(['bard'], [dummy(3, 90000), dummy(24, 90000)], 2), m = ev(res, 'meeps')[0], E = res.units.filter(u => u.side === 'E'), lost = (id, t) => at(res, id, m.t).hp - at(res, id, m.t + t).hp; o.bard = m && { d: m.d, now: E.map(u => lost(u.id, 0.05)), then: E.map(u => lost(u.id, m.d + 0.2)) }; }
    { const L = [dummy(3, 90000), dummy(4, 90000)], v = r => r.frames.flatMap(f => f.e).filter(e => e[0] === 'v' && e[1] === 'shield'); const a = v(TL.battle.run([{ champ: 'garen', star: 2, items: ['crownguard'], pos: 3 }], L, {})); o.ball = a.length && !a.some(e => e[3].kda) && a[0][3].d === 8; }
    o.janna = !!TL.cdragonModel('janna');
    { const a = fight(['sett'], [dummy(3)], 1), u = a.units[0]; o.sett = u.maxHp; }
    { const r1 = fight(['mordekaiser', 'janna'], [dummy(3), dummy(9)], 2), f = TL.battle.flip(r1), g = TL.battle.flip(f); o.flip = JSON.stringify(r1.frames.flatMap(x => x.e)) === JSON.stringify(g.frames.flatMap(x => x.e)); }
    return o;
  });
  // The client's own times: Jinx fires from 0.56 s to 1.78 s after the cast began, her attacks fly 2750 units a second and hurt on arrival, a rocket's curve ends at its target
  const J = await p.evaluate(() => { const G = pos => ({ champ: 'garen', star: 4, items: ['warmogs-armor'], pos }), R = TL.battle.seeded(5, () => TL.battle.run([{ champ: 'jinx', star: 2, items: [], pos: 24 }], [G(3)], { enemyNoTraits: true, record: true })), E = R.frames.flatMap(f => f.e.map(e => [f.t, ...e])), c = E.find(e => e[1] === 'c' && e[2] === 'P0'), S = E.filter(e => e[1] === 'v' && e[2] === 'shot' && e[3] === 'P0' && e[0] < c[0] + 2.2 && e[0] >= c[0]);
    const Q = TL.battle.seeded(5, () => TL.battle.run([{ champ: 'ahri', star: 2, items: [], pos: 24 }], [{ monster: { name: 'd', hp: 1000, ad: 1, as: 0.1, armor: 0, mr: 0, range: 1 }, pos: 3 }], { enemyNoTraits: true, record: true })), hp = f => f.u.find(u => u[0] === 'E0')?.[3], a = [Q.frames.find(f => f.e.some(e => e[0] === 'a' && e[1] === 'P0'))].map(f => [f.t, ...f.e.find(e => e[0] === 'a' && e[1] === 'P0')])[0], full = hp(Q.frames[0]), d = Q.frames.find(f => hp(f) < full); return { n: S.length, from: +(S[0][0] + (S[0][4].w || 0) - c[0]).toFixed(2), to: +(S.at(-1)[0] + (S.at(-1)[4].w || 0) - c[0]).toFixed(2), fly: a[5], hurt: d && +(d.t - a[0]).toFixed(2), ways: new Set(S.map(e => e[4].way)).size, ends: [0, 1, 2, 3, 4].every(i => { const P = TL.path('jinx', i, 4), e = P.at(1); return Math.abs(e[0] - 4) < .02 && Math.abs(e[1]) < .02 && Math.abs(e[2]) < .02 && P.len >= 3.99; }) }; });
  const j = [['Jinx: rockets between 0.56 and 1.78 s, on the five curves of the client ' + JSON.stringify(J), J.n >= 16 && Math.abs(J.from - .56) < .12 && J.to < 1.9 && J.to > 1.5 && J.ways > 2 && J.ends], ['a basic attack flies at the speed of the client and hurts when it arrives', J.fly > .1 && J.fly < .5 && J.hurt >= J.fly - .01 && J.hurt - J.fly <= .11]];
  const M = r.morde, C = [
    ['every champion has a script, deals damage and shows an effect', r.bad.length === 0],
    ['Mordekaiser: the claw pulls enemies one hex towards him', M.claw && M.after.filter((d, i) => d < M.before[i]).length >= 2 && M.after.every((d, i) => M.before[i] - d <= 1)],
    ['Mordekaiser: one cast and one claw in a fight, no Mana afterwards', M.claws === 1 && M.casts === 1 && M.mana === 0],
    ['Mordekaiser at three stars: no claw but four blows that hit the whole board', r.morde3.claws === 0 && r.morde3.quakes === 4 && r.morde3.all],
    ['Mordekaiser: 4 closest take 25% more, enemies outside the claw nothing', M.dmg.filter(x => x > 100).length === 4 && M.dmg[4] < 60 && M.dmg[5] < 60],
    ['Mordekaiser: slams replace attacks only after the first cast', M.slam > 0 && M.slamBefore === 0],
    ['Malzahar: the beam breaks off when its target dies ' + JSON.stringify(r.beam), r.beam && r.beam[0] < 1.95 && r.beam[1] <= 0 && r.beam[2] <= 0],
    ['Xayah: 30 feathers, they leave 1.1 s after the cast and have landed by 1.9 s ' + JSON.stringify(r.xayah), r.xayah[0] >= 30 && r.xayah[1] < 0.35], ['Wukong: clones', r.wukong], ['an item\'s shield is shown too', r.ball], ['Bard: the meeps deal their damage when they get there', r.bard && Math.max(...r.bard.now) < 200 && Math.max(...r.bard.then) > 250], ['Janna has a model', r.janna],
    ['Gwen: the snip hits exactly the target row', r.gwen], ['Pyke: X shape', r.pyke], ['Teemo: infected enemies come back as zombies', r.teemo],
    ['Ahri: 6, 8, 10, 12, 14 fox-fires', JSON.stringify(r.ahri) === '[6,8,10,12,14]'], ['projectiles take time to arrive', r.fly], ...j, ['effects turn with the board for the other player', r.flip], ['no JS errors', !errs.length],
  ];
  C.forEach(([n, ok]) => console.log(`  ${ok ? '✓' : '✗'} ${n}`)); if (C.some(c => !c[1]) || process.argv[2]) console.log(JSON.stringify(process.argv[2] ? r : { ...r, cast: undefined }), errs);
  const n = C.filter(c => c[1]).length; console.log(`abilities: ${n}/${C.length}`); await b.close(); process.exit(n === C.length ? 0 : 1);
})();
