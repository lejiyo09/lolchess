/* In-game Team Planner code: decode / encode / builder paste + copy / deck buttons. */
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  const p = await ctx.newPage(); const errs = []; const res = [];
  const ok = (n, c, d = '') => { res.push(c); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`); };
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.waitForTimeout(300);
  await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(500);

  const EX = '0241340f44a427407411412438000000TFTSet19';
  const r = await p.evaluate(ex => { const d = TL.planner.decode(ex); return { ...d, names: d.champs.map(id => TL.data.champ(id).name), re: TL.planner.encode(d.champs).code }; }, EX);
  ok('예시 코드 해석: 8명', r.ok && r.champs.length === 8, r.names.join(', '));
  ok('예시 코드 = 릴리아·케넨·나서스·세라핀·잭스·크산테·레오나·바이', JSON.stringify(r.names) === JSON.stringify(['Lillia', 'Kennen', 'Nasus', 'Seraphine', 'Jax', "K'Sante", 'Leona', 'Vi']));
  ok('다시 인코딩하면 같은 코드 (순서 포함)', r.re === EX, r.re);
  ok('세트 TFTSet19 일치', r.set === 'TFTSet19' && !r.setMismatch);
  const all = await p.evaluate(() => { const cs = TL.data.champs().filter(c => !c.formOf); return cs.every(c => { const e = TL.planner.encode([c.id]); return TL.planner.decode(e.code).champs[0] === c.id; }) && cs.length; });
  ok('모든 챔피언 1명 코드 왕복', !!all, 'champions ' + all);
  const form = await p.evaluate(() => { const f = TL.data.champs().find(c => c.formOf); const base = TL.data.champByName(f.formOf); return TL.planner.encode([f.id]).code === TL.planner.encode([base.id]).code; });
  ok('변신 형태 = 기본 챔피언 코드', form);
  ok('잘못된 코드 거부', await p.evaluate(() => !TL.planner.decode('hello').ok));
  const deck = await p.evaluate(() => { const d = TL.data.tierDecks().decks.find(x => x.id === 'bodyguard19-jax19'); return d ? TL.planner.encode(d.units.map(u => u.champ)).code : null; });
  ok('티어덱 "경호대 잭스 나서스" 코드 = 예시 코드', deck === EX, deck || 'deck missing');

  await p.evaluate(() => TL.go('builder'));
  await p.fill('#bTPIn', EX); await p.click('#bTPLoad'); await p.waitForTimeout(100);
  await p.click('#modal .primary, .modal .primary').catch(() => {}); await p.waitForTimeout(150);
  const bd = await p.evaluate(() => ({ n: TL.state.builder.board.length, pos: new Set(TL.state.builder.board.map(u => u.pos)).size, out: (document.querySelector('#bTPOut') || {}).value }));
  ok('팀 빌더: 코드 붙여넣기 → 8명 배치(칸 중복 없음)', bd.n === 8 && bd.pos === 8, JSON.stringify(bd));
  ok('팀 빌더: 현재 보드 코드 표시 = 같은 코드', bd.out === EX);
  await p.click('#bTPCopy'); await p.waitForTimeout(150);
  const clip = await p.evaluate(() => navigator.clipboard.readText().catch(() => null));
  ok('복사 버튼 → 클립보드', clip === EX || clip === null, clip === null ? '클립보드 읽기 불가(헤드리스)' : '');

  // bulk export of saved comps
  await p.evaluate(() => { TL.state.comps.unshift({ id: 'tpT', name: '테스트 덱', board: TL.clone(TL.state.builder.board), bench: [], level: 8, notes: {}, keyItems: '' }); TL.save(); TL.go('dashboard'); TL.go('builder'); });
  await p.waitForTimeout(150); await p.click('#bTPAll'); await p.waitForTimeout(150);
  const sv = await p.evaluate(() => ({ codes: [...document.querySelectorAll('#modalBody .tp-code')].map(i => i.value), txt: !!document.getElementById('tpTxt') }));
  ok('저장된 조합 코드 일괄 내보내기', sv.codes.includes(EX) && sv.txt, JSON.stringify(sv.codes.slice(0, 2)));
  const dl = p.waitForEvent('download', { timeout: 3000 }).catch(() => null); await p.click('#tpTxt'); const f = await dl;
  ok('.txt 파일 내보내기', !!f && /\.txt$/.test(f.suggestedFilename()), f ? f.suggestedFilename() : 'no download');
  await p.evaluate(() => { TL.closeModal(); TL.state.comps = TL.state.comps.filter(c => c.id !== 'tpT'); TL.save(); });

  await p.evaluate(() => TL.go('meta')); await p.waitForTimeout(200);
  ok('티어덱 카드에 팀 코드 버튼', (await p.$$('#view-meta [data-tpcopy]')).length >= 40);
  await p.click('#tdTPAll'); await p.waitForTimeout(150);
  const tn = await p.evaluate(() => [...document.querySelectorAll('#modalBody .tp-code')].map(i => i.value));
  ok('티어덱 코드 일괄 내보내기', tn.length >= 40 && tn.includes(EX) && tn.every(c => /^02[0-9a-f]{30}TFTSet19$/.test(c)), tn.length + '개');
  await p.evaluate(() => TL.closeModal());
  await p.evaluate(() => TL.views.meta.setTab('stats')); await p.waitForTimeout(200);
  ok('통계 덱 카드에 팀 코드 버튼', (await p.$$('#view-meta [data-tpcopy]')).length >= 30);

  ok('JS 오류 없음', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log(`\n${res.filter(Boolean).length}/${res.length} passed`);
  await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})();
