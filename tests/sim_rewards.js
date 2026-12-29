// Simulator: augment immediate rewards + consumables (Magnetic Remover etc.)
require('./still');
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const res = []; const ok = (name, cond, info = '') => { res.push(!!cond); console.log((cond ? 'PASS  ' : 'FAIL  ') + name + (info ? '  — ' + info : '')); };
  await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.waitForTimeout(300);

  // parser
  const P = await p.evaluate(() => { const g = id => TL.augGrant.parse(TL.data.aug(id)); return { sdk: g('speedy-double-kill'), rec: g('recombobulator'), sil: g('silver-destiny'), gg: g('golden-gamble'), hs: g('heartsteel-crown'), mm: g('min-max'), ch: g('caretaker-s-ally') }; });
  ok('재빠른 더블 킬 → 구인수의 격노검', P.sdk.grants.length === 1 && P.sdk.grants[0].id === 'guinsoos-rageblade', JSON.stringify(P.sdk.grants));
  ok('재빠른 더블 킬: "2명 탈락 시 40골드"는 조건부로 분리', P.sdk.triggers.length === 1 && P.sdk.triggers[0].on === 'elim' && P.sdk.triggers[0].n === 2 && P.sdk.triggers[0].grants[0].n === 40, JSON.stringify(P.sdk.triggers));
  ok('리콤보뷸레이터 → 자석 제거기 2 + 무료 새로고침 3', JSON.stringify(P.rec.grants) === JSON.stringify([{ k: 'cons', type: 'remover', n: 2 }, { k: 'reroll', n: 3 }]));
  ok('실버 운명 → 무작위 실버 증강 + 2골드', P.sil.grants.some(g => g.k === 'randAug' && g.tier === 'Silver') && P.sil.grants.some(g => g.k === 'gold' && g.n === 2));
  ok('황금 도박 → 2골드 + 동전(앞 찬란한 상자/뒤 완성 모루 2)', P.gg.grants.some(g => g.k === 'coin' && g.tails[0].n === 2));
  ok('하트스틸 왕관 → 상징 + 굳건한 심장 + 크산테 + 케인 (19.2)', P.hs.grants.map(g => g.id).join() === 'heartsteel-emblem,steadfast-heart,k-sante,kayn');
  ok('최소최대 → 황금 제거기 + 재료 4 (+골드)', P.mm.grants.some(g => g.type === 'golden') && P.mm.grants.some(g => g.k === 'randComp' && g.n === 4));
  ok('관리인의 동료: 레벨업 반복 지급은 조건부로 분리', P.ch.grants.length === 1 && P.ch.triggers.length === 1 && P.ch.triggers[0].on === 'levelup', JSON.stringify(P.ch.triggers));
  const cover = await p.evaluate(() => TL.data.augs().filter(a => TL.augGrant.parse(a).grants.length).length);
  ok('즉시 보상 해석 증강 ≥ 150개', cover >= 150, cover + '개');

  // simulator
  await p.evaluate(() => { TL.state.sim = null; TL.go('sim'); }); await p.waitForTimeout(200);
  await p.evaluate(() => { TL.still = true; }); await p.click('#ngStart'); await p.waitForTimeout(200);
  const st = await p.evaluate(() => TL.state.sim.cons.remover);
  ok('게임 시작 자석 제거기 5개', st === 5, String(st));
  ok('소모품 버튼 표시', await p.$('[data-cons="remover"]') !== null);
  // pick Speedy Double Kill through the real augment flow
  const aug = await p.evaluate(() => { const s = TL.state.sim; const a = TL.data.aug('speedy-double-kill'); s.phase = 'augment'; [s.stage, s.round] = a.rounds[0].split('-').map(Number); s.augTier = a.tier; s.augOffer = [a, ...TL.data.augs().filter(x => x !== a && x.tier === a.tier && x.status !== 'disabled' && x.rounds.includes(a.rounds[0])).slice(0, 2)].map(x => x.id); TL.save(); TL.go('dashboard'); TL.go('sim'); return true; });
  await p.waitForTimeout(150); await p.click('[data-aug="speedy-double-kill"]'); await p.waitForTimeout(150);
  const after = await p.evaluate(() => ({ items: TL.state.sim.items.slice(), aug: TL.state.sim.augments.map(a => a.id) }));
  ok('증강 선택 → 구인수의 격노검 실제 지급', after.items.includes('guinsoos-rageblade') && after.aug.includes('speedy-double-kill'), after.items.join(','));
  // remover: equip then remove
  const rm = await p.evaluate(() => { const s = TL.state.sim; const id = TL.data.champs().find(c => c.cost === 1 && !c.formOf && !c.unlock).id; s.board.push({ id: 'tu1', champ: id, star: 1, items: ['b-f-sword', 'chain-vest'], pos: 3 }); s.items = []; TL.save(); TL.go('dashboard'); TL.go('sim'); return s.cons.remover; });
  await p.waitForTimeout(150); await p.evaluate(() => { const drag = (a, b) => { const A = document.querySelector(a), B = document.querySelector(b); if (!A || !B) return false; const d = new DataTransfer(), r = B.getBoundingClientRect(), at = { bubbles: true, cancelable: true, dataTransfer: d, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }; A.dispatchEvent(new DragEvent('dragstart', at)); B.dispatchEvent(new DragEvent('dragover', at)); B.dispatchEvent(new DragEvent('drop', at)); return true; }; drag('[data-cons="remover"]', '#sBoard [data-uid="tu1"]'); });
  await p.waitForTimeout(150);
  const r2 = await p.evaluate(() => { const s = TL.state.sim; const u = s.board.find(x => x.id === 'tu1'); return { left: s.cons.remover, unit: u.items.length, bench: s.items.slice() }; });
  ok('자석 제거기 사용 → 아이템 2개 해제, 1개 소모', r2.left === rm - 1 && r2.unit === 0 && r2.bench.length === 2, JSON.stringify(r2));
  // PvE drop
  const pv = await p.evaluate(() => { const s = TL.state.sim; const before = s.cons.remover; s.stage = 2; s.round = 7; return before; });
  await p.evaluate(() => { const s = TL.state.sim; s.combatMode = 'auto'; s.phase = 'planning'; TL.save(); TL.go('dashboard'); TL.go('sim'); });
  await p.waitForTimeout(100);
  const pv2 = await p.evaluate(() => { const E = TL.engine; const s = TL.state.sim; return E.roundType(s.stage, s.round); });
  await p.evaluate(() => { TL.views.sim._api.fight(); }).catch(() => {}); await p.waitForTimeout(300);
  const pv3 = await p.evaluate(() => TL.state.sim.cons.remover);
  ok('PvE(크립) 라운드 → 자석 제거기 +1', pv2 !== 'pve' || pv3 === pv + 1, `${pv2} ${pv}→${pv3}`);
  // choice (artifact anvil) flow
  await p.evaluate(() => { const s = TL.state.sim; const a = TL.data.aug('portable-forge'); s.phase = 'augment'; [s.stage, s.round] = a.rounds[0].split('-').map(Number); s.augTier = a.tier; s.augOffer = [a, ...TL.data.augs().filter(x => x !== a && x.tier === a.tier && x.status !== 'disabled' && x.rounds.includes(a.rounds[0])).slice(0, 2)].map(x => x.id); TL.save(); TL.go('dashboard'); TL.go('sim'); });
  await p.waitForTimeout(150); await p.click('[data-aug="portable-forge"]'); await p.waitForTimeout(150);
  const nOpt = (await p.$$('[data-pickc]')).length; await p.click('[data-pickc]'); await p.waitForTimeout(120);
  const art = await p.evaluate(() => TL.state.sim.items.filter(i => TL.data.item(i)?.type === 'artifact').length);
  ok('휴대용 대장간 → 유물 4개 중 선택 → 지급', nOpt === 4 && art === 1, `${nOpt}개 제시, 유물 ${art}`);
  // conditional / ongoing augment effects (triggers) and combat buffs
  await p.evaluate(() => { const s = TL.state.sim; const a = TL.data.aug('caster-apprentice'); s.phase = 'augment'; [s.stage, s.round] = a.rounds[0].split('-').map(Number); s.augTier = a.tier; s.augOffer = [a, ...TL.data.augs().filter(x => x !== a && x.tier === a.tier && x.status !== 'disabled' && x.rounds.includes(a.rounds[0])).slice(0, 2)].map(x => x.id); TL.save(); TL.go('dashboard'); TL.go('sim'); });
  await p.waitForTimeout(120); await p.click('[data-aug="caster-apprentice"]'); await p.waitForTimeout(120);
  const ca = await p.evaluate(() => (TL.state.sim.augTrig || []).filter(t => t.aid === 'caster-apprentice').map(t => [t.on, t.n, t.grants[0].id]));
  ok('견습 마법사: 플레이어 전투 3회 후 쓸데없이 큰 지팡이 트리거 등록', JSON.stringify(ca) === JSON.stringify([['pcombat', 3, 'needlessly-large-rod']]), JSON.stringify(ca));
  const fired = await p.evaluate(() => { const A = TL.views.sim._api; const s = TL.state.sim; const before = s.items.length; for (let i = 0; i < 3; i++) { s.phase = 'combat'; A.resolvePvp(true, 0, { me: 1, opp: 1, pWin: 1 }); if (s.phase === 'augment') { s.phase = 'planning'; } } return s.items.slice(before).includes('needlessly-large-rod'); });
  ok('플레이어 전투 3회 후 실제 지급', fired);
  const tc = await p.evaluate(() => TL.data.augs().filter(a => TL.augGrant.parse(a).triggers.length).length);
  ok('조건부 효과(트리거) 해석 증강 ≥ 55개', tc >= 55, tc + '개');
  const bf = await p.evaluate(() => { const c = TL.data.champs().find(x => x.cost === 1 && x.stats); const u = [{ champ: c.id, star: 1, items: [], pos: 3 }]; const a = TL.battle.run(u, u, { record: false }); const b = TL.battle.run(u, u, { record: false, pBuffs: TL.augGrant.parse(TL.data.aug('makeshift-armor')).buffs }); return { a: a.units.find(x => x.side === 'P').armor, b: b.units.find(x => x.side === 'P').armor }; });
  ok('전투 버프: 임시방편 갑옷 → 아이템 없는 유닛 방어력 +30', bf.b - bf.a === 30, JSON.stringify(bf));
  const sk = await p.evaluate(() => { const miss = TL.data.champs().filter(c => !TL.abilities[c.id]).map(c => c.id); let bad = [];
    TL.data.champs().filter(c => c.stats).forEach(c => { const r = TL.battle.run([{ champ: c.id, star: 2, items: [], pos: 10 }], [{ champ: 'braum', star: 2, items: [], pos: 3 }], { record: false }); const u = r.units.find(x => x.side === 'P'); if (!isFinite(u.dealt) || isNaN(u.maxHp)) bad.push(c.id); });
    return { miss, bad }; });
  ok('모든 챔피언 스킬 스크립트 존재 + 전투 오류 없음', !sk.miss.length && !sk.bad.length, JSON.stringify(sk));
  ok('JS 오류 없음', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log(`\n${res.filter(Boolean).length}/${res.length} passed`);
  await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})();
