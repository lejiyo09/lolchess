/* 증강 선택 창: 카드마다 따로 새로고침, 숨기기·보기, 선택. node tests/choose.js */
require('./still');
const { chromium } = require('playwright'), path = require('path');
(async () => {
  let bad = 0; const ok = (c, m) => { console.log(`  ${c ? '✓' : '✗'} ${m}`); if (!c) bad++; };
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1600, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.waitForFunction(() => window.TL?.state && TL.views?.sim);
  await p.evaluate(() => { TL.state.sim = null; TL.go('sim'); }); await p.evaluate(() => { TL.still = true; }); await p.click('#ngStart');
  const offer = () => p.evaluate(() => TL.state.sim.augOffer.slice());
  await p.evaluate(() => { const s = TL.state.sim; s.phase = 'augment'; s.stage = 3; s.round = 2; s.augRerollsMax = 1; TL.views.sim._api.genAugOffer('Gold'); TL.views.sim.render(); });
  const a = await offer(); ok(a.length === 3 && await p.locator('.choose .ch-re:enabled').count() === 3, 'three cards, each with its own reroll');
  await p.click('[data-augre="1"]'); const c = await offer();
  ok(c[0] === a[0] && c[2] === a[2] && c[1] !== a[1], 'a reroll changes only its own card');
  ok(await p.locator('.choose .ch-re:enabled').count() === 2 && await p.locator('[data-augre="1"]').isDisabled(), 'that card has no reroll left');
  await p.click('#sChooseHide'); ok(!await p.locator('.ch-row').isVisible(), 'hide'); await p.click('#sChooseHide'); ok(await p.locator('.ch-row').isVisible(), 'show');
  await p.click(`[data-aug="${c[1]}"]`); ok(await p.evaluate(id => TL.state.sim.augments.some(x => x.id === id) && TL.state.sim.phase !== 'augment', c[1]), 'the card is taken');
  ok(!errs.length, 'no page errors ' + errs.join()); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('✗', e.message); process.exit(1); });
