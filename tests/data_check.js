/* Data-agnostic check of the CURRENT data/ (run after every data update):
   validator, every menu renders, a full simulator game completes, builder/augment/drill basics, no JS errors. */
require('./still');
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 768 } }); const errs = []; const res = [];
  const ok = (n, c, d = '') => { res.push(c); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`); };
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '../index.html')); await p.waitForTimeout(300);
  await p.evaluate(() => { TL.saveNow = () => {}; localStorage.clear(); }); await p.reload(); await p.waitForTimeout(500);
  const v = await p.evaluate(() => { const r = TL.data.validate(TL.data.bundle()); const pi = TL.data.patch(); return { e: r.errors, w: r.warnings.length, ch: TL.data.champs().length, tr: TL.data.traits().length, au: TL.data.augs().length, it: TL.data.items().length, arenas: TL.data.arenas().length, visibleArenas: TL.data.arenas().filter(x => !x.hidden).length, tacticians: TL.data.tacticians().length, ver: pi.dataVersion, patch: pi.currentDataPatch, status: TL.data.bundle().champions.meta.status }; });
  ok('데이터 검증 오류 0', !v.e.length, v.e.slice(0, 5).join('; '));
  const repairAudit = await p.evaluate(() => {
    const bad = TL.clone(TL.data.bundle());
    bad['shop-odds'].odds['8'] = 'not-an-array';
    bad.items.items[0] = null;
    bad.traits.traits[0].tiers = [null];
    bad.augments.augments[0].categories = null;
    bad['game-rules'].rounds = null;
    bad.champions.champions[0] = null;
    let validation = null, validateError = '';
    try { validation = TL.data.validate(bad); } catch (e) { validateError = e.message; }
    let repaired = null, repairError = '';
    try { repaired = TL.data.repair(bad); } catch (e) { repairError = e.message; }
    let after = null, afterError = '';
    try { after = repaired && TL.data.validate(repaired.fixed); } catch (e) { afterError = e.message; }

    const emptyRoster = TL.clone(TL.data.bundle());
    emptyRoster.champions.champions = [null];
    let rosterRepair = null, rosterError = '';
    try { rosterRepair = TL.data.repair(emptyRoster); } catch (e) { rosterError = e.message; }
    let rosterValid = null;
    try { rosterValid = rosterRepair && TL.data.validate(rosterRepair.fixed); } catch (e) { rosterError = rosterError || e.message; }

    const emptyCatalogs = TL.clone(TL.data.bundle());
    emptyCatalogs.items.items = [null];
    emptyCatalogs.augments.augments = [null];
    const catalogRepair = TL.data.repair(emptyCatalogs);
    const catalogValid = TL.data.validate(catalogRepair.fixed);

    const localized = TL.clone(TL.data.bundle());
    localized.champions.champions = [{ ...localized.champions.champions[0], id: null, name: '복구 대상' }];
    const localizedRepair = TL.data.repair(localized);
    return {
      validatorSafe: !validateError && !!validation && validation.errors.length > 0,
      repairSafe: !repairError && !!repaired && repaired.log.length > 0,
      repairedValid: !afterError && !!after && after.errors.length === 0,
      emptyRosterRestored: !rosterError && !!rosterRepair && rosterRepair.fixed.champions.champions.length > 0 && rosterValid?.errors.length === 0,
      emptyCatalogsRestored: catalogRepair.fixed.items.items.length > 0 && catalogRepair.fixed.augments.augments.length > 0 && catalogValid.errors.length === 0,
      localizedIdGenerated: localizedRepair.fixed.champions.champions[0]?.id === 'repaired-champ-0',
      errors: [validateError, repairError, afterError, rosterError].filter(Boolean)
    };
  });
  ok('손상된 데이터도 검증이 중단되지 않음', repairAudit.validatorSafe, JSON.stringify(repairAudit));
  ok('비정상 아이템·특성·챔피언·상점 확률 자동 복구', repairAudit.repairSafe && repairAudit.repairedValid, JSON.stringify(repairAudit));
  ok('챔피언 목록 전체 손상 시 내장 목록 복구', repairAudit.emptyRosterRestored, JSON.stringify(repairAudit));
  ok('아이템·증강 목록 전체 손상 시 내장 목록 복구', repairAudit.emptyCatalogsRestored, JSON.stringify(repairAudit));
  ok('한글 이름만 있는 챔피언에 유효한 ID 생성', repairAudit.localizedIdGenerated, JSON.stringify(repairAudit));

  ok('Set 19.2 내장 데이터', v.ver === '19.2-live.20261221' && v.patch.includes('19.2'), v.ver);
  { const v = /VERSION = '([\d.]+)'/.exec(require('fs').readFileSync(path.resolve(__dirname, '../sw.js'), 'utf8'))[1]; ok('앱 버전 = sw.js 버전', await p.evaluate(x => TL.APP_VERSION === x, v), v); }
  ok('공식 19.2 콘텐츠 목록 전체 로드', v.arenas === 140 && v.visibleArenas === 139 && v.tacticians >= 2061 && v.ch === 101, JSON.stringify({ arenas:v.arenas, visible:v.visibleArenas, tacticians:v.tacticians, champions:v.ch }));
  ok('콘텐츠 데이터 검증 통과', !v.e.length, v.e.slice(0,5).join('; '));
  const artifactAudit = await p.evaluate(() => {
    const a = TL.data.items().filter(x => x.type === 'artifact');
    return { count: a.length, missing: a.filter(x => !String(x.stats || '').trim()).map(x => x.id) };
  });
  ok('유물 33종 기본 능력치 데이터', artifactAudit.count === 33 && artifactAudit.missing.length === 0, JSON.stringify(artifactAudit));
  console.log('INFO', JSON.stringify(v));
  for (const view of ['dashboard', 'builder', 'collection', 'sim', 'ranked', 'augments', 'scout', 'drill', 'records', 'settings']) { await p.evaluate(x => TL.go(x), view); await p.waitForTimeout(80); ok(`메뉴 렌더: ${view}`, !(await p.isVisible('.notice.red:has-text("화면을 그리는 중 오류")'))); }
  await p.evaluate(() => TL.go('collection')); await p.waitForTimeout(100);
  const catalogUI = await p.evaluate(() => ({ tabs: document.querySelectorAll('[data-tc-tab]').length, entries: document.querySelectorAll('.tc-entry').length, count: document.querySelector('#tcCount')?.textContent }));
  ok('콘텐츠 도감 초기 렌더 (3개 분류 · 페이지 단위)', catalogUI.tabs === 3 && catalogUI.entries === 60 && catalogUI.count.includes('139'), JSON.stringify(catalogUI));
  await p.click('[data-tc-tab="tacticians"]'); await p.fill('#tcSearch', '강도깨비'); await p.waitForTimeout(80);
  const tacticianRows = await p.$$eval('.tc-entry', els => els.map(x => x.dataset.tcId));
  ok('전략가 한글 검색', tacticianRows.length >= 1, tacticianRows.slice(0,5).join(','));
  await p.click('.tc-entry'); await p.waitForTimeout(80);
  ok('전략가 상세 열림', (await p.innerText('#modalBody')).length > 20);
  await p.click('#modalClose'); await p.click('[data-tc-tab="champions"]'); await p.fill('#tcSearch', 'Ahri'); await p.waitForTimeout(80);
  ok('챔피언 상세 검색과 공식 아트', (await p.$$('.tc-entry')).length >= 1 && (await p.$eval('.tc-entry img', x => /assets\/(champions|splashes|faces)\/|img\/tft-champion/.test(x.src))));
  await p.click('.tc-entry'); await p.waitForTimeout(80);
  ok('챔피언 스킬·능력치 상세', /능력치|특성/.test(await p.innerText('#modalBody')));
  await p.click('#modalClose');

  await p.evaluate(() => TL.go('ranked')); await p.waitForTimeout(80);
  const ranked0 = await p.evaluate(() => ({ ready: !!TL.views.ranked, index: TL.state.ranked.rankIndex, played: TL.state.ranked.placementsPlayed, queue: !!document.querySelector('#rankQueue'), emblem: document.querySelector('.rank-hero-art img')?.getAttribute('src') || '' }));
  ok('랭크 기본 화면과 TFT Regalia 문양', ranked0.ready && ranked0.index === 2 && ranked0.played === 0 && ranked0.queue && ranked0.emblem.includes('tft-regalia/Iron.png'), JSON.stringify(ranked0));
  const lpRules = await p.evaluate(() => { const A = TL.views.ranked._api; const p = { rankIndex: 2, lp: 90 }; A.applyLP(p, 25); return p.rankIndex === 3 && p.lp === 15; });
  ok('100 LP 자동 승급과 잔여 LP 이월', lpRules);
  const placementCheck = await p.evaluate(() => {
    const A = TL.views.ranked._api;
    const scores = [100,85,70,55,40,25,10,0].map(x => A.provisionalRankIndex(x * 5, 5));
    const lp = [1,2,3,4,5,6,7,8].map(place => A.provisionalLPForPlace(place));
    const floor = { rankIndex: 0, lp: 0 }; A.applyLP(floor, -40);
    return { scores, lp, floor };
  });
  ok('배치고사 티어는 1~8위 성적을 구분하고 LP는 1~4위에만 지급', JSON.stringify(placementCheck.scores) === JSON.stringify([12,10,6,4,3,2,1,0]) && JSON.stringify(placementCheck.lp) === JSON.stringify([100,85,70,55,0,0,0,0]) && placementCheck.floor.rankIndex === 0 && placementCheck.floor.lp === 0, JSON.stringify(placementCheck));
  const placementResults = await p.evaluate(() => {
    const A = TL.views.ranked._api; const original = TL.state.ranked;
    const ranks = [];
    for (const place of [1,2,3,4,5,6,7,8]) {
      TL.state.ranked = { rankIndex: 2, lp: 0, placementsPlayed: 0, provisionalPoints: 0, provisionalScoreVersion: 3, mmr: 650, history: [], stats: { games:0, top4:0, wins:0, placeSum:0 } };
      let duplicateGuard = false;
      for (let i = 0; i < 5; i++) {
        const sim = { id: 'placement-' + place + '-' + i, placement: place, rankedSession: { applied: false, botSkills: [] } };
        A.recordResult(sim);
        if (i === 0) duplicateGuard = A.recordResult(sim) === false && TL.state.ranked.placementsPlayed === 1;
      }
      const p = TL.state.ranked;
      ranks.push({ place, rankIndex: p.rankIndex, lp: p.lp, duplicateGuard, scoreDelta: p.history[0]?.provisionalScoreDelta, lpDelta: p.history[0]?.lpDelta });
    }
    TL.state.ranked = original; TL.save();
    return ranks;
  });
  ok('실제 5경기 배치 시뮬레이션·중복 결과 방지', JSON.stringify(placementResults.map(x => x.rankIndex)) === JSON.stringify([12,10,6,4,3,2,1,0]) && placementResults.every(x => x.duplicateGuard && x.lp === 0 && (x.place <= 4 ? x.lpDelta > 0 : x.lpDelta === 0)), JSON.stringify(placementResults));
  await p.evaluate(() => TL.go('builder'));
  const ids = await p.$$eval('#bRoster [data-champ]', e => e.slice(0, 6).map(x => x.dataset.champ));
  await p.click('#bRoster [data-champ="jax"]');
  const champInfoAudit = await p.evaluate(() => {
    const box = document.querySelector('#modal.show .champion-info');
    return { open: !!box, stats: box?.querySelectorAll('.champ-info-stat').length || 0,
      items: box?.querySelectorAll('.champ-rec-item').length || 0,
      skill: !!box?.querySelector('.champ-info-desc') };
  });
  ok('챔피언 클릭: 상세 정보·능력치·스킬·추천 아이템 표시', champInfoAudit.open && champInfoAudit.stats === 6 && champInfoAudit.items >= 1 && champInfoAudit.skill, JSON.stringify(champInfoAudit));
  await p.click('#modalFoot button:has-text("팀에 추가")');
  const sideRecAudit = await p.evaluate(() => ({ selected: TL.data.champ(TL.state.builder.board.find(u => u.id === TL.state.builder.selected)?.champ)?.id,
    items: document.querySelectorAll('#bSel .champ-side-recs .champ-rec-item').length, infoButton: !!document.querySelector('#buInfo') }));
  ok('보드 선택 패널에도 추천 아이템 표시', sideRecAudit.selected === 'jax' && sideRecAudit.items >= 1 && sideRecAudit.infoButton, JSON.stringify(sideRecAudit));
  for (const id of ids) {
    if (id === 'jax') continue;
    await p.click(`#bRoster [data-champ="${id}"]`);
    await p.click('#modalFoot button:has-text("팀에 추가")');
  }
  ok('팀 빌더 챔피언 추가 + 특성 집계', await p.evaluate(() => TL.state.builder.board.length > 0 && TL.engine.traits(TL.state.builder.board).length > 0));
  const botAiAudit = await p.evaluate(() => {
    const A = TL.views.sim._api;
    A.newGame({ encounter: 'random', scenario: { stage: 4, round: 1, hp: 80, gold: 50, level: 6, xp: 0, streak: 0 } });
    const s = TL.state.sim, b = s.bots[0];
    const deck = TL.data.tierDecks().decks.find(x => x.id === 'bodyguard-jax');
    b.deck = deck.id;
    b.units = [
      { id: 'ai-jax', champ: 'jax', star: 3, items: [] },
      { id: 'ai-sera', champ: 'seraphine', star: 2, items: [] },
      { id: 'ai-nasus', champ: 'nasus', star: 2, items: [] },
      { id: 'ai-vi', champ: 'vi', star: 2, items: [] }
    ];
    const targets = A.botRerollTargets(b, deck);
    const completeEarly = A.botRerollComplete(b, deck);
    b.units.find(u => u.champ === 'seraphine').star = 3;
    b.units.find(u => u.champ === 'nasus').star = 3;
    const completeAll = A.botRerollComplete(b, deck);
    const viDemandAfterTwoStar = A.botWants(b, 'vi');
    deck.units.forEach(u => { s.pool[u.champ] = 30; });
    b.units = [{ id: 'ai-jax-only', champ: 'jax', star: 1, items: [] }];
    s.pool.jax = 0;
    const exhaustedPoolPenalty = A.botDeckSupplyPenalty(b, deck);
    s.pool.jax = 8;
    const healthyPoolPenalty = A.botDeckSupplyPenalty(b, deck);
    return { targets, completeEarly, completeAll, viDemandAfterTwoStar, exhaustedPoolPenalty, healthyPoolPenalty };
  });
  ok('리롤 AI: 덱 데이터의 3성 목표만 추적', JSON.stringify(botAiAudit.targets) === JSON.stringify(['jax', 'seraphine', 'nasus']));
  ok('리롤 AI: 핵심 캐리 한 명이 아닌 목표 캐리 전원 3성 달성 후 종료', !botAiAudit.completeEarly && botAiAudit.completeAll);
  ok('리롤 AI: 2성 목표 바이에게 3성을 강요하지 않음', botAiAudit.viDemandAfterTwoStar === 0, JSON.stringify(botAiAudit));
  ok('덱 선택 AI: 공유 챔피언 풀이 고갈된 조합을 낮게 평가', botAiAudit.exhaustedPoolPenalty > botAiAudit.healthyPoolPenalty, JSON.stringify(botAiAudit));
  const botFlexAudit = await p.evaluate(() => {
    const A = TL.views.sim._api;
    A.newGame({ encounter: 'random', scenario: { stage: 5, round: 1, hp: 75, gold: 65, level: 9, xp: 0, streak: 0 } });
    const s = TL.state.sim, b = s.bots[0];
    const lineup = ['k-sante','mel','jax','ziggs','vi','ekko','neeko','lucian','bard'];
    b.level = 9; b.skill = 0.84; b.deck = null; b.unlocked = {}; b.guaranteed = [];
    b.units = lineup.map((champ, i) => ({ id: 'flex-' + i, champ, star: 1, items: [] }));
    b.board = b.units.map((u, i) => ({ champ: u.champ, star: u.star, items: [], pos: i }));
    const activeTraits = A.botActiveTraitCount(b.board);
    const beforeFight = A.botUnlockCheck(b).length, newlyUnlocked = A.botUnlockCheck(b, true); // the team counts when a fight is over
    s.pool.smeech = 9;
    const canDrawSmeech = A.botChampCandidates(b, 5, true).some(c => c.id === 'smeech');
    const cannotDrawBeforeUnlock = A.botChampCandidates({ ...b, unlocked: {} }, 5, true).some(c => c.id === 'smeech');
    const flexGain = A.botFlexGain(b, 'smeech');
    const shop = A.botRollShop(b);
    b.unlocked = { seraphine: true }; b.instruments = [1,2,3,4,5]; b.malzDmg = 59999;
    const carouselRegularUnlock = A.botChampCandidates(b, 2, true, {}, false).some(c => c.id === 'seraphine');
    const baronEarly = A.botUnlockCheck(b).includes('baron-nashor');
    b.malzDmg = 60000;
    const baronUnlock = A.botUnlockCheck(b).includes('baron-nashor');
    s.pool['baron-nashor'] = 9;
    const canDrawBaron = A.botChampCandidates(b, 5, true).some(c => c.id === 'baron-nashor');
    const shopPoolIncludesSeven = A.botChampCandidates(b, 5, true).some(c => c.cost === 7);
    const fixedFiveRewardOnly = A.botChampCandidates(b, 5, true, {}, false).length > 0 && A.botChampCandidates(b, 5, true, {}, false).every(c => c.cost === 5);
    const oldSaveBot = { level: 8, board: [] }; A.botUnlockCheck(oldSaveBot);
    const legacyBotMigrated = Array.isArray(oldSaveBot.instruments) && oldSaveBot.instruments.length === 0 && Array.isArray(oldSaveBot.guaranteed) && oldSaveBot.malzDmg === 0;
    const staleBot = { level: 2, units: [{ id: 'stale-u', champ: 'retired-set-champion', star: 2, items: [] }], board: [{ champ: 'retired-set-champion', star: 2, items: [], pos: 0 }] };
    const staleBoard = A.botBoard(staleBot);
    const staleBotCleaned = staleBoard.length === 0 && staleBot.units.length === 0;
    return { activeTraits, beforeFight, newlyUnlocked, canDrawSmeech, cannotDrawBeforeUnlock, flexGain, guaranteedShop: shop.includes('smeech'), botAlreadyBought: b.units.some(u => u.champ === 'smeech'), baronEarly, baronUnlock, canDrawBaron, shopPoolIncludesSeven, fixedFiveRewardOnly, carouselRegularUnlock, legacyBotMigrated, staleBotCleaned };
  });
  ok('브론즈 특성 가치 평가: 실제 9개 특성 활성화 시 스미치 조건 달성', botFlexAudit.activeTraits >= 9 && !botFlexAudit.beforeFight && botFlexAudit.newlyUnlocked.includes('smeech'), JSON.stringify(botFlexAudit));
  ok('7코스트 상점: 미해금 스미치는 제외하고 해금 후 5코스트 확률 풀에 편입', botFlexAudit.canDrawSmeech && !botFlexAudit.cannotDrawBeforeUnlock && botFlexAudit.guaranteedShop, JSON.stringify(botFlexAudit));
  ok('7코스트는 상점에 등장할 뿐 자동 구매하지 않음', !botFlexAudit.botAlreadyBought, JSON.stringify(botFlexAudit));
  ok('남작 해금: 악기 5종만으로는 부족하며 말자하 누적 피해 60,000까지 필요', !botFlexAudit.baronEarly && botFlexAudit.baronUnlock && botFlexAudit.canDrawBaron, JSON.stringify(botFlexAudit));
  ok('7코스트 등장 범위: 상점에는 해금된 7코스트를 포함', botFlexAudit.shopPoolIncludesSeven, JSON.stringify(botFlexAudit));
  ok('고정 5코스트 보상: 해금 7코스트가 보상 추첨에 섞이지 않음', botFlexAudit.fixedFiveRewardOnly, JSON.stringify(botFlexAudit));
  ok('회전초밥: 해금된 일반 챔피언은 선택 가능하고 7코스트는 제외', botFlexAudit.carouselRegularUnlock && botFlexAudit.fixedFiveRewardOnly, JSON.stringify(botFlexAudit));
  ok('구버전 저장 데이터: 봇 해금·악기 상태를 안전하게 마이그레이션', botFlexAudit.legacyBotMigrated, JSON.stringify(botFlexAudit));
  ok('구버전 챔피언 ID: 현재 데이터에 없는 봇 유닛을 보드 계산 전에 정리', botFlexAudit.staleBotCleaned, JSON.stringify(botFlexAudit));
  const rankedSkillAudit = await p.evaluate(() => {
    const A = TL.views.ranked._api, old = TL.state.ranked;
    TL.state.ranked = { rankIndex: 20, lp: 0, placementsPlayed: 5, provisionalPoints: 0, mmr: 1500, history: [], stats: { games: 0, top4: 0, wins: 0, placeSum: 0 } };
    const sim = { rankedSession: {}, bots: Array.from({ length: 7 }, () => ({})) };
    A.assignBots(sim);
    const ok = sim.bots.every(b => Math.abs(b.skill - A.skillForRank(b.rankIndex)) <= 0.013 && b.rankLabel === TL.views.ranked.rankLabel(b.rankIndex) && Math.abs(b.rankIndex - 20) <= 2);
    const rows = sim.bots.map(b => ({ rank: b.rankIndex, skill: b.skill }));
    TL.state.ranked = old; TL.save();
    return { ok, rows };
  });
  ok('랭크 AI: 표시 티어와 실제 판단 정확도 일치', rankedSkillAudit.ok, JSON.stringify(rankedSkillAudit));
  ok('모든 아이템 조합법 해석 가능', await p.evaluate(() => TL.data.items().filter(i => i.recipe && i.recipe.length === 2).every(i => TL.data.combine(i.recipe[0], i.recipe[1]))));
  const artifactSpecs = await p.evaluate(() => {
    const rows = TL.data.items().filter(i => i.type === 'artifact');
    return { count: rows.length, missingStats: rows.filter(i => !String(i.stats || '').trim()).map(i => i.id), missingDescriptions: rows.filter(i => !String(TL.data.desc(i) || '').trim()).map(i => i.id) };
  });
  ok('33개 유물 모두 기본 능력치 스펙과 효과 설명 표시 데이터 보유', artifactSpecs.count === 33 && !artifactSpecs.missingStats.length && !artifactSpecs.missingDescriptions.length, JSON.stringify(artifactSpecs));
  await p.evaluate(() => { TL.state.sim = null; TL.go('sim'); }); await p.evaluate(() => { TL.still = true; }); await p.click('#ngStart');
  for (let i = 0; i < 80; i++) {
    const ph = await p.evaluate(() => TL.state.sim.phase); if (ph === 'over') break;
    if (ph === 'carousel') { await p.evaluate(() => TL.views.sim._api.pickCarousel(TL.state.sim.carousel.findIndex(o => !o.takenBy))); await p.evaluate(() => { if (TL.state.sim.phase === 'carousel' && TL.state.sim.augFlags?.noPick) TL.views.sim._api.timeUp(); }); /* an augment under which nobody chooses: the time runs out */ }
    else if (ph === 'encounter') await p.evaluate(() => { TL.views.sim._api.timeUp(); });
    else if (ph === 'augment') { if (!(await p.$('[data-aug]'))) await p.click('[data-augt=""]'); await p.click('[data-aug]'); }
    else { await p.evaluate(() => { const s = TL.state.sim; s.shop.forEach((c, k) => { if (c && s.gold >= 10) TL.views.sim._api.buy(k); }); }); await p.evaluate(() => { TL.views.sim._api.fight(); }); if (await p.evaluate(() => TL.state.sim.phase === 'combat')) await p.evaluate(() => { TL.views.sim._api.finishBattle(); }); }
    await p.waitForTimeout(15);
  }
  const sim = await p.evaluate(() => ({ ph: TL.state.sim.phase, pl: TL.state.sim.placement, r: TL.state.sim.stage + '-' + TL.state.sim.round }));
  ok('시뮬레이터 1게임 완주', sim.ph === 'over' && sim.pl >= 1, JSON.stringify(sim));
  await p.waitForFunction(() => !document.querySelector('.tft-unlock-overlay'), null, { timeout: 15000 }).catch(() => {}); // the game played before may still be showing one of its own
  const unlockBannerAudit = await p.evaluate(() => {
    const champ = TL.data.champs().find(c => c.unlock && !c.formOf);
    if (!champ) return { available:false };
    TL.views.sim._api.showChampionUnlock(champ.id);
    const overlay = document.querySelector('.tft-unlock-overlay');
    const card = overlay && overlay.querySelector('.tft-unlock-card');
    const style = overlay && getComputedStyle(overlay);
    return {
      available:true, visible:!!overlay && style.display === 'flex' && style.position === 'fixed',
      centered:!!overlay && style.alignItems === 'center' && style.justifyContent === 'center',
      card:!!card, label:!!overlay && /해금했습니다!|Unlocked!/.test(overlay.textContent),
      name:!!overlay && overlay.textContent.includes(TL.data.name(champ))
    };
  });
  ok('챔피언 해금 중앙 카드 표시', unlockBannerAudit.available && unlockBannerAudit.visible && unlockBannerAudit.centered && unlockBannerAudit.card && unlockBannerAudit.label && unlockBannerAudit.name, JSON.stringify(unlockBannerAudit));
  await p.waitForTimeout(3000);
  ok('해금 카드 자동 종료', await p.evaluate(() => !document.querySelector('.tft-unlock-overlay')));
  const gnarPveAudit = await p.evaluate(() => {
    const result = TL.battle.run(
      [{ champ:'gnar', star:1, pos:0, items:[] }],
      [{ pos:6, monster:{ name:'초반 미니언', hp:260, ad:22, as:0.7, armor:25, mr:25, range:1 } }],
      { record:true }
    );
    const gnar = result.units.find(u => u.side === 'P' && u.champ === 'gnar');
    const minion = result.units.find(u => u.side === 'E' && u.monster);
    const events = result.frames.flatMap(frame => frame.e || []).filter(event => event[1] === gnar?.id);
    const attacks = events.filter(event => event[0] === 'a').length;
    const rockAttacks = events.filter(event => event[0] === 'a' && event[3]).length;
    return {
      maxMana: gnar?.maxMana,
      dealt: gnar?.dealt || 0,
      winner: result.winner,
      minionAlive: !!minion?.alive,
      attacks,
      rockAttacks,
      expectedRockAttacks: Math.floor(attacks / 3)
    };
  });
  ok('나르 초반 미니언 PvE: 패시브 공격으로 처치 가능', gnarPveAudit.maxMana === 0 && gnarPveAudit.winner === 'P' && !gnarPveAudit.minionAlive && gnarPveAudit.attacks >= 3 && gnarPveAudit.rockAttacks === gnarPveAudit.expectedRockAttacks, JSON.stringify(gnarPveAudit));
  const specialMechanics = await p.evaluate(() => {
    const A = TL.views.sim._api;
    A.newGame({ encounter: 'random', scenario: { stage: 3, round: 2, hp: 80, gold: 30, level: 5, xp: 0, streak: 0 } });
    let s = TL.state.sim;
    TL.state.augLab = TL.state.augLab || {};
    TL.state.augLab.history = Array.isArray(TL.state.augLab.history) ? TL.state.augLab.history : [];
    s.phase = 'augment'; s.augTier = 'Prismatic'; s.augOffer = ['cursed-crown'];
    A.pickAug('cursed-crown');
    const crownResult = { slots: A.maxTeamSlots(), loss: A.pvpLossDamage(3), selected: s.augments.some(x => x.id === 'cursed-crown'), flags: { ...s.augFlags } };
    s.board = [{ champ: 'baron-nashor', pos: 0 }, { champ: 'taric', pos: 1 }];
    crownResult.usedSlots = A.usedTeamSlots();

    const hs = TL.data.champs().filter(c => (c.traits || []).some(x => /heartsteel/i.test(x))).slice(0, 3);
    A.newGame({ encounter: 'random', scenario: { stage: 3, round: 2, hp: 80, gold: 30, level: 5, xp: 0, streak: 0 } });
    s = TL.state.sim; s.phase = 'planning';
    s.board = hs.map((c, i) => ({ id: 'bias-test-' + i, champ: c.id, star: 1, pos: i, items: [] }));
    s.bench = Array(9).fill(null);
    const available = A.syncHeartsteelBias().available;
    TL.views.sim.render();
    const targetId = s.board[0].id;

    const two = TL.data.champs().filter(c => c.cost === 2 && !c.formOf).slice(0, 3).map(c => c.id);
    const generated = A.buildInstrumentShop(two, [], 1, () => 0);
    const duplicates = A.buildInstrumentShop(['inst:2', 'inst:2', two[0]], [], 0, () => 1).filter(x => x === 'inst:2').length;
    const ownedDuplicate = A.buildInstrumentShop(['inst:2', two[0]], [2], 1, () => 0).filter(x => x === 'inst:2').length;
    const preserveSlot = A.buildInstrumentShop([two[0], 'inst:2'], [], 1, () => 0);
    const keepsExistingSlot = preserveSlot[0] === two[0] && preserveSlot[1] === 'inst:2';
    s.trk.instruments = []; s.shop = ['inst:2', two[0], null, null, null]; A.sanitizeInstrumentShop();
    const sanitizeKeepsFirst = s.shop[0] === 'inst:2';
    s.trk.instruments = []; s.gold = 10; s.phase = 'planning'; s.shop = ['inst:1','inst:2','inst:3','inst:4','inst:5'];
    for (let slot = 0; slot < 5; slot++) A.buy(slot);
    const instrumentPrices = { owned: [...s.trk.instruments].sort((a,b)=>a-b), goldBefore: 10, goldAfter: s.gold };
    return { crown: crownResult, bias: { available, targetId }, instruments: { generated: generated.filter(x => x === 'inst:2').length, duplicates, ownedDuplicate, keepsExistingSlot, sanitizeKeepsFirst, instrumentPrices } };
  });
  ok('저주받은 왕관 선택 경로: 슬롯 +2 및 PvP 패배 피해 2배, 남작 2칸', specialMechanics.crown.selected && specialMechanics.crown.slots === 7 && specialMechanics.crown.loss === 18 && specialMechanics.crown.usedSlots === 3, JSON.stringify(specialMechanics.crown));
  await p.evaluate(id => { const drag = (a, b) => { const A = document.querySelector(a), B = document.querySelector(b); if (!A || !B) return false; const d = new DataTransfer(), r = B.getBoundingClientRect(), at = { bubbles: true, cancelable: true, dataTransfer: d, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }; A.dispatchEvent(new DragEvent('dragstart', at)); B.dispatchEvent(new DragEvent('dragover', at)); B.dispatchEvent(new DragEvent('drop', at)); return true; }; drag('[data-cons="bias"]', `#sBoard [data-uid="${id}"]`); }, specialMechanics.bias.targetId);
  const biasUi = await p.evaluate(() => ({ picked: !!TL.state.sim.board.find(u => u.id === 'bias-test-0')?.bias, count: document.querySelector('[data-cons="bias"] .cons-count')?.textContent || '' }));
  ok('최애 선택기 끌어다 놓기 → 하트스틸 챔피언 지정', specialMechanics.bias.available === 1 && biasUi.picked && biasUi.count === '1/1명', JSON.stringify(biasUi));
  await p.evaluate(() => {
    const s = TL.state.sim; const u = s.board.find(x => x.bias);
    s.board = s.board.filter(x => x !== u); s.bench[0] = u; TL.views.sim.render();
  });
  const biasClear = await p.evaluate(() => {
    const s = TL.state.sim; const bench = s.bench[0];
    return { cleared: bench?.bias === false, capacity: s.cons.bias, battleHasBias: TL.views.sim._api.battleBoard(s.board).some(u => u.fx?.bias) };
  });
  ok('하트스틸 3→2명 감소 및 벤치 이동 시 최애 전투 효과 제거', biasClear.cleared && biasClear.capacity === 0 && !biasClear.battleHasBias, JSON.stringify(biasClear));
  ok('Composer 악기: 중복 등급 1개만 유지, 보유 등급 재등장 차단, 상점 첫 악기 유지', specialMechanics.instruments.generated === 1 && specialMechanics.instruments.duplicates === 1 && specialMechanics.instruments.ownedDuplicate === 0 && specialMechanics.instruments.keepsExistingSlot && specialMechanics.instruments.sanitizeKeepsFirst, JSON.stringify(specialMechanics.instruments));
  ok('말자하 신비로운 악기 1~5등급 모두 0골드 구매', JSON.stringify(specialMechanics.instruments.instrumentPrices.owned) === JSON.stringify([1,2,3,4,5]) && specialMechanics.instruments.instrumentPrices.goldAfter === specialMechanics.instruments.instrumentPrices.goldBefore && specialMechanics.instruments.instrumentPrices.goldAfter === 10, JSON.stringify(specialMechanics.instruments.instrumentPrices));
  const aimHighAudit = await p.evaluate(() => {
    const A = TL.views.sim._api;
    const champion = TL.data.champs().find(c => c.unlock && c.cost === 5 && !c.formOf);
    if (!champion) return { available:false };
    A.newGame({ encounter:'random', scenario:{ stage:4, round:1, hp:80, gold:50, level:7, xp:0, streak:0 } });
    const s = TL.state.sim;
    s.phase = 'planning'; s.board = []; s.bench = Array(9).fill(null);
    s.gold = 50; s.items = []; s.augFlags = { aimHigh:true };
    s.unlocked[champion.id] = true; s.pool[champion.id] = 100;
    s.shop = [champion.id, null, null, null, null];
    A.buy(0);
    const first = { gold:s.gold, itemCount:s.items.length, seen:(s.trk.aimHighSeen || []).slice() };
    s.shop = [champion.id, null, null, null, null];
    A.buy(0);
    const second = { gold:s.gold, itemCount:s.items.length, seen:(s.trk.aimHighSeen || []).slice() };
    return {
      available:true, champ:champion.id,
      firstGoldDelta:first.gold - 50 + champion.cost,
      firstItems:first.itemCount,
      secondGoldDelta:second.gold - first.gold + champion.cost,
      secondItems:second.itemCount,
      seen:first.seen
    };
  });
  ok('높은 곳을 향해: 첫 구매 골드 +7과 추천 아이템 1개만 지급', aimHighAudit.available && aimHighAudit.firstGoldDelta === 7 && aimHighAudit.firstItems === 1, JSON.stringify(aimHighAudit));
  ok('높은 곳을 향해: 같은 해금 챔피언 재구매 시 골드 +7만 지급', aimHighAudit.available && aimHighAudit.secondGoldDelta === 7 && aimHighAudit.secondItems === 1, JSON.stringify(aimHighAudit));
  const cloningAudit = await p.evaluate(() => {
    const A = TL.views.sim._api;
    const boardChamps = TL.data.champs().filter(c => c.cost === 3 && !c.formOf && !c.unlock).slice(0, 2);
    if (boardChamps.length !== 2) return { available:false };
    A.newGame({ encounter:'random', scenario:{ stage:2, round:1, hp:80, gold:0, level:4, xp:0, streak:0 } });
    const s = TL.state.sim; s.gold = 0;
    s.board = boardChamps.map((c,i) => ({ id:'clone-test-'+i, champ:c.id, star:1, pos:i, items:[] }));
    s.bench = Array(9).fill(null);
    const aug = TL.data.aug('cloning');
    const parsed = TL.augGrant.parse(aug);
    A.registerAugmentEffects(aug, parsed);
    A.fireAug('pcombat');
    return { available:true, gold:s.gold, boardCount:s.board.length, benchCount:s.bench.filter(Boolean).length, expectedCost:3 };
  });
  ok('복제 생성: 고유 챔피언 3명 미만이면 복사 대신 대상 코스트만큼 골드', cloningAudit.available && cloningAudit.gold === cloningAudit.expectedCost && cloningAudit.benchCount === 0, JSON.stringify(cloningAudit));
  const staleShopAudit = await p.evaluate(() => {
    const A = TL.views.sim._api;
    A.newGame({ encounter:'random', scenario:{ stage:3, round:2, hp:80, gold:30, level:5, xp:0, streak:0 } });
    const s = TL.state.sim; s.phase = 'planning';
    s.shop = ['champion-from-removed-set', null, null, null, null];
    A.buy(0);
    const staleChampionRemoved = s.shop[0] === null;
    s.shop = ['inst:99', null, null, null, null];
    A.buy(0);
    const invalidInstrumentRemoved = s.shop[0] === null && !(s.trk.instruments || []).includes(99);
    return { staleChampionRemoved, invalidInstrumentRemoved };
  });
  ok('오래된 세트의 상점 챔피언 구매 시 안전하게 카드 제거', staleShopAudit.staleChampionRemoved, JSON.stringify(staleShopAudit));
  ok('잘못된 등급의 신비로운 악기 구매 차단', staleShopAudit.invalidInstrumentRemoved, JSON.stringify(staleShopAudit));
  const baronCheck = await p.evaluate(() => {
    const results = [1,2,3].map(star => {
      const r = TL.battle.run(
        [{ champ: 'baron-nashor', star, pos: 10, items: [] }],
        [{ pos: 0, monster: { name: '훈련용 허수아비', hp: 5000000, ad: 100, ap: 100, as: 0.1, crit: 25, armor: 0, mr: 0, range: 1 } }],
        { record: true }
      );
      const u = r.units.find(x => x.champ === 'baron-nashor');
      const dummy = r.units.find(x => x.side === 'E' && x.monster);
      const cast = r.frames.some(f => (f.e || []).some(e => e[0] === 'c' && e[1] === 'P0'));
      return {
        star, dealt: u?.dealt || 0, cast, time: r.time,
        steal: {
          ad: 1 - (dummy?.baseAd || 0) / 100,
          ap: 1 - (dummy?.ap || 0) / 100,
          as: 1 - (dummy?.baseAs || 0) / 0.1,
          crit: 1 - (dummy?.crit || 0) / 25
        }
      };
    });
    return results;
  });
  const baronExpected = [0.05, 0.05, 0.30];
  const baronStealOK = baronCheck.every((r, i) => r.cast && r.dealt > 0 && ['ad','ap','as','crit'].every(k => Math.abs(r.steal[k] - baronExpected[i]) < 0.002));
  ok('내셔 남작: 1·2성 5%, 3성 30%의 첫 스킬 능력치 강탈', baronStealOK, JSON.stringify(baronCheck));
  const baronTraitText = await p.evaluate(() => { const t = TL.data.champ('baron-nashor').traits.map(n => TL.data.trait(n)).find(t => /one.?monster/i.test(t?.name || '')); return t ? JSON.stringify(t) + JSON.stringify(TL.data.eff(t.tiers?.[0]) || '') : ''; });
  ok('내셔 남작 원 몬스터 밴드 설명에 성급별 5%/5%/30% 표기', /5%\/5%\/30%/.test(baronTraitText));
  const augmentFlowCheck = await p.evaluate(() => {
    const A = TL.views.sim._api;
    A.newGame({ encounter:'random', scenario:{ stage:3, round:2, hp:80, gold:0, level:5, xp:0, streak:0 } });
    TL.go('sim'); let s = TL.state.sim; s.phase = 'planning'; s.shop = ['inst:1',null,null,null,null]; TL.views.sim.render(); // one at a time, as the shop offers them
    const card = document.querySelector('.inst'); const freeUi = !!card && /무료/.test(card.title) && !/\d/.test(card.querySelector('.coin')?.textContent?.replace('0', '') || '');
    [1,2,3,4,5].forEach(k => { s.shop = ['inst:' + k, null, null, null, null]; A.buy(0); });
    const instruments = s.trk?.instruments || [];
    const freeBuy = s.gold === 0 && instruments.join(',') === '1,2,3,4,5';

    A.newGame({ encounter:'random', scenario:{ stage:3, round:3, hp:80, gold:10, level:5, xp:0, streak:0 } });
    s = TL.state.sim; s.augments = [{ id:'capital-gains-ii', name:'Capital Gains II' }]; s.augFlags = { capitalGainsStored:20 };
    const cg = TL.data.aug('capital-gains-ii'); A.registerAugmentEffects(cg, TL.augGrant.parse(cg)); A.fireAug('atRound');
    const capitalGains = { gold:s.gold, stored:s.augFlags.capitalGainsStored };

    A.newGame({ encounter:'random', scenario:{ stage:3, round:2, hp:80, gold:10, level:5, xp:0, streak:0 } });
    s = TL.state.sim; s.board = []; s.bench = Array(9).fill(null); s.items = []; s.choices = []; s.enc = null; // no encounter gift in the count
    s.augments = ['carve-a-path','flowing-tears','death-by-a-thousand-cuts','woven-magic'].map(id => ({ id, name:TL.data.name(TL.data.aug(id)) }));
    A.applyTrack({ trk:{ physicalDamage:65000, manaSpent:7000, swiftstrikerAttacks:1000, units:[], dmg:0, beachCosts:[], captJoin:[] } }, true, true);
    const counters = { items:s.items.length, swords:s.items.filter(id => id === 'b-f-sword').length, tears:s.items.filter(id => id === 'tear-of-the-goddess').length,
      anvils:(s.anvils || []).length, gold:s.gold, mana:s.trk.augManaSpent, phys:s.trk.augPhysicalDamage, attacks:s.trk.augSwiftAttacks };
    return { freeUi, freeBuy, instruments, capitalGains, counters };
  });
  ok('말자하 신비로운 악기 1~5등급 전부 무료: 0G 구매 및 UI 표시', augmentFlowCheck.freeUi && augmentFlowCheck.freeBuy, JSON.stringify({freeUi:augmentFlowCheck.freeUi,freeBuy:augmentFlowCheck.freeBuy,instruments:augmentFlowCheck.instruments}));
  ok('Capital Gains II: 보유 골드가 아닌 누적 이자 20G의 125% 지급', augmentFlowCheck.capitalGains.gold === 35 && augmentFlowCheck.capitalGains.stored === 0, JSON.stringify(augmentFlowCheck.capitalGains));
  ok('증강 누적 조건: 물리 피해·마나·Swiftstriker 공격 보상 전부 지급', augmentFlowCheck.counters.swords >= 2 && augmentFlowCheck.counters.tears >= 2 && augmentFlowCheck.counters.items === 7 && augmentFlowCheck.counters.anvils === 2 && augmentFlowCheck.counters.gold === 24, JSON.stringify(augmentFlowCheck.counters));
  await p.click('#modalClose').catch(() => {});
  ok('상점 후보 챔피언 존재', await p.evaluate(() => TL.data.champs().some(c => c.cost <= 5 && !c.unlock)));
  const a19 = await p.evaluate(() => ({ total: TL.data.augs().length, slay: !!TL.data.aug('100-chance-of-slay'), star: TL.data.aug('star-power') }));
  ok('19.2 신규 증강 및 비활성 증강', a19.slay && a19.star?.status === 'disabled' && !(a19.star.rounds || []).length && a19.total === 368, JSON.stringify(a19));
  const augmentAudit = await p.evaluate(() => {
    const all = TL.data.augs(), active = all.filter(a => a.status !== 'disabled');
    const parse = id => TL.augGrant.parse(active.find(a => a.id === id));
    const ids = ['future-focused','three-steps-ahead','time-skip','crafted-crafting','cloning','giant-and-mighty','the-drop','the-drop-ii','battle-of-the-bands','challenger-s-grace','corrosion','healing-orbs','healing-orbs-ii','arcane-viktor-y','good-for-something','soul-awakening','capital-gains','strange-duet','strange-duet-ii','strange-duet-iii','mad-science','double-trouble','worth-the-wait','worth-the-wait-ii','augmented-power','invested-plus','prismatic-ticket','upward-mobility','loaded-dice','stats-on-stats','stats-on-stats-ii','slice-of-life','no-scout-no-pivot','aim-high','it-s-me-baby','capital-gains-ii','component-quest','level-up','carve-a-path','flowing-tears','focused-fire','early-learnings','rock-all-nite','weight-the-worth','death-by-a-thousand-cuts','woven-magic','kingslayer'];
    const parsed = Object.fromEntries(ids.map(id => { const p = parse(id); return [id, { grants:p.grants.length, triggers:p.triggers.length, buffs:p.buffs.length, flags:Object.keys(p.flags).length, skipped:p.skipped.length }]; }));
    const okIds = ['future-focused','three-steps-ahead','time-skip','crafted-crafting','giant-and-mighty','the-drop','the-drop-ii','battle-of-the-bands','challenger-s-grace','corrosion','healing-orbs','healing-orbs-ii','arcane-viktor-y','good-for-something','soul-awakening','capital-gains','strange-duet','strange-duet-ii','strange-duet-iii','mad-science','double-trouble','worth-the-wait','worth-the-wait-ii','augmented-power','invested-plus','prismatic-ticket','upward-mobility','loaded-dice','stats-on-stats','stats-on-stats-ii','slice-of-life','no-scout-no-pivot','aim-high','it-s-me-baby','capital-gains-ii','component-quest','level-up','carve-a-path','flowing-tears','focused-fire','early-learnings','rock-all-nite','weight-the-worth','death-by-a-thousand-cuts','woven-magic','kingslayer'];
    return { total:all.length, active:active.length, parserNoThrow:active.every(a => { try { TL.augGrant.parse(a); return true; } catch (_) { return false; } }), supported:parsed, knownSupported:okIds.every(id => parsed[id] && parsed[id].grants+parsed[id].triggers+parsed[id].buffs+parsed[id].flags > 0 && parsed[id].skipped === 0) };
  });
  ok('증강 전체 파서 전수 실행: 367개 예외 없음', augmentAudit.parserNoThrow && augmentAudit.active === 367 && augmentAudit.total === 368);
  ok('주요 증강 46종: 효과 정의 및 미해석 문장 0', augmentAudit.knownSupported, JSON.stringify(augmentAudit.supported));
  const augmentBattleAudit = await p.evaluate(() => {
    const arcane = TL.augGrant.parse(TL.data.aug('arcane-viktor-y'));
    const good = TL.augGrant.parse(TL.data.aug('good-for-something'));
    const enemy = { pos: 0, monster: { name:'대형 훈련용 허수아비', hp:50000000, ad:10000000, ap:0, as:5, armor:0, mr:0, range:1 } };
    const a = TL.battle.run([{ champ:'taric', star:1, pos:10, items:[] }], [{ ...enemy, monster: { ...enemy.monster, ad: 1, as: 1 } }], { pBuffs:arcane.buffs, record:true });
    const stunAt = sec => a.frames.some(f => Math.abs(f.t-sec)<0.01 && (f.e||[]).some(e => e[0] === 's'));
    const original = Math.random; let g;
    try { Math.random = () => 0; g = TL.battle.run([{ champ:'taric', star:1, pos:10, items:[] }], [enemy], { pBuffs:good.buffs, record:false }); }
    finally { Math.random = original; }
    return { arcane8:stunAt(8), arcane18:stunAt(18), goodGold:g?.stats?.P?.augGold, goodUnit:g?.units?.find(u=>u.side==='P'&&u.champ==='taric')?.alive };
  });
  ok('Arcane Viktor-y: 8초·18초 적 팀 기절 이벤트', augmentBattleAudit.arcane8 && augmentBattleAudit.arcane18, JSON.stringify(augmentBattleAudit));
  ok('Good For Something: 아이템 없는 아군 사망 시 45% 확률 골드 집계', augmentBattleAudit.goodGold === 1 && !augmentBattleAudit.goodUnit, JSON.stringify(augmentBattleAudit));
  const augmentEconomyEvents = await p.evaluate(() => {
    const A = TL.views.sim._api;
    const pick = id => {
      const a = TL.data.aug(id), [stage, round] = a.rounds[0].split('-').map(Number);
      A.newGame({ encounter:'random', scenario:{ stage, round, hp:80, gold:30, level:5, xp:0, streak:0 } });
      const s = TL.state.sim; s.phase='augment'; s.augTier=a.tier; s.augOffer=[id]; s.board=[]; s.bench=Array(9).fill(null); A.pickAug(id); return s;
    };
    let s = pick('stats-on-stats');
    const charmCount = () => ['is_ad','is_ap','is_as','is_crit','is_hp'].reduce((n,k)=>n+(s.cons[k]||0),0);
    const statsNow = charmCount(); s.round++; for(let i=0;i<5;i++) A.fireAug('rounds');
    const statsAfterFive = charmCount();
    s = pick('slice-of-life');
    const champCosts = () => [...s.board,...s.bench.filter(Boolean)].filter(u=>TL.data.champ(u.champ)).map(u=>({ cost:TL.data.champ(u.champ).cost, copies:({1:1,2:3,3:9,4:27})[u.star]||1 }));
    const sliceNow = champCosts(); s.stage++; s.round=1; A.fireAug('stage'); const sliceNext = champCosts();
    const sliceCopies = xs => xs.reduce((n,x)=>n+x.copies,0);
    s = pick('no-scout-no-pivot');
    const ch = TL.data.champs().find(x=>x.cost===1&&!x.unlock&&!x.formOf);
    const u = { id:'no-scout-lock-test', champ:ch.id, star:1, items:[], pos:10 };
    const swapChamp=TL.data.champs().find(x=>x.cost===1&&!x.unlock&&!x.formOf&&x.id!==ch.id); s.board=[u]; s.bench=Array(9).fill(null); s.bench[0]={id:'no-scout-swap-test',champ:swapChamp.id,star:1,items:[]}; s.bots=[];
    A.resolvePvp(false,1,{me:1,opp:1,pWin:0}); const goldAfterResolve=s.gold;
    const locked={flag:!!u.noScoutLocked,stacks:u.noScoutStacks||0,fx:A.battleBoard(s.board)[0]?.fx?.noScoutStacks||0};
    A.moveUnit(s.bench[0].id,{zone:'board',pos:10}); A.moveUnit(u.id,{zone:'bench',slot:0}); A.sell(u.id);
    return {statsNow,statsAfterFive,sliceNow,sliceNext,sliceNowCopies:sliceCopies(sliceNow),sliceNextCopies:sliceCopies(sliceNext),locked,stillOnBoard:s.board.includes(u),stillNotBenched:s.bench.every(x=>!x||x.id!==u.id),stillNotSold:s.gold===goldAfterResolve};
  });
  ok('Stats On Stats: 즉시 2개 + 5라운드 후 2개 소모품', augmentEconomyEvents.statsNow===2 && augmentEconomyEvents.statsAfterFive===4, JSON.stringify(augmentEconomyEvents));
  ok('Slice of Life: 선택 즉시 2개 및 다음 스테이지 2개 챔피언 지급', augmentEconomyEvents.sliceNowCopies===2 && augmentEconomyEvents.sliceNow.every(x=>x.cost===2) && augmentEconomyEvents.sliceNextCopies===4 && augmentEconomyEvents.sliceNext.filter(x=>x.cost===3).reduce((n,x)=>n+x.copies,0)===2, JSON.stringify(augmentEconomyEvents));
  ok('NO SCOUT NO PIVOT: 전투 후 고정 및 영구 스탯 스택 전달', augmentEconomyEvents.locked.flag && augmentEconomyEvents.locked.stacks===1 && augmentEconomyEvents.locked.fx===1 && augmentEconomyEvents.stillOnBoard && augmentEconomyEvents.stillNotBenched && augmentEconomyEvents.stillNotSold, JSON.stringify(augmentEconomyEvents));
  const augmentPurchaseAudit = await p.evaluate(() => {
    const A = TL.views.sim._api;
    const start = id => {
      const a=TL.data.aug(id), [stage,round]=a.rounds[0].split('-').map(Number);
      A.newGame({encounter:'random',scenario:{stage,round,hp:80,gold:100,level:5,xp:0,streak:0}});
      const s=TL.state.sim; s.phase='augment'; s.augTier=a.tier; s.augOffer=[id]; A.pickAug(id); return s;
    };
    let s=start('aim-high');
    const unlocks=TL.data.champs().filter(c=>c.unlock&&c.cost===5);
    const first=unlocks[0], second=unlocks.find(c=>c.id!==first?.id), itemStart=s.items.length;
    s.unlocked[first.id]=s.unlocked[second.id]=true; s.shop[0]=first.id; A.buy(0); s.shop[0]=second.id; A.buy(0);
    const aimHigh={gold:s.gold,claimed:s.trk.aimHighSeen||[],validItems:s.items.length===itemStart+2&&s.items.slice(itemStart).every(id=>TL.data.item(id))};
    s=start('it-s-me-baby');
    const taric=TL.data.champ('taric'); s.board=[{id:'championship-test',champ:'taric',star:1,pos:27,items:[]}]; s.bench=Array(9).fill(null);
    const bb=A.battleBoard(s.board), fx=bb[0]?.fx||{};
    const battle=TL.battle.run(bb,[{pos:0,monster:{name:'연습 허수아비',hp:5000000,ad:0,as:0.1,armor:0,mr:0,range:1}}],{record:false});
    const u=battle.units.find(x=>x.side==='P'&&x.champ==='taric');
    return {aimHigh,championship:{flag:!!fx.itsMeBaby,startPos:u?.startPos,asRatio:u?.as/u?.baseAs,carriedKills:fx.itsMeKills??null}};
  });
  ok('Aim High: 서로 다른 해금 5코스트 2회 구매 시 추천 아이템 2개 +14G', augmentPurchaseAudit.aimHigh.claimed.length===2 && new Set(augmentPurchaseAudit.aimHigh.claimed).size===2 && augmentPurchaseAudit.aimHigh.gold===104 && augmentPurchaseAudit.aimHigh.validItems, JSON.stringify(augmentPurchaseAudit.aimHigh));
  ok('It’s Me, Baby: 우하단 헥스에서 공속 +15% 전투 적용', augmentPurchaseAudit.championship.flag && augmentPurchaseAudit.championship.startPos===27 && Math.abs(augmentPurchaseAudit.championship.asRatio-1.15)<0.01, JSON.stringify(augmentPurchaseAudit.championship));
  await p.evaluate(() => TL.go('augments')); await p.waitForTimeout(80);
  ok('비활성 증강 표시', await p.evaluate(() => { const o = TL.data.aug('star-power'); return o.status === 'disabled' && !o.rounds.length; }));
  ok('대회 전용 UI 제거', await p.evaluate(() => !/D-\d+|대회 대비|점수표/.test(document.body.innerText)));
  // Riot's Set 19 Data Dragon provides a 256x152 splash per champion, separate from 128x128 square icons.
  const splashMap = await p.evaluate(() => ({ total: TL.data.champs().length, mapped: TL.data.champs().filter(c => /assets\/splashes\/|img\/tft-champion\//.test(TL.img.champSplash(c.id) || '')).length }));
  ok('공식 Set 19 가로 스플래시 매핑 (챔피언 전체)', splashMap.mapped === splashMap.total && splashMap.total >= 90, JSON.stringify(splashMap));
  await p.evaluate(() => { const A = TL.views.sim._api; A.newGame({ encounter: 'random', scenario: { stage: 3, round: 3, hp: 80, gold: 30, level: 5, xp: 0, streak: 0 } }); TL.go('sim'); });
  await p.waitForTimeout(100);
  const shopArt = await p.evaluate(() => { const frame = document.querySelector('#sShopPanel .sc .sc-art'); const img = frame?.querySelector('img'); const r = frame?.getBoundingClientRect(); return { frame: !!frame, splash: /assets\/splashes\/|img\/tft-champion\//.test(img?.getAttribute('src') || ''), ratio: r && r.width / r.height }; });
  ok('상점 챔피언 카드: 공식 스플래시 + 256:152 비율', shopArt.frame && shopArt.splash && Math.abs(shopArt.ratio - 208 / 123) < 0.02, JSON.stringify(shopArt));
  await p.evaluate(() => { const s = TL.state.sim; const c = TL.data.champs().find(x => x.cost <= 5 && !x.formOf); s.phase = 'carousel'; s.carousel = [{ champ: c.id, item: TL.data.items()[0].id }, { champ: c.id, item: TL.data.items()[1].id }, { champ: c.id, item: TL.data.items()[2].id }]; s.carouselOrder = null; TL.views.sim.render(); });
  await p.waitForTimeout(100);
  ok('회전초밥: 무대 위에 기물 3개와 아이템, 고를 수 있음', await p.evaluate(() => document.querySelectorAll('.cc-u:not(:disabled) .cc-tag .ii').length === 3 && document.querySelectorAll('.cc-p').length >= 2 && !document.querySelector('.carousel-shop')));
  await p.evaluate(() => TL.go('augments')); await p.click('#aRoll'); ok('증강 선택지 생성', (await p.$$('[data-pickaug]')).length === 3);
  await p.evaluate(() => TL.go('drill')); await p.click('[data-mode="gen"]'); await p.waitForTimeout(300); ok('상황 생성기 동작', (await p.$$('[data-gans]')).length >= 3);
  // meta comps (optional data file)
  const mc = await p.evaluate(() => { const M = TL.data.meta(); if (!M) return null; const badU = [], badI = []; M.comps.forEach(c => c.units.forEach(u => { if (!TL.data.champ(u.champ)) badU.push(u.champ); u.items.forEach(i => { if (!TL.data.item(i)) badI.push(i); }); })); return { n: M.comps.length, badU, badI }; });
  if (mc) {
    ok('메타 덱: 유닛·아이템 ID 모두 데이터와 일치', !mc.badU.length && !mc.badI.length, `${mc.n}개 · 불일치 유닛 ${mc.badU.slice(0, 5)} 아이템 ${mc.badI.slice(0, 5)}`);
    await p.evaluate(() => { TL.views.meta.setTab('stats'); TL.go('meta'); }); await p.waitForTimeout(150);
    const cards = (await p.$$('.mc')).length; ok('메타 덱 메뉴 렌더', cards > 0, cards + ' cards');
    await p.selectOption('#mTier', 'S'); await p.waitForTimeout(150);
    ok('메타 덱 등급 필터', await p.evaluate(() => [...document.querySelectorAll('.mc-tier')].every(e => e.textContent.trim() === 'S')));
    await p.click('[data-open]'); await p.waitForTimeout(100); ok('메타 덱 상세 열기', (await p.$$('.mc-detail')).length === 1);
    await p.click('[data-load]'); await p.click('#modalFoot button:has-text("불러오기")'); await p.waitForTimeout(300);
    ok('메타 덱 → 팀 빌더 불러오기', await p.evaluate(() => TL.current === 'builder' && TL.state.builder.board.length >= 5 && new Set(TL.state.builder.board.map(u => u.pos)).size === TL.state.builder.board.length));
  }
  // Both existing deck tabs must use current-patch data.
  const currentMeta = await p.evaluate(() => {
    const M = TL.data.meta(), T = TL.data.tierDecks();
    const tiers = Object.fromEntries(['S','A','B','C','D'].map(k => [k, M.comps.filter(c => c.tier === k).length]));
    const badUnits = [], badItems = [], badTraits = [];
    M.comps.forEach(c => {
      c.units.forEach(u => { if (!TL.data.champ(u.champ)) badUnits.push(u.champ); (u.items || []).forEach(i => { if (!TL.data.item(i)) badItems.push(i); }); });
      (c.traits || []).forEach(t => { if (!TL.data.trait(t.name)) badTraits.push(t.name); });
    });
    return {
      tierPatch: T?.meta?.patch, statsPatch: M?.meta?.patch,
      tierCount: T?.decks?.length, statsCount: M?.comps?.length,
      statsSource: M?.meta?.source?.[0], tiers,
      lowPick: M.comps.filter(c => c.lowPick).length,
      badUnits, badItems, badTraits
    };
  });
  ok('기존 티어덱·통계덱 데이터 모두 19.2b', currentMeta.tierPatch === '19.2b' && currentMeta.statsPatch === '19.2b' && currentMeta.tierCount >= 10 && currentMeta.statsCount === 48, JSON.stringify(currentMeta));
  ok('통계덱에 C/D 하위권 및 저픽률 조합 포함', currentMeta.tiers.C >= 5 && currentMeta.tiers.D >= 10 && currentMeta.lowPick >= 10, JSON.stringify({tiers:currentMeta.tiers,lowPick:currentMeta.lowPick}));
  ok('통계덱 챔피언·아이템·특성 ID 전체 일치', !currentMeta.badUnits.length && !currentMeta.badItems.length && !currentMeta.badTraits.length, JSON.stringify({units:currentMeta.badUnits.slice(0,4),items:currentMeta.badItems.slice(0,4),traits:currentMeta.badTraits.slice(0,4)}));
  await p.evaluate(() => { TL.views.meta.setTab('tier'); TL.go('meta'); }); await p.waitForTimeout(150);
  ok('기존 메타 화면은 티어덱/통계덱 두 탭만 표시', (await p.$$('[data-mtab]')).length === 2);
  await p.evaluate(() => { TL.views.meta.setTab('stats'); TL.go('meta'); }); await p.waitForTimeout(150);
  await p.selectOption('#mTier', 'all'); await p.waitForTimeout(150); // the S filter from above
  ok('통계덱 화면에 48개 조합 표시', (await p.$$('#mList .mc')).length === 48);
  // tier decks (Blitz): ids, positions, UI, load at level
  const td = await p.evaluate(() => { const T = TL.data.tierDecks(); if (!T) return null; const bad = []; let lv = 0, dup = 0;
    T.decks.forEach(d => { d.units.forEach(u => { if (!TL.data.champ(u.champ)) bad.push(u.champ); u.items.forEach(i => { if (i !== 'any-emblem' && !TL.data.item(i)) bad.push(i); }); });
      Object.values(d.levels).forEach(L => { lv++; const ps = L.board.map(x => x.pos); if (new Set(ps).size !== ps.length || ps.some(x => x < 0 || x > 27)) dup++; L.board.forEach(x => { if (!TL.data.champ(x.champ)) bad.push(x.champ); }); });
      const finalPos = d.final.map(x => x.pos); if (new Set(finalPos).size !== finalPos.length || finalPos.some(x => !Number.isInteger(x) || x < 0 || x > 27)) dup++;
      d.augments.forEach(a => { if (!TL.data.aug(a)) bad.push(a); }); });
    return { n: T.decks.length, bad, lv, dup, tiers: [...new Set(T.decks.map(d => d.tier))].join('') }; });
  if (td) {
    ok('티어덱: 유닛·아이템·증강 ID 일치 + 레벨별·최종 배치 칸 유효(중복·빈 칸 없음)', !td.bad.length && !td.dup && td.lv > td.n, JSON.stringify(td).slice(0, 200));
    await p.evaluate(() => { TL.views.meta.setTab('tier'); TL.go('meta'); }); await p.waitForTimeout(200);
    ok('티어덱 탭 렌더 (등급 줄 + 덱 카드 + 유닛 아래 아이템)', (await p.$$('.td-tier')).length >= 2 && (await p.$$('.mc.td')).length === td.n && (await p.$$('.td-u .uitems .ii, .td-u .uitems img')).length > 20);
    await p.click('[data-tdopen]'); await p.waitForTimeout(150);
    ok('티어덱 상세: 레벨 탭 + 보드 + 유닛별 아이템', (await p.$$('[data-tdlv]')).length >= 3 && (await p.$$('.td-board .hex.occ')).length >= 4 && (await p.$$('.td-items')).length >= 3);
    const lvBtn = await p.$('[data-tdlv$="|6"]'); if (lvBtn) { await lvBtn.click(); await p.waitForTimeout(120); }
    const want = await p.evaluate(() => { const b = document.querySelector('[data-tdboard]'); const [id, k] = b.dataset.tdboard.split('|'); const d = TL.data.tierDecks().decks.find(x => x.id === id); return { k, shown: document.querySelectorAll('.td-board .hex.occ').length, pos: TL.views.meta.boardUnits(d, k).map(x => x.champ + '@' + x.pos).sort() }; });
    await p.click('[data-tdload]'); await p.click('#modalFoot button:has-text("불러오기")'); await p.waitForTimeout(300);
    const got = await p.evaluate(() => TL.state.builder.board.map(u => u.champ + '@' + u.pos).sort());
    ok('티어덱 레벨 배치 → 팀 빌더 (화면의 칸 위치 그대로)', JSON.stringify(got) === JSON.stringify(want.pos) && got.length === want.shown, want.k + ' ' + got.length);
    // Opponent tracker: the last three opponents do not come back, also in the next stage
    const matchup = await p.evaluate(() => { const A = TL.views.sim._api; A.newGame({ encounter: 'random', scenario: { stage: 3, round: 2, hp: 80, gold: 20, level: 5, xp: 0, streak: 0 } }); const s = TL.state.sim;
      const initial = A.possibleOpponents(); s.met = { me: [0] }; const after = A.possibleOpponents(); const picked = A.pickOpp();
      s.met = { me: [0, 1, 2, 3] }; s.stage = 4; const reset = A.possibleOpponents(); return { initial: initial.length, after: after.length, excludes: !after.includes(0), picked, reset: reset.length }; });
    ok('상대 추적 후보: 최근에 만난 세 명은 제외, 스테이지가 넘어가도 유지', matchup.initial === 7 && matchup.after === 6 && matchup.excludes && matchup.picked !== 0 && matchup.reset === 4, JSON.stringify(matchup));
    // battle engine + bots on tier decks
    const bt = await p.evaluate(() => { const A = TL.views.sim._api; A.newGame({ encounter: 'random', scenario: { stage: 4, round: 2, hp: 70, gold: 30, level: 7, xp: 0, streak: 0 } }); const s = TL.state.sim; const decksOk = s.bots.filter(b => b.deck).length >= 5 && s.bots.filter(b => b.deck).every(b => TL.data.tierDecks().decks.some(d => d.id === b.deck));
      const bb = A.botBoard(s.bots[0]); const r = TL.battle.run(bb, A.botBoard(s.bots[1]));
      return { decksOk, units: bb.length, items: bb.reduce((a, u) => a + u.items.length, 0), winner: r.winner, frames: r.frames.length, dealt: r.units.reduce((a, u) => a + u.dealt, 0) }; });
    await p.evaluate(() => { const A = TL.views.sim._api; A.newGame({ encounter: 'random', scenario: { stage: 3, round: 2, hp: 80, gold: 20, level: 5, xp: 0, streak: 0 } }); const s = TL.state.sim; s.phase = 'planning'; s.nextOpp = A.pickOpp(); TL.go('sim'); }); await p.waitForTimeout(150);
    const matchupRows = await p.$$('.hud-score .hp.possible');
    const expectedMatchups = await p.evaluate(() => TL.views.sim._api.possibleOpponents().length);
    ok('플레이어 목록 (8명 + 다음 상대 검 표시)', (await p.$$('.hud-score .hp')).length === 8 && matchupRows.length === expectedMatchups && expectedMatchups >= 2);
    await p.click('.hud-score .hp.possible'); await p.waitForTimeout(150);
    ok('원작형 정찰: 중앙 보드 전환 + 9칸 대기석', await p.isVisible('.gf-board.is-scouting') && (await p.$$('#sBoard .hex.occ')).length >= 3 && (await p.$$('#sBench .slot')).length === 9 && await p.isVisible('#sGoField') && !(await p.$('#sShopPanel')) && !(await p.$('.scout-boardbar')));
    const scoutBefore = await p.$eval('.hud-score .hp.scouted', e => e.dataset.scout);
    await p.click('#sBoard .hex.occ', { button: 'right' }); await p.waitForTimeout(100);
    ok('상대 보드 챔피언 클릭 상세', await p.isVisible('#sSel .uc') && (await p.$$('#sSel .uc-cell')).length >= 1 && (await p.innerText('#sSel .uc')).length > 20);
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    const nextCandidate = await p.$$('.hud-score .hp.possible');
    if (nextCandidate.length > 1) { await nextCandidate[1].click(); await p.waitForTimeout(100); }
    const scoutAfter = await p.$eval('.hud-score .hp.scouted', e => e.dataset.scout);
    ok('오른쪽 플레이어 클릭으로 정찰 대상 전환', nextCandidate.length > 1 ? scoutBefore !== scoutAfter : scoutBefore.length > 0);
    await p.click('[data-scout-self]'); await p.waitForTimeout(100);
    ok('내 플레이어 행 클릭 → 원래 전장 복귀', !(await p.$('.gf-board.is-scouting')));
    await p.evaluate(() => { TL.views.sim._api.fight(); }); await p.waitForTimeout(400);
    ok('실전 전투 화면 (아레나 + 유닛 + 시간)', (await p.$$('#sArena .ar-u')).length >= 4 && /s/.test(await p.innerText('.ar-time')));
    await p.$eval('[data-sp="skip"]', e => e.click()); await p.waitForTimeout(150);
    ok('전투 종료 → 결과 + 피해량 미터', (await p.evaluate(() => new Set([...document.querySelectorAll('#sArena .ar-u:not(.dead)')].map(n => n.classList.contains('en'))).size <= 1)) && (await p.evaluate(() => { document.querySelector('#sRecap').click(); return document.querySelectorAll('#sMeter .dm-row').length; })) >= 1);
    await p.evaluate(() => { TL.views.sim._api.finishBattle(); }); await p.waitForTimeout(150);
    const h = await p.evaluate(() => TL.state.sim.history.at(-1));
    ok('결과 적용 → PvP 기록(상대 이름·전투 엔진)', h.type === 'pvp' && h.battle && /Bot/.test(h.vs), JSON.stringify(h));
    ok('시뮬레이터 봇 = 기존 티어덱 19.2b 조합·상황별 선택 + 4-2 보드·아이템 + 전투 엔진', bt.decksOk && bt.units >= 6 && bt.items >= 4 && ['P', 'E', 'draw'].includes(bt.winner) && bt.frames > 10 && bt.dealt > 1000, JSON.stringify(bt));
  }
  ok('챔피언 초상화 에셋 (현재 데이터 전체)', await p.evaluate(() => TL.data.champs().every(c => TL.img.champ(c.id))));
  ok('JS 오류 없음', !errs.length, errs.slice(0, 3).join(' | '));
  console.log(`\n${res.filter(Boolean).length}/${res.length} passed`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})();
