// Champions that change form: Sona's bands (Producer) and Seraphine's stages (Indie). Usage: node tests/forms.js [screenshot dir]; the 3D part needs the internet.
require('./still');
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  let fail = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };
  const shots = process.argv[2], b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const root = path.resolve(__dirname, '..'), types = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', svg: 'image/svg+xml', json: 'application/json' };
  const srv = require('http').createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); require('fs').readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': types[f.split('.').pop()] || 'application/octet-stream' }); r.end(d); }); });
  const shot = n => shots && p.screenshot({ path: `${shots}/${n}.png` });
  try {
    await new Promise(r => srv.listen(0, r)); await p.goto(`http://localhost:${srv.address().port}/index.html`); await p.waitForTimeout(300);
    await p.evaluate(() => { TL.state.sim = null; TL.go('sim'); }); await p.evaluate(() => { TL.still = true; }); await p.click('#ngStart');
    const set = (board, bench, more = {}) => p.evaluate(([board, bench, more]) => { const s = TL.state.sim; Object.assign(s, { phase: 'planning', stage: 5, round: 3, level: 10, gold: 200, hp: 90, choices: [], bandPick: null }, more); s.shop = s.shop.map(() => null);
      s.board = board.map((u, i) => ({ id: 'b' + i, star: 1, items: [], ...u })); s.bench = s.bench.map((_, i) => bench[i] ? { id: 'h' + i, star: 1, items: [], ...bench[i] } : null); TL.save(); TL.views.sim.render(); }, [board, bench, more]);
    const st = fn => p.evaluate(fn);
    // Sona
    await set([{ champ: 'ahri', pos: 24 }, { champ: 'evelynn', pos: 25 }], [{ champ: 'sona' }]);
    ok(await p.locator('#sBandPick').count() === 0, 'no band panel while Sona is on the bench');
    await st(() => TL.views.sim._api.moveUnit('h0', { zone: 'board', pos: 10 }));
    ok(await p.locator('#sBandPick .band-card').count() === 5, 'placing Sona opens the choice of five bands'); await p.waitForTimeout(shots ? 5000 : 0); await shot('band');
    await p.click('[data-band="sona-k-da"]');
    await p.waitForTimeout(400);
    ok(await st(() => TL.state.sim.board.some(u => u.champ === 'sona-k-da')) && await p.locator('#sBandPick').count() === 0, 'the band is taken');
    const pics = await st(() => ['sona', 'sona-heartsteel', 'sona-ionic-spark', 'sona-k-da', 'sona-pentakill', 'sona-true-damage', 'seraphine', 'seraphine-rising-star', 'seraphine-superstar'].map(id => [TL.img.champ(id), TL.img.champSplash(id), JSON.stringify(TL.cdragonModel(id))]));
    ok([0, 1, 2].every(k => new Set(pics.map(x => x[k])).size === 9), 'every form has its own portrait, splash and model');
    await st(() => TL.views.sim._api.moveUnit('h0', { zone: 'bench', slot: 0 })); await st(() => TL.views.sim._api.moveUnit('h0', { zone: 'board', pos: 10 }));
    ok(await p.locator('#sBandPick .band-card.on').count() === 1, 'placing her again offers the choice again'); await p.click('#sBandPick .band-card.on'); await p.waitForTimeout(400);
    ok(await st(() => TL.state.sim.board.some(u => u.champ === 'sona-k-da')), 'keeping the band');
    await set([{ champ: 'sona-pentakill', pos: 10 }], [{ champ: 'sona' }], { unlocked: { sona: true } });
    await st(() => { TL.state.sim.shop[0] = 'sona'; TL.views.sim._api.buy(0); });
    ok(await st(() => TL.state.sim.board.length === 1 && TL.state.sim.board[0].champ === 'sona-pentakill' && TL.state.sim.board[0].star === 2 && !TL.state.sim.bench.some(Boolean)), 'plain copies merge into the banded Sona and keep the band');
    ok(await st(() => TL.engine.traits([{ champ: 'sona-k-da', star: 1 }, { champ: 'sona-pentakill', star: 1 }], {}).find(t => t.name === 'Collab').count) === 1, 'two Sonas count once for a shared trait');
    // Seraphine
    await set([{ champ: 'seraphine', pos: 24, star: 1 }], [], { cons: { lesser: 0 } }); await st(() => { TL.state.sim.trk.threeStars = 0; });
    const list = ['garen', 'ashe', 'jinx', 'jax']; const seen = [];
    for (const id of list) { const r = await p.evaluate(id => { const s = TL.state.sim; const g = s.gold, c = TL.data.champ(id).cost; s.bench = s.bench.map((_, k) => k < 4 ? { id: 'x' + k + id, champ: id, star: k < 2 ? 2 : 1, items: [] } : null); s.shop[0] = id; TL.views.sim._api.buy(0); return { form: s.board[0].champ, n: s.trk.threeStars, lesser: s.cons.lesser, gain: s.gold - g + c, choice: (s.anvils || []).length }; }, id); seen.push(r); }
    ok(seen.map(x => x.form).join() === 'seraphine-rising-star,seraphine-rising-star,seraphine-rising-star,seraphine-superstar', 'Indie → Rising Star at the 1st 3-star, Superstar at the 4th: ' + JSON.stringify(seen));
    ok(seen[0].lesser === 1 && seen[2].lesser === 1 && seen[3].gain === 5 && seen[3].choice === 1 && seen[2].choice === 0, 'rewards: duplicator, then anvil and 5 gold');
    for (let i = 0; shots && i < 40 && !(await p.locator('.tft-unlock-label', { hasText: '변신' }).count()); i++) await p.waitForTimeout(400); await p.waitForTimeout(shots ? 900 : 0); await shot('transform');
    await st(() => { const s = TL.state.sim; s.anvils = []; s.bench = s.bench.map((_, k) => k ? null : { id: 'n1', champ: 'seraphine', star: 1, items: [] }); s.unlocked.seraphine = true; s.shop[0] = 'seraphine'; TL.views.sim._api.buy(0); });
    ok(await st(() => TL.state.sim.board[0].champ === 'seraphine-superstar' && TL.state.sim.board[0].star === 2), 'copies bought later merge with the transformed Seraphine');
    // Random champions (rewards, encounters): never a form of a champion that has to be unlocked
    const TL_LOCKED = new Set(await st(() => TL.data.champs().filter(c => c.unlock || c.formOf).map(c => c.id)));
    const given = await st(() => { const s = TL.state.sim, got = new Set(); s.unlocked = {}; for (const kind of [2, 7]) for (let i = 0; i < 150; i++) { got.add(TL.views.sim._api.randChamp(kind)?.id); } return [...got].filter(Boolean); });
    ok(given.length > 5 && !given.some(id => TL_LOCKED.has(id)), 'random champions are never locked ones or their other forms: ' + given.length);
    // 3D
    if (process.argv[3] !== 'offline') {
      await set([['sona-heartsteel', 8], ['sona-ionic-spark', 9], ['sona-k-da', 10], ['sona-pentakill', 11], ['sona-true-damage', 12], ['sona', 22], ['seraphine', 23], ['seraphine-rising-star', 24], ['seraphine-superstar', 25]].map(([champ, pos]) => ({ champ, pos })), []);
      await p.waitForFunction(() => document.querySelectorAll('#view-sim .is3d:not([data-tac])').length >= 9, null, { timeout: 45000 }).catch(() => {});
      const n = await p.locator('#view-sim .is3d:not([data-tac])').count(); ok(n === 9, `all nine forms stand on the board in 3D (${n})`); await p.waitForTimeout(shots ? 4000 : 0); await shot('board3d');
      if (shots) { await st(() => { const s = TL.state.sim; s.board.forEach((u, i) => { u.pos = [3, 2, 4, 1, 5, 10, 9, 11, 8][i]; }); s.combatMode = 'battle'; TL.views.sim._api.fight(); }); await p.waitForTimeout(5000); await shot('fight'); }
    }
    ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  } catch (e) { console.log(e.message.slice(0, 600)); fail++; }
  await b.close(); process.exit(fail ? 1 : 0);
})();
