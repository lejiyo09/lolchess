/* 타이머 막대 · 팀 플래너 · 설정 창 · 특성 소품과 이펙트. node tests/windows.js */
const { chromium } = require('playwright'), path = require('path');
(async () => {
  let bad = 0; const ok = (c, m) => { console.log(`  ${c ? '✓' : '✗'} ${m}`); if (!c) bad++; };
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1600, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(/^https?:/, r => r.abort());
  await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.waitForFunction(() => window.TL?.state && TL.views?.sim);
  await p.evaluate(() => { TL.state.sim = null; TL.go('sim'); }); await p.click('#ngStart');
  const board = (traits, level = 10) => p.evaluate(([traits, level]) => {
    const s = TL.state.sim, seen = new Set(), L = traits.flatMap(([t, n]) => TL.data.champs().filter(c => c.traits.includes(t) && !c.formOf && c.cost < 6).slice(0, n)).filter(c => !seen.has(c.id) && seen.add(c.id));
    Object.assign(s, { phase: 'planning', stage: 4, round: 2, level, combatMode: 'battle', choices: [], pendingBattle: null, board: L.map((c, i) => ({ id: 'z' + i, champ: c.id, star: 2, items: [], pos: (i * 5) % 28 })) }); TL.state.settings.battle3d = false; TL.views.sim.render();
  }, [traits, level]);
  const count = q => p.locator(q).count(), S = f => p.evaluate(f);

  await board([['Hyperpop', 4], ['Ionic Spark', 3], ['True Damage', 3]]);
  await p.waitForTimeout(400); const w = () => S(() => +getComputedStyle(document.querySelector('#rBar')).transform.match(/[\d.]+/)[0]), at = []; for (let i = 0; i < 6; i++) { at.push(await w()); await p.waitForTimeout(40); }
  ok(at.every((x, i) => !i || x < at[i - 1]), 'the timer bar shrinks between ticks, not in steps ' + at.join(' '));
  await S(() => TL.views.sim.render()); const again = await w(); ok(again < at[5] && at[5] - again < 0.03, 'redrawing the page does not make it jump');

  ok(await count('.ig-home .fx-device') === 1 && await count('.ig-home .fx-table') === 1 && await count('.ig-home .fx-pad') === 1 && await count('.fx-fan') === 5, 'Hyperpop device, record player, star stage with fans');
  await S(() => { const s = TL.state.sim; s.timerOn = false; TL.views.sim.render(); TL.views.sim._api.fight(); }); await p.$eval('[data-sp=skip]', e => e.click()); ok(await count('#sArena .fx-device') === 1, 'the props stay during the fight');
  await S(() => TL.views.sim._api.finishBattle()); ok(await count('.ar-gather') === 1, 'Hype flies into the device after the fight'); await p.waitForTimeout(3800);
  const [txt, hype] = await S(() => [document.querySelector('.ig-home [data-hype]').textContent, (t => t.hype)(Object.values(TL.state.sim).find(x => x && x.hype != null) || {})]); ok(hype > 0 && txt.startsWith(hype + ' / ') && await count('.ar-gather') === 0, 'the counter ends on ' + txt);

  await board([['True Damage', 3]]); await S(() => { TL.state.sim.gold = 34; TL.state.sim.tdSide = 'A'; TL.state.sim.level = 5; delete TL.state.sim.unlocked.yasuo; TL.views.sim.render(); }); ok(await count('.ig-gold') === 3, 'one treasure per 10 gold');
  const row = '.ht[data-trait="True Damage"]'; await p.hover(row); ok(await count('.tr-tip:not(.hide)') === 0, 'pointing at a trait opens nothing'); await p.click(row); ok(await count('.tr-tip:not(.hide)') === 1, 'a click opens its panel');
  await p.hover('.tr-tip [data-cid=yasuo]'); const box = await p.textContent('.cs-tip:not(.hide)'); ok(/야스오/.test(box) && /공격력 전사/.test(box) && /학살자/.test(box) && /7레벨/.test(box) && /\/6/.test(box), 'champion box: role, traits, unlock condition, progress');
  await p.click('.tr-flip'); ok(await S(() => TL.state.sim.tdSide) === 'B' && /B면: 패배/.test(await p.textContent('.tr-tip')), 'the record is flipped in the panel'); await p.click(row); ok(await count('.tr-tip:not(.hide)') === 0, 'a second click closes it');

  await board([['Pentakill', 4], ['Disco', 1]]); ok(await count('.ig-home .fx-lava') >= 3 && await count('.fx-device') === 0, 'lava under Pentakill units only');
  const fx = await S(() => { // both effects on a bare field, without waiting for a fight to reach them
    const f = document.createElement('div'); f.className = 'ar-field'; const v = TL.arena.view(false); f.innerHTML = v.hexes(); document.body.append(f); const t = TL.traitFx.battle(f, v, { units: [] });
    t.on(['x', 'omb']); t.frame({ u: [], b: [['n', 3, 3]] }); const r = [f.querySelectorAll('.fx-disco polygon').length, f.querySelectorAll('.fx-band').length, !!f.querySelector('.fx-ball:not([hidden])')]; t.frame({ u: [] }); r.push(!!f.querySelector('.fx-ball[hidden]')); f.remove(); return r; });
  ok(fx.join() === '100,2,true,true', 'dance floor, ring of notes, mirror ball ' + fx);

  await p.click('#sTarget'); ok(/내 팀/.test(await p.textContent('.mt h3')) && /첫 팀을 생성해 보세요!/.test(await p.textContent('.mt-list')) && await count('.mt-tools .pl-btn') === 3, 'my teams, none yet');
  await p.click('[data-mt-new]'); ok(await count('.pl-u') > 50, 'Team Planner'); ok(await S(() => TL.state.teams.list.length) === 0, 'an empty new team is not saved'); const pick = await p.locator('.pl-u').nth(3).getAttribute('data-tp-pick');
  await p.click(`[data-tp-pick="${pick}"]`); ok(await count('.pl-card:not(.none)') === 1 && await count('.pl-u.on') === 1 && await count('.pl-syn button') > 0, 'a champion joins the team with its traits');
  const all = await count('.pl-u'); await p.locator('.pl-syn button').first().click(); ok(await count('.pl-u') < all, 'a trait hex filters the list'); await p.locator('.pl-syn button').first().click(); ok(await count('.pl-u') === all, 'and again shows all');
  await p.click('[data-tp-snapshot]'); ok(await count('.pl-card:not(.none)') >= 4, 'current board'); await p.click('[data-tp-show]'); ok(await S(() => TL.state.teams.active) === null, 'marks in the shop can be turned off');
  await p.click('[data-tp-undo]'); ok(await count('.pl-card:not(.none)') === 1, 'undo');
  ok(/팀 구성/.test(await p.textContent('.pl h3')) && (await p.textContent('.pl-foot')).replace(/\s/g, '') === '지우기스냅샷되돌리기', 'names as in the game');
  await p.fill('#tpName', '시험 팀'); await p.locator('#tpName').blur(); await p.click('[data-tp-list]'); ok(await count('.mt-row') === 1 && await count('.mt-u:not(.none)') === 1 && await count('.mt-u.none') === 9 && await p.textContent('.mt-row b') === '시험 팀', 'back to my teams: the team is saved');
  await p.click('[data-mt-snapshot]'); ok(await count('.pl-card:not(.none)') >= 4, 'snapshot makes a new team of the board'); await p.click('[data-tp-list]'); ok(await count('.mt-row') === 2 && /새 팀/.test(await p.textContent('.mt-row')), 'last viewed first');
  await p.locator('[data-mt-on]').nth(0).click(); await p.locator('[data-mt-on]').nth(1).click(); ok(await count('.mt .pl-tog.on') === 1, 'one team at a time is marked in the shop');
  await p.selectOption('[data-mt-sort]', 'name'); ok(await p.locator('.mt-row b').first().textContent() === '새 팀', 'sorted by name'); const code = await S(() => TL.planner.encode(TL.state.teams.list[0].champs).code);
  await p.evaluate(c => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: async () => window.__clip, writeText: async v => { window.__clip = v; } } }); window.__clip = 'x' + c; }, code); await p.click('[data-mt-paste]'); await p.waitForSelector('.pl-cards'); await p.click('[data-tp-list]'); ok(await count('.mt-row') === 3, 'a team code from the clipboard');
  await S(() => { window.__clip = 'nothing'; }); await p.click('[data-mt-paste]'); await p.waitForTimeout(150); ok(await count('.mt-row') === 3 && /인식하지 못했습니다/.test(await p.textContent('#toasts')), 'a wrong code is refused');
  await p.locator('[data-mt-menu]').first().click(); await p.click('.mt-menu [data-del]'); ok(/팀을 삭제하시겠습니까\?/.test(await p.textContent('.mt-ask')), 'asks before deleting'); await p.click('.mt-ask [data-yes]'); ok(await count('.mt-row') === 2, 'deleted');
  await p.locator('[data-mt-open]').first().click({ position: { x: 700, y: 10 } });
  await p.click('[data-tp-clear]'); ok(await count('.pl-card.none') === 10, 'clear');  await p.click('.pl .win-x'); ok(!await p.locator('.pl').isVisible(), 'close'); await p.click('#sTarget'); ok(await count('.pl-cards') === 1, 'opens where it was left'); await p.click('.pl .win-x'); ok(await S(() => JSON.parse(JSON.stringify(TL.state)).teams.list.length) === 2, 'teams are part of the saved state');

  await p.click('#sGear'); ok(await count('.stg nav button') === 3 && await count('.modal.settings-modal') === 1, 'settings'); await p.click('[data-st-tab=play]');
  ok(await p.locator('.st-radio label', { hasText: '2×' }).count() === 0, 'no combat speed: fights run at the speed of the game'); await p.locator('.st-radio label', { hasText: '자동 추정' }).click(); ok(await S(() => TL.state.sim.combatMode) === 'auto', 'combat mode');
  await p.click('#sTimer'); ok(await S(() => TL.state.sim.timerOn) === true && await count('#rBar') === 1, 'timer switch'); await p.click('[data-st-tab=general]'); await p.click('#sNew'); ok(!await count('.modal.settings-modal') && await p.locator('#modalFoot button.danger').isVisible(), 'other windows keep their own look');
  await S(() => { TL.closeModal(); const s = TL.state.sim, bd = c => c.map((x, i) => ({ id: 'q' + i, champ: x, star: 2, items: [], pos: 24 + i })); s.phase = 'planning'; s.combatMode = 'battle'; s.stage = 4; s.round = 2; s.level = 8; s.board = bd(['mordekaiser', 'ahri']); s.bench = Array(9).fill(null); s.bots.forEach(b => { b.board = bd(['jinx', 'leona']); }); TL.state.settings.battleSpeed = 1; TL.views.sim.render(); TL.views.sim._api.fight(); });
  ok(await count('#sFightCard') === 1 && await count('.ar-vtop') === 1, 'combat banner and ability layer'); await S(() => document.querySelector('#sRecap').click()); await p.waitForTimeout(1500);
  ok(await count('#sMeter .dm-row') === 2, 'damage panel during combat'); await S(() => document.querySelector('.dm-wide').click()); ok(await count('#sMeter .dm-col') === 2, 'opponent next to it');
  await S(() => { const s = TL.state.sim; s.phase = 'over'; s.placement = 3; s.hp = 0; s.pendingBattle = null; s.bots.slice(2).forEach((b, i) => { b.alive = false; b.last = b.board; b.out = '4-' + (i + 1); }); TL.views.sim.render(); });
  ok(/3위/.test(await p.textContent('.el')) && await count('.ig-end') === 0, 'placement window'); await p.click('#sWatch'); ok(await count('.el') === 0 && await count('#sLeave') === 1, 'watch the rest'); await p.click('#sLeave');
  ok(await count('.ig-end li') === 8 && await count('.ig-end li.p3.me') === 1 && await p.locator('.en-go').isVisible(), 'final standings');
  await S(() => { TL.views.sim._api.newGame({ encounter: 'golden-gala' }); TL.views.sim.render(); });
  ok(await count('.cc-p') === 8 && await count('.cc-host') === 1 && await count('.cc-say') === 1 && await count('.cc-shop') === 0, 'encounter: host on the concert stage, eight players around it, no button to the field');
  await p.click('[data-scout="1"]'); ok(await count('.cc') === 0 && await count('.cc-shop.to-stage') === 1, 'from another field the button leads back'); await p.click('#sGoField'); ok(await count('.cc') === 1 && await count('.cc-shop') === 0, 'to the stage'); await p.click('#sEncGo'); ok(await count('.cc') === 0 && await S(() => TL.state.sim.round) === 2, 'on to 1-2');
  await S(() => { const s = TL.state.sim, C = TL.data.champs().filter(c => c.cost === 2 && !c.formOf).slice(0, 9), I = TL.data.items().filter(i => i.type === 'component'); Object.assign(s, { phase: 'carousel', stage: 2, round: 4, board: [], bench: Array(9).fill(null), carouselOrder: [0, 'me', 1, 2, 3, 4, 5, 6], car: { at: Date.now() - 5500, go: {} }, carousel: C.map((c, i) => ({ champ: c.id, item: I[i % I.length].id })) }); s.carousel[0].takenBy = s.bots[0].name; TL.views.sim.render(); });
  const at0 = await S(() => document.querySelectorAll('.cc-u')[4].style.left); await p.waitForTimeout(500); ok(await count('.cc-u') === 9 && await count('.cc-u.gone') === 1 && at0 !== await S(() => document.querySelectorAll('.cc-u')[4].style.left), 'carousel turns; a taken unit cannot be picked');
  const unitAt = i => p.evaluate(i => { const r = document.querySelectorAll('.cc-u')[i].querySelector('.cc-ring').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, i);
  await S(() => { TL.concert.me.release = 0; document.querySelector('[data-car="4"]').click(); }); await p.waitForTimeout(2500); ok(await S(() => !TL.state.sim.carousel.some(o => o.takenBy === 'me') && !TL.concert.me.to), 'a click takes nothing and sends nobody');
  for (let n = 0; n < 25 && !await S(() => TL.state.sim.carousel.some(o => o.takenBy === 'me')); n++) { const i = await S(() => TL.state.sim.carousel.findIndex(o => !o.takenBy)); await p.mouse.click(...await unitAt(i), { button: 'right' }); await p.waitForTimeout(400); }
  ok(await S(() => { const s = TL.state.sim, o = s.carousel.find(x => x.takenBy === 'me'); return s.phase === 'carousel' && [...s.board, ...s.bench].some(u => u?.champ === o?.champ); }), 'touching a unit takes it, the others go on choosing');
  const far = () => S(() => { const m = TL.concert.me; return Math.hypot(m.at[0] - m.home[0], m.at[1] - m.home[1]); }); await p.waitForTimeout(1500); const stay = await far(), goal = await S(() => { const r = document.querySelector('.cc-field').getBoundingClientRect(); return [r.left + r.width * .5, r.top + r.height * .45]; }); ok(stay > 200, 'afterwards the tactician is not pulled back to the petal ' + stay.toFixed(0));
  const at1 = await S(() => TL.concert.me.at.join()); await p.mouse.click(...goal, { button: 'right' }); await p.waitForTimeout(900); ok(at1 !== await S(() => TL.concert.me.at.join()), 'and walks on freely');
  await p.click('#sGoField'); ok(await count('.cc') === 0 && await count('#sBoard') === 1 && await count('#sGoField.to-stage') === 1, 'the button leads to my own field'); await p.click('#sGoField'); ok(await count('.cc') === 1, 'and back to the stage');
  await p.click('[data-scout="1"]'); ok(await count('.is-scouting [data-tac=me], .ig-scout [data-tac=me]') >= 1 && await count('#sShopPanel') === 0, 'my tactician comes along to another field'); await p.click('#sGoField'); ok(await count('.ig-scout') === 0 && await count('#sBoard') === 1, 'the button leads home from there');
  await S(() => { const s = TL.state.sim; Object.assign(s, { phase: 'planning', stage: 5, round: 2, choices: [] }); s.bots.forEach((b, i) => { b.alive = i < 3; }); TL.views.sim.render(); }); ok(await count('.t4 .t4-n') === 4, 'top four'); await S(() => TL.views.sim.render()); await p.waitForFunction(() => !document.querySelector('.t4'), null, { timeout: 9000 }); ok(await S(() => TL.state.sim.top4) === true, 'shown once');
  const loot = await S(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), Q = q => document.querySelectorAll(q).length; TL.views.sim._api.newGame({ scenario: { stage: 2, round: 2, hp: 90, gold: 10, level: 4, xp: 0, streak: 0 } }); const s = TL.state.sim; Object.assign(s, { choices: [], phase: 'planning', timerOn: false, items: ['b-f-sword'], bench: Array(9).fill(null), orbs: [] }); TL.views.sim.render();
    s.board = []; s.bench.fill(null); s.orbs = [{ id: 't1', k: 'b', at: [1900, 1500], stage: 2, in: [['item', 'b-f-sword'], ['cons', 'dup', 1], ['unit', 1, 2], ['gold', 5]] }]; TL.views.sim.render(); document.querySelector('[data-orb]').click(); while (s.orbs.length) await wait(10); await wait(200);
    const a = { fly: Q('.orb-fly'), empty: Q('.hud-inv .item-wait'), last: document.querySelectorAll('.hud-inv [data-item]')[1].classList.contains('item-wait'), units: Q('#sBench .unit-in'), coins: Q('.orb-coin'), over: Q('.orb-pop img') }; TL.views.sim.render(); a.redraw = Q('.hud-inv .item-wait'); await wait(2300); TL.views.sim.render(); return { ...a, after: Q('.orb-fly,.orb-coin,.orb-pop,.item-in,.unit-in'), gold: s.gold, items: s.items.length };
  });
  ok(loot.fly === 2 && loot.empty === 2 && loot.last && loot.redraw === 2 && loot.units === 2 && loot.coins === 5 && !loot.over && !loot.after && loot.gold === 15 && loot.items === 2, 'an orb: items fly to the inventory, champions stand on the bench, coins fall ' + JSON.stringify(loot));
  ok(!errs.length, 'no page errors ' + errs.join()); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('✗', e.message); process.exit(1); });
