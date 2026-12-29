// The player list tells what the rivals do (a star-up, a level, a streak of five and more); the search of the little legends keeps the field while typing.
require('./still');
const { chromium } = require('playwright'); const path = require('path');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } }, J = JSON.stringify;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.waitForFunction(() => window.TL?.state && TL.views?.sim);
  await p.evaluate(() => { const A = TL.views.sim._api; A.newGame({ combatMode: 'battle', scenario: { stage: 3, round: 2, hp: 90, gold: 50, level: 5, xp: 0, streak: 0 } }); TL.still = true; const s = TL.state.sim; Object.assign(s, { choices: [], augOffer: [], phase: 'planning', opened: true }); s.bots.forEach(x => { x.streak = 0; }); TL.go('sim'); A.render(); });
  const seen = () => p.evaluate(() => [...document.querySelectorAll('.hp-note')].map(n => [n.closest('[data-scout]')?.dataset.scout ?? 'me', n.textContent.replace(/\s+/g, ' ').trim()]).sort());
  await p.waitForTimeout(500); ok(!(await seen()).length, 'nothing is told while nothing happens');
  await p.evaluate(() => { const s = TL.state.sim, B = s.bots, u = B[0].units[0]; B[0].units.push({ ...u, id: 'zz', champ: 'gragas', star: 3, items: [] }); B[1].level++; B[2].streak = 6; B[3].units.push({ ...u, id: 'zy', champ: 'lillia', star: 1, items: [] }); const own = s.board[0] || (s.board[0] = { id: 'me1', champ: 'gragas', items: [], pos: 3 }); own.star = 3; TL.views.sim._api.render(); });
  await p.waitForFunction(() => document.querySelectorAll('.hp-note').length >= 3, null, { timeout: 5000 }).catch(() => {}); const r = await seen(), lv = await p.evaluate(() => TL.state.sim.bots[1].level);
  ok(r.length === 3 && r.map(x => x[0]).join() === '0,1,2' && r[1][1].includes(lv + '레벨') && r[2][1].includes('6'), 'a three-star, a level and a streak are told, a new one-star and what the player does are not ' + J(r));
  await p.evaluate(() => TL.views.sim._api.render()); ok((await seen()).length === 3, 'a new drawing of the view keeps them');
  await p.waitForFunction(() => !document.querySelector('.hp-note'), null, { timeout: 9000 }).catch(() => {}); ok(!(await seen()).length, 'they go by themselves');
  const names = await p.evaluate(() => { TL.go('loadout'); return !!document.querySelector('#loQ'); }).catch(() => false);
  if (!names) await p.evaluate(() => { TL.go('home'); [...document.querySelectorAll('[data-go],button')].find(x => /전략가|꾸미기|로드아웃/.test(x.textContent + (x.title || '') + (x.getAttribute('aria-label') || '')))?.click(); });
  ok(await p.evaluate(() => !!document.querySelector('#loQ')), 'the page of the little legends has a search');
  await p.click('#loQ'); const all = await p.evaluate(() => { window.FIELD = document.querySelector('#loQ'); return document.querySelectorAll('.lo-list [data-tac]').length; }); for (const c of '강도') await p.keyboard.type(c, { delay: 40 });
  const q = await p.evaluate(() => ({ same: FIELD === document.querySelector('#loQ') && document.activeElement === FIELD, v: FIELD.value, n: [...document.querySelectorAll('.lo-list [data-tac]')].map(x => x.title || x.textContent.trim()) }));
  ok(q.same && q.v === '강도' && q.n.length === 1 && all === 1, 'two syllables in a row: the field stays, only the found ones are listed ' + J([all, q.n.length, q.n.slice(0, 4)]));
  await p.keyboard.type('x'); ok(await p.evaluate(() => FIELD === document.activeElement && FIELD.value === '강도x' && !document.querySelector('.lo-list [data-tac]')), 'a word nobody has finds nobody');
  ok(!errs.length, 'no page errors ' + errs.join()); await b.close(); console.log(`notices: ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('✗', e.message); process.exit(1); });
