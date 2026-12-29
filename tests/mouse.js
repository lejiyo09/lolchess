// The mouse as in the original: left drags, right looks at a champion or walks. The player's name in the game. Usage: node tests/mouse.js
require('./still');
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; p.on('pageerror', e => errs.push(e.message)); let bad = 0;
  const ok = (n, c, i) => { if (!c) bad++; console.log((c ? 'PASS  ' : 'FAIL  ') + n + (c ? '' : '  — ' + JSON.stringify(i))); }, S = (f, a) => p.evaluate(f, a);
  await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.waitForTimeout(400);
  await S(() => { Object.assign(TL.state.settings, { battle3d: false, mpName: '바꾼닉' }); TL.state.sim = null; TL.go('sim'); }); await p.waitForTimeout(150); await p.evaluate(() => { TL.still = true; }); await p.click('#ngStart'); await p.waitForTimeout(150);
  await S(() => { const s = TL.state.sim; Object.assign(s, { stage: 3, round: 2, phase: 'planning', level: 6, gold: 20, items: [], choices: [], objs: [], orbs: [], board: [{ id: 'A', champ: 'garen', star: 2, items: [], pos: 3 }, { id: 'B', champ: 'jinx', star: 2, items: [], pos: 24 }], bench: [{ id: 'C', champ: 'lux', star: 1, items: [] }, ...Array(8).fill(null)] }); s.bots.forEach(b => { b.level = 6; b.gold = 50; TL.views.sim._api.botTurn(b); }); TL.views.sim.render(); });
  const mid = (q, k = .5) => S(([q, k]) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height * k]; }, [q, k]), open = () => S(() => document.querySelector('#sSel .uc') ? 1 : 0), to = () => S(() => (TL.ingame.TAC.me.to || TL.ingame.TAC.me.at).join());
  const click = async (q, button = 'left', k) => { await p.mouse.click(...await mid(q, k), { button }); await p.waitForTimeout(120); };
  ok('이름표에 바뀐 닉네임', await S(() => document.querySelector('.ig-tacs [data-tac=me]').textContent.includes('바꾼닉') && !document.querySelector('.ig-tacs').textContent.includes('나\n')), await S(() => document.querySelector('.ig-tacs').textContent));
  await S(() => { TL.state.sim.mp = null; TL.online.state.me = { name: '계정이름', tag: '1' }; TL.views.sim.render(); }); ok('로그인했으면 계정 닉네임', await S(() => document.querySelector('.ig-tacs [data-tac=me]').textContent.includes('계정이름') && TL.myName() === '계정이름')); await S(() => { TL.online.state.me = null; });
  const settled = () => p.waitForFunction(() => { const a = TL.ingame.TAC.me, now = String(a.at), same = window.__at === now; window.__at = now; return same && !a.to && !TL.ingame.onTrip(); }, null, { timeout: 15000, polling: 200 }); // the tactician walks in from the portal at the start of a game, and to the other arena at the start of a fight
  await settled(); const t0 = await to(); await click('#sBoard [data-uid=A]'); ok('왼쪽 클릭으로는 정보창이 열리지 않음', !await open());
  await click('#sBoard [data-uid=A]', 'right'); ok('오른쪽 클릭: 정보창, 전략가는 그대로', await open() && t0 === await to(), [t0, await to()]);
  await click('#sBoard [data-uid=A]'); ok('왼쪽 클릭으로 닫힘', !await open());
  await click('#sBench [data-uid=C]', 'right'); ok('대기석도 오른쪽 클릭', await open()); await click('#sBoard [data-pos="14"]'); ok('빈 바닥 왼쪽 클릭으로 닫힘, 전략가는 그대로', !await open() && t0 === await to());
  await click('#sBoard [data-pos="17"]', 'right'); ok('바닥 오른쪽 클릭: 전략가 이동', t0 !== await to());
  await S(() => { const n = document.querySelector('#sBoard [data-uid=A]'); n.dispatchEvent(new PointerEvent('click', { bubbles: true, pointerType: 'touch' })); }); ok('터치는 그대로 눌러서 정보창', await open()); await click('#sBoard [data-pos="14"]');
  { const [x, y] = await mid('#sBoard [data-uid=A]'), [X, Y] = await mid('#sBoard [data-pos="10"]'); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 20, y + 10, { steps: 4 }); await p.mouse.move(X, Y, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(100); ok('왼쪽 끌기로 이동', await S(() => TL.state.sim.board.find(u => u.id === 'A').pos === 10), await S(() => TL.state.sim.board)); }
  await S(() => TL.views.sim._api.startBattle()); await p.waitForTimeout(1500); await settled();
  const f = await S(() => { const n = [...document.querySelectorAll('#sArena .ar-u:not(.dead)')].map(n => n.getBoundingClientRect()).filter(r => r.width)[0]; return n && [n.x + n.width / 2, n.y + n.height * .4]; }); ok('전투 화면', !!f); if (f) {
    await p.mouse.click(...f); await p.waitForTimeout(120); ok('전투 중 왼쪽 클릭: 안 열림', !await open());
    const t1 = await to(); const g = await S(() => { const r = [...document.querySelectorAll('#sArena .ar-u:not(.dead)')].map(n => n.getBoundingClientRect()).filter(r => r.width)[0]; return [r.x + r.width / 2, r.y + r.height * .4]; }); await p.mouse.click(...g, { button: 'right' }); await p.waitForTimeout(120); ok('전투 중 오른쪽 클릭: 정보창', await open() && t1 === await to()); }
  ok('페이지 오류 없음', !errs.length, errs.slice(0, 3)); console.log(bad ? bad + ' failed' : 'ALL PASS'); await b.close(); process.exit(bad ? 1 : 0);
})();
