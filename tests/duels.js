// The engine against the film: 93 duels and 3 whole boards (tests/fixtures/duels.json) fought with many seeds. Prints how far it is from the game and fails when it gets worse than it has been.
// Usage: node tests/duels.js [seeds] [v = every duel]
const { chromium } = require('playwright'), path = require('path'), F = require('./fixtures/duels.json'), N = +process.argv[2] || 12; let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log(c ? '  ✓' : '  ✗', m); };
(async () => {
  const b = await chromium.launch(), errs = [];
  const parts = await Promise.all([0, 1, 2].map(async k => { const p = await b.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.waitForFunction(() => window.TL?.battle && TL.data.champs().length);
    return p.evaluate(([F, k, N]) => { const C = id => TL.data.champ(id), at = id => (+(C(id).stats?.range ?? C(id).range) >= 4 ? 27 : 6), lv = { 1: 5, 2: 6, 3: 7, 4: 8, 5: 9, 7: 9 }, unit = (champ, star, pos, items = []) => ({ champ, star, pos, items: items.slice() }), run = (s, P, E, o) => TL.battle.seeded(s * 7919 + 13, () => TL.battle.run(P, E, o)), mid = l => l.sort((x, y) => x - y)[l.length >> 1];
      const duels = F.duels.map((d, i) => { if (i % 3 !== k) return null; const v = Math.max(lv[C(d.a).cost], lv[C(d.b).cost]), R = []; for (let s = 0; s < N; s++) R.push(run(s, [unit(d.b, 3, at(d.b))], [unit(d.a, 3, at(d.a))], { record: !!d.hp, stage: 5, pLevel: v, eLevel: v }));
        const left = (r, side, t) => { const u = r.units.find(u => u.side === side && u.champ), f = r.frames[Math.min(r.frames.length - 1, Math.round(t * 10))], x = f.u.find(x => x[0] === u.id); return x && x[6] ? Math.min(1, x[3] / u.maxHp) : 0; }, off = [];
        d.hp?.forEach(([t, a, c]) => { if (t > d.len) return; [['E', a], ['P', c]].forEach(([side, h]) => { if (h != null) off.push(Math.abs(h - R.reduce((s, r) => s + left(r, side, t), 0) / N)); }); });
        return { i, n: d.a + ' – ' + d.b, win: R.filter(r => r.winner === (d.win === 'b' ? 'P' : 'E')).length / N, off, len: d.len, t: mid(R.map(r => r.time)) }; }).filter(Boolean);
      const boards = F.boards.map((d, i) => { if (i !== k) return null; const R = []; for (let s = 0; s < N * 3; s++) R.push(run(s, d.P.map(u => unit(...u)), d.E.map(u => unit(...u)), { record: false, stage: d.stage, pLevel: d.levels[0], eLevel: d.levels[1] })); return { n: d.at, win: R.filter(r => r.winner === d.win).length / R.length, len: d.len, t: mid(R.map(r => r.time)) }; }).filter(Boolean);
      return { duels, boards }; }, [F, k, N]); }));
  const D = parts.flatMap(p => p.duels).sort((x, y) => x.i - y.i), B = parts.flatMap(p => p.boards), sum = l => ({ right: l.filter(d => d.win > .5).length, of: l.length, chance: +(l.reduce((s, d) => s + d.win, 0) / l.length).toFixed(3) }), low = sum(D.slice(0, 48)), all = sum(D), off = D.flatMap(d => d.off), hp = off.reduce((s, x) => s + x, 0) / off.length, len = Math.exp(D.filter(d => d.len).reduce((s, d, _, l) => s + Math.abs(Math.log(d.t / d.len)) / l.length, 0)) - 1;
  if (process.argv[3]) D.forEach(d => console.log(d.win > .5 ? '   ' : ' ✗ ', d.n, d.win.toFixed(2), d.len ? `${d.len} s → ${d.t.toFixed(1)} s` : ''));
  ok(D.length === 93 && !errs.length, '93 duels without an error ' + errs.slice(0, 2));
  ok(low.right >= 36 && low.chance > .77, `costs 1–3: the winner of the film wins ${low.right} of ${low.of}, on average in ${Math.round(low.chance * 100)} % of the fights (2.79.0: 33, 71 %)`);
  ok(all.right >= 65 && all.chance > .7, `all: ${all.right} of ${all.of}, ${Math.round(all.chance * 100)} % (2.79.0: 61, 67 %)`);
  ok(hp < .068, `Health over the whole fight: ${(hp * 100).toFixed(1)} points beside the film`); ok(len < .13, `length of the fight: ${(len * 100).toFixed(1)} % beside the film`);
  B.forEach(x => ok(x.win > .6 && Math.abs(Math.log(x.t / x.len)) < .3, `round ${x.n} of the film: won in ${Math.round(x.win * 100)} %, ${x.t.toFixed(1)} s (film ${x.len} s)`));
  await b.close(); console.log(fail ? fail + ' failed' : 'ALL PASS'); process.exit(fail ? 1 : 0);
})();
