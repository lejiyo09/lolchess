// Rules around items: Gu Feng scrolls, Lucky Item Chests, Emblems of a trait one already has, three-star champions in the shop, the star-up scene.
// Usage: node tests/items_rules.js
require('./still');
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; p.on('pageerror', e => errs.push(e.message)); let bad = 0;
  const ok = (n, c, i = '') => { if (!c) bad++; console.log((c ? 'PASS  ' : 'FAIL  ') + n + (i ? '  — ' + i : '')); };
  await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.waitForTimeout(400);
  const fresh = async () => {
    await p.evaluate(() => { TL.state.sim = null; TL.go('sim'); }); await p.waitForTimeout(150); await p.evaluate(() => { TL.still = true; }); await p.click('#ngStart'); await p.waitForTimeout(150);
    await p.evaluate(() => { const s = TL.state.sim; Object.assign(s, { stage: 4, round: 2, phase: 'planning', level: 9, gold: 80, objs: [], items: [], choices: [], board: [], bench: Array(9).fill(null) }); TL.views.sim.render(); });
  };
  const sim = (f, a) => p.evaluate(f, a), set = async (f, a) => { const r = await p.evaluate(f, a); await p.waitForTimeout(80); return r; };
  await fresh();
  await set(() => { TL.state.sim.board = ['wukong', 'xayah', 'janna', 'lee-sin'].map((c, i) => ({ id: 'g' + i, champ: c, star: 2, items: [], pos: i * 2 })); TL.views.sim.render(); });
  ok('고풍 4: 배치하자마자 두루마리 선택창', (await p.$$('[data-scroll]')).length === 2);
  await p.click('[data-scroll="scrollPrayer"]'); await p.waitForTimeout(120);
  ok('천상의 기도 두루마리가 아이템으로 들어옴', await sim(() => TL.state.sim.items.join()) === 'scroll-of-heavenly-prayer' && !(await p.$('[data-scroll]')));
  ok('고풍이 아닌 챔피언은 장착 불가', await sim(() => !TL.itemsUI.equip({ champ: 'nasus', items: [] }, TL.SCROLL.prayer).ok));
  const pray = await sim(() => {
    const s = TL.state.sim, A = TL.views.sim._api, u = s.board[1]; A.equipFromBench(0, u.id); const worn = u.items.join(), l = () => A.battleBoard(s.board).find(x => x.id === u.id).items[0], a = l(), same = l() === a, seen = new Set();
    for (let r = 1; r < 7; r++) for (let st = 2; st < 7; st++) { s.stage = st; s.round = r; seen.add(l()); }
    s.stage = 4; s.round = 2; return { worn, a, same, n: seen.size, rec: [...seen].every(i => TL.hud.best(TL.data.champ(u.champ).role).includes(i)) };
  });
  ok('기도: 장착되고 전투마다 다른 추천 아이템 (한 라운드 안에서는 같음)', pray.worn === 'scroll-of-heavenly-prayer' && pray.same && pray.n >= 4 && pray.rec, JSON.stringify(pray));
  const beast = await sim(() => {
    const s = TL.state.sim, A = TL.views.sim._api, E = [{ champ: 'nasus', star: 1, items: [], pos: 3 }]; s.hp = 60; s.level = 8; s.xp = 0; s.items = [TL.SCROLL.beast]; A.equipFromBench(0, s.board[0].id); const xp = s.xp;
    const on = TL.battle.run(A.battleBoard(s.board), E, {}), off = TL.battle.run(A.battleBoard(s.board).map(u => ({ ...u, items: [] })), E, {}); return { xp, worn: s.board[0].items.join(), ad: [on.units[0].ad, off.units[0].ad].map(Math.round), beast: !!s.trk.beast };
  });
  // level 10 goes on to 11: the bar counts to 999 and the button buys; without the scroll it is the highest
  const eleven = await sim(() => {
    const s = TL.state.sim, A = TL.views.sim._api, look = () => [document.querySelector('.hs-lv').textContent, document.querySelector('#sXp').disabled], out = {}; s.phase = 'planning'; s.trk.beast = null; s.hp = 60; s.level = 10; s.xp = 0; s.gold = 20; s.board = [{ id: 'z1', champ: 'xayah', star: 1, items: [], pos: 3 }]; s.items = [TL.SCROLL.beast]; A.render(); out.off = look();
    A.equipFromBench(0, 'z1'); A.render(); out.on = look(); s.xp = 996; A.render(); document.querySelector('#sXp').click(); out.at = [s.level, s.gold]; A.render(); out.end = [...look(), document.querySelectorAll('.hs-odds span').length, TL.engine.oddsRow(11)]; return out;
  });
  ok('야수: 10레벨에서 경험치 구매로 11레벨이 열린다', eleven.off[1] && eleven.off[0] === '10레벨최대' && !eleven.on[1] && eleven.on[0] === '10레벨12/999' && eleven.at.join() === '11,16' && eleven.end[1], JSON.stringify(eleven));
  ok('야수: 장착 즉시 체력 20%만큼 XP, 능력치 적용', beast.xp === 12 && beast.beast && beast.ad[0] > beast.ad[1], JSON.stringify(beast));
  const fin = await sim(() => {
    const E = ['nasus', 'garen', 'ashe'].map((champ, i) => ({ id: 'e' + i, champ, star: 3, items: [], pos: 2 + i })), P = no => ['wukong', 'xayah', 'janna', 'lee-sin'].filter(c => c !== no).map((champ, i) => ({ id: 'p' + i, champ, star: 1, items: champ === 'xayah' ? [TL.SCROLL.beast] : [], pos: i * 2 }));
    const go = (level, no) => { const r = TL.battle.run(P(no), E, { pLevel: level }); return [r.winner, r.frames.some(f => (f.e || []).some(e => e[0] === 'v' && e[1] === 'finale'))]; }; return { full: go(11), low: go(9), none: go(11, 'janna') };
  });
  ok('야수: 11레벨에 고풍 넷이면 천상의 힘으로 이기고, 아니면 보통 전투', fin.full[0] === 'P' && fin.full[1] && !fin.low[1] && !fin.none[1], JSON.stringify(fin));
  const book = await p.evaluate(async () => { TL.tour.state().seen = 99; TL.go('tour'); for (let i = 0; i < 80 && !document.querySelector('.tr-book'); i++) await new Promise(r => setTimeout(r, 50)); TL.tour.book('a'); await new Promise(r => setTimeout(r, 200)); const l = [...document.querySelectorAll('.bk-l .au button')]; const out = { n: l.length, none: l.filter(b => !b.querySelector('img')).length, blend: l.filter(b => { const i = b.querySelector('img'); return i && getComputedStyle(i).mixBlendMode !== 'normal'; }).length }; TL.go('sim'); return out; });
  ok('추억 일지: 증강 아이콘이 모두 있고 배경에 묻히지 않음', book.n > 300 && !book.none && !book.blend, JSON.stringify(book));
  // the rest of the scroll of the Beast: XP for a win against a player, 200 at level 10, level 11 at 999, out after two losses in a row
  const rest = await sim(() => {
    const A = TL.views.sim._api, out = {}, play = winner => { const s = TL.state.sim; if (!s || s.over) return; s.phase = 'planning'; s.pendingBattle = null; s.stage = 4; s.round = 2; s.hp = 100; s.items = []; A.startBattle(); const pb = s.pendingBattle; if (!pb || pb.kind === 'pve') return out.bad = pb && pb.kind; pb.winner = winner; A.finishBattle(); };
    const L = () => TL.state.sim.log.concat(TL.state.sim.logs || []).map(x => JSON.stringify(x)).join(), n = () => (L().match(/승리 → XP \+4\b/g) || []).length, m = () => (L().match(/승리 → XP \+200/g) || []).length;
    const s = TL.state.sim; s.level = 8; s.xp = 0; let k = n(); play('P'); out.win4 = n() - k; s.level = 10; s.xp = 0; k = m(); play('P'); out.win200 = m() - k; out.xp10 = s.xp; s.level = 10; s.xp = 800; play('P'); out.lv = s.level;
    play('E'); out.row1 = s.trk.beast.lossRow; play('P'); out.row0 = s.trk.beast.lossRow; play('E'); out.alive = s.hp > 0; play('E'); out.dead = s.hp <= 0; return out;
  });
  ok('야수: 승리 XP 4, 10레벨 200, 999로 11레벨, 이기면 연패 초기화, 2연패 탈락', rest.win4 === 1 && rest.win200 === 1 && rest.xp10 >= 200 && rest.lv === 11 && rest.row1 === 1 && rest.row0 === 0 && rest.alive && rest.dead, JSON.stringify(rest));

  await fresh();
  const chest = await set(() => { const s = TL.state.sim, A = TL.views.sim._api; s.board = [{ id: 'j', champ: 'jinx', star: 2, items: [], pos: 24 }]; s.cons.lucky = 1; s.cons.luckyRadiant = 1; A.useCons('lucky', 'j'); return { left: s.cons.lucky, o: s.choices[0]?.options || [], best: TL.hud.best(TL.data.champ('jinx').role) }; });
  ok('행운의 아이템 상자: 그 챔피언의 추천 아이템 4개', chest.left === 0 && chest.o.length === 4 && chest.o.every(i => chest.best.includes(i)), JSON.stringify(chest.o));
  ok('무기고 창이 뜸', (await p.$$('[data-pickc]')).length === 4); await p.click('[data-pickc]'); await p.waitForTimeout(350);
  ok('고른 아이템이 창고에', await sim(() => TL.state.sim.items.length === 1 && !TL.state.sim.choices.length));
  const rad = await set(() => { const s = TL.state.sim; TL.views.sim._api.useCons('luckyRadiant', 'j'); const o = s.choices[0].options; s.choices = []; return o; });
  ok('찬란한 상자: 찬란한 아이템', rad.length === 4 && rad.every(i => i.startsWith('radiant-')), rad.join());
  ok('상자는 무작위 찬란한 아이템으로 나오지 않음', await sim(() => !TL.views.sim._api.itemPool('radiant').some(i => /chest/.test(i.id))));

  const em = await sim(() => {
    const out = [];
    TL.data.champs().filter(c => c.cost <= 5).forEach(c => TL.data.items().filter(i => i.type === 'emblem').forEach(e => { const own = c.traits.includes(e.grantsTrait);
      if (TL.itemsUI.equip({ champ: c.id, items: [] }, e.id).ok === own) out.push(c.id + '/' + e.id);
      if (e.recipe?.length === 2 && TL.itemsUI.equip({ champ: c.id, items: [e.recipe[0]] }, e.recipe[1]).ok === own) out.push(c.id + '+' + e.id); }));
    return out;
  });
  ok('이미 가진 특성의 상징은 완성품도 재료 조합도 장착 불가', !em.length, em.slice(0, 4).join());

  await fresh();
  const shop = await sim(() => {
    const s = TL.state.sim, A = TL.views.sim._api, c = TL.data.champs().filter(x => x.cost === 1 && !x.unlock)[0].id, n = () => { let k = 0; for (let i = 0; i < 400; i++) { A.refreshShop(); k += s.shop.filter(x => x === c).length; } return k; };
    s.level = 4; const before = n(); s.board = [{ id: 'z', champ: c, star: 3, items: [], pos: 3 }]; return { c, before, after: n() };
  });
  ok('3성을 만든 챔피언은 상점에 안 나옴', shop.before > 20 && shop.after === 0, JSON.stringify(shop));
  for (const star of [2, 3]) {
    await fresh();
    await set(n => { const s = TL.state.sim; s.bench[0] = { id: 'a', champ: 'nasus', star: n, items: [] }; s.board = [{ id: 'b', champ: 'nasus', star: n, items: [], pos: 10 }]; if (n === 2) { s.bench[1] = { id: 'c', champ: 'nasus', star: 1, items: [] }; s.bench[2] = { id: 'd', champ: 'nasus', star: 1, items: [] }; } s.shop = ['nasus', null, null, null, null]; TL.views.sim.render(); }, star - 1);
    await p.click('[data-buy="0"]'); await p.waitForTimeout(150);
    const r = await sim(() => ({ play: TL.traitOn.playing, star: TL.state.sim.board[0].star })); ok(`${star}성 완성 이펙트 (2코스트)`, r.star === star && r.play.includes('up:' + star), JSON.stringify(r));
  }
  ok('자바스크립트 오류 없음', !errs.length, errs.slice(0, 3).join(' | ')); await b.close(); console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0);
})();
