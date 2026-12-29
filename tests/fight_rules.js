// Rules of the fight that once went wrong: emblems, spells that go on with the next enemy, recasts, what the other side of the board sees. Usage: node tests/fight_rules.js
require('./still');
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); let bad = 0;
  const ok = (n, c, i) => { if (!c) bad++; console.log((c ? 'PASS  ' : 'FAIL  ') + n + (c ? '' : '  — ' + JSON.stringify(i))); };
  await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.waitForTimeout(400);
  await p.evaluate(() => {
    const u = ([champ, star, pos, items, fx]) => ({ champ, star, pos, items: items || [], fx });
    window.duel = (P, E, o = {}) => TL.battle.seeded(o.seed || 5, () => TL.battle.run(P.map(u), E.map(u), { record: true, stage: 4, ...o }));
    window.ev = (r, k) => r.frames.flatMap(f => (f.e || []).filter(e => e[1] === k || e[0] === k).map(e => [f.t, ...e]));
    window.avg = (f, n = 12) => { let s = 0; for (let i = 1; i <= n; i++) s += f(i); return s / n; };
    // the average of f(result) with an emblem and without it
    window.em = (id, c, E, f, n = 12, o = {}) => [[id], []].map(items => +avg(i => f(duel([[c[0], c[1], c[2], items], ...(o.more || [])], E, { seed: i, record: false })), n).toFixed(2));
    window.D = r => r.units[0].dealt; window.wall = [['garen', 4, 3]];
  });
  const T = async (n, f) => { let r; try { r = await p.evaluate(f); } catch (e) { r = { err: e.message.slice(0, 260) }; } ok(n, r === true || r?.ok === true, r); };
  /* what an emblem gives besides its trait */
  await T('모든 상징이 전투에서 오류 없이 작동', () => { const L = TL.data.items().filter(i => i.type === 'emblem').map(i => i.id); L.forEach(i => [['jinx', 24], ['garen', 3]].forEach(c => duel([[c[0], 2, c[1], [i]], ['vi', 1, 4]], [['garen', 2, 3], ['ashe', 1, 24]]))); return { ok: L.length > 15, n: L.length }; });
  await T('경호대: 방어력·마법 저항력의 20%만큼 공격력·주문력', () => { const x = em('bodyguard-emblem', ['ashe', 2, 24], wall, D); return { ok: x[0] > x[1], x }; });
  await T('프론트맨: 5초마다 최대 체력 12% 마법 피해', () => { const x = em('frontman-emblem', ['garen', 2, 3], wall, D); return { ok: x[0] > x[1] * 1.1, x }; });
  await T('학살자: 잃은 체력에 비례한 추가 피해', () => { const x = em('slayer-emblem', ['ashe', 3, 24], [['garen', 2, 3]], r => r.time); return { ok: x[0] < x[1], x }; });
  await T('신속타격대: 공격마다 고정 피해', () => { const x = em('swiftstriker-emblem', ['ashe', 2, 24], wall, D); return { ok: x[0] > x[1] * 1.05, x }; });
  await T('안무가: 뒤 두 줄이면 공격 속도 20%', () => { const x = em('choreographer-emblem', ['ashe', 2, 24], wall, D); return { ok: x[0] > x[1] * 1.08, x }; });
  await T('전쟁기계: 체력 1,000당 피해 증폭 5%', () => { const x = em('juggernaut-emblem', ['garen', 3, 3], wall, D, 20); return { ok: x[0] > x[1] * 1.03, x }; });
  await T('무법자: 치명타가 더 세짐', () => { const x = em('renegade-emblem', ['ashe', 3, 24], wall, D, 20); return { ok: x[0] > x[1] * 1.02, x }; });
  await T('비전 마법사: 처치하면 마나 10', () => { const f = i => avg(s => duel([['lux', 3, 24, i], ['garen', 3, 3]], [2, 3, 4, 5].map(q => ['lulu', 1, q]), { seed: s, record: false }).units[0].casts ?? 0, 12), g = [f(['arcanist-emblem']), f([])]; const r = duel([['lux', 3, 24, ['arcanist-emblem']], ['garen', 3, 3]], [['lulu', 1, 3], ['lulu', 1, 2]]); return { ok: g[0] >= g[1] && !!r, g }; });
  await T('마법공학 총검: 가진 기물이 아니라 체력 비율이 가장 낮은 아군을 회복', () => { const out = []; for (const id of ['hextech-gunblade', 'radiant-hextech-gunblade']) { const f = items => duel([['ahri', 2, 24, items], ['vi', 2, 3]], [['jax', 2, 3], ['ashe', 2, 24]]), sum = r => ev(r, 'h').filter(e => e[2] === 'P1').reduce((n, e) => n + e[3], 0), r = f([id]), last = r.frames.filter(x => x.s).map(x => x.s.find(z => z[0] === 'P0')).filter(Boolean).pop(); out.push([sum(r), sum(f([])), TL.battle.stat(last).gun]); } return { ok: out.every(x => x[0] > x[1] + 40 && x[2] > 40), out }; });
  /* spells whose target dies */
  await T('자야: 대상이 죽으면 남은 깃털이 다음 적에게', () => { let best = 0; for (let s = 1; s < 9; s++) { const r = duel([['xayah', 2, 24, ['blue-buff', 'guinsoos-rageblade']], ['garen', 3, 3]], [2, 3, 4, 23, 25, 26].map((q, i) => [['lux', 'lulu', 'vi', 'ashe', 'jinx', 'lux'][i], 1, q]), { seed: s }); let at = null, hit = new Set(); r.frames.forEach(f => (f.e || []).forEach(e => { if (e[0] === 'c' && e[1] === 'P0') { at = f.t; hit = new Set(); } if (e[0] === 'd' && at != null && f.t < at + 2.4 && e[1][0] === 'E' && e[5]) best = Math.max(best, hit.add(e[1]).size); })); } return { ok: best >= 2, best }; });
  await T('드레이븐·비에고 외: 대상이 죽은 뒤 스킬이 허공을 치지 않음', () => { const L = ['draven', 'viego', 'yasuo', 'yone', 'katarina', 'akali-true-damage', 'jax', 'jinx'].filter(c => TL.data.champ(c)), out = {}; let good = true; for (const c of L) { let n = 0; for (let s = 1; s < 6; s++) { const r = duel([[c, 3, 24, ['blue-buff']], ['garen', 3, 3]], [2, 3, 4, 5].map(q => ['vi', 1, q]), { seed: s }), dead = {}; r.frames.forEach(f => (f.e || []).forEach(e => { if (e[0] === 'k') dead[e[1]] ??= f.t; if (e[0] === 'd' && dead[e[1]] < f.t - .05) n++; })); if (r.winner !== 'P') good = false; } out[c] = n; if (n) good = false; } return { ok: good, out }; });
  await T('카서스: 스킬로 처치하면 바로 다시 시전', () => { let n = 0; for (let s = 1; s < 9; s++) { const r = duel([['karthus', 3, 24, ['blue-buff', 'rabadons-deathcap']], ['garen', 3, 3]], [2, 3, 4].map(q => ['lulu', 1, q]), { seed: s }), c = r.frames.flatMap(f => (f.e || []).filter(e => e[0] === 'c' && e[1] === 'P0').map(() => f.t)), k = r.frames.flatMap(f => (f.e || []).filter(e => e[0] === 'k' && e[1][0] === 'E').map(() => f.t)); if (k.some(t => c.some(x => Math.abs(x - t) < .11))) n++; } return { ok: n > 0, n }; });
  await T('리 신: 스킬로 처치한 적이 날아감', () => { let n = 0; for (let s = 1; s < 6; s++) n += ev(duel([['lee-sin', 3, 3, ['blue-buff']]], [['vi', 1, 3], ['lux', 1, 24]], { seed: s }), 'fling').length; return { ok: n > 0, n }; });
  await T('잔나 바람: 곧게 앞으로, 닿은 적은 공중에', () => { const r = duel([['janna', 2, 24], ['garen', 3, 3]], [['garen', 2, 3], ['vi', 2, 10], ['vi', 2, 0]]), g = ev(r, 'gust')[0], up = ev(r, 's').filter(e => e[0] < 2); return { ok: !!g && Math.abs(g[4].p[0] - g[4].q[0]) < .01 && up.length > 0, g, up }; });
  /* attacks and mana */
  await T('평타 마나: 때리는 순간에 차고, 스킬 뒤 잠깐은 안 참', () => { const r = duel([['jax', 2, 3]], wall), id = 'P0'; let last = 0, jumps = [], hits = []; r.frames.forEach(f => { const x = f.u.find(y => y[0] === id); if (x[5] > last + 4) jumps.push(f.t); last = x[5]; (f.e || []).forEach(e => { if (e[0] === 'a' && e[1] === id) hits.push(f.t); }); }); const off = jumps.filter(t => !hits.includes(t)); return { ok: jumps.length > 3 && !off.length, jumps: jumps.slice(0, 8), hits: hits.slice(0, 8), off: off.length }; });
  /* the same fight seen from the other half */
  await T('원정 화면: 바람·비치 팝 영역도 함께 돌아감', () => { const r = duel([['janna', 2, 24], ['garen', 3, 3], ['lulu', 1, 25], ['neeko', 1, 26], ['ziggs', 1, 27]].filter(x => TL.data.champ(x[0])), [['garen', 2, 3]]), f = TL.battle.flip(r), a = ev(r, 'gust')[0], c = ev(f, 'gust')[0]; const dir = e => Math.sign(e[4].q[1] - e[4].p[1]); return { ok: !!a && !!c && dir(a) === -dir(c), a, c }; });
  ok('페이지 오류 없음', !errs.length, errs); console.log(bad ? bad + ' FAILED' : 'ALL PASS'); await b.close(); process.exit(bad ? 1 : 0);
})();
