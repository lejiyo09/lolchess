/* Game Simulator — round-by-round economy/shop/level practice.
   Real-rule parts (from data/game-rules.json & shop-odds.json): income, interest, streak gold, XP table, shop odds,
   pool sizes, sell values, stage damage, round structure, augment rounds, 3-copy upgrades, item recipes.
   Training-model parts (clearly labeled in UI): PvE loot, carousel offers, augment tier roll, other players' pool usage.
   Combat (default '실전 전투'): js/battle.js hex auto-battle on real champion stats / ability numbers / item stats / trait
   values; the 7 opponents play live tier decks (data/tier-decks.json, Blitz) with the real per-level boards & positions,
   matchmaking avoids recent opponents, bots also fight each other, lobby HP list + scouting. Older modes kept:
   'auto' (power-model estimate) and 'manual' (enter results). */
'use strict';
(function (TL) {
  const V = {};
  const E = TL.engine;
  const S = () => TL.state.sim;
  let hypeFx = null, sel = null, calcTarget = null, liveRes = null, livePlayer = null, toolsOpen = false, scoutTarget = null, away = null /* round whose stage the player has left to look at their own field */, lastPhase = null, targetTraitFilter = 'all';
  let plannerCacheBundle = null, plannerCache = null;
  function plannerData() {
    const bundle = TL.data.bundle();
    if (!plannerCache || plannerCacheBundle !== bundle) {
      const champions = TL.data.champs().filter(c => !c.formOf);
      const traits = TL.data.traits()
        .filter(t => t.type !== 'unique' && Array.isArray(t.champions) && t.champions.length)
        .sort((a,b) => TL.data.tn(a.name).localeCompare(TL.data.tn(b.name), 'ko'));
      plannerCacheBundle = bundle;
      plannerCache = {
        champions,
        validChampIds: new Set(champions.map(c => c.id)),
        unlockableChampions: champions.filter(c => c.unlock),
        traits,
        champByName: new Map(champions.map(c => [c.name, c]))
      };
    }
    return plannerCache;
  }
  // 게임 화면 모드: 시뮬레이터에서 앱 헤더를 숨기고 사이드 메뉴를 아이콘 레일로 접어 실제 인게임처럼 넓게 쓴다 (기본 켜짐)
  const simImm = () => TL.state.settings.simImm !== false;
  const BOT_NAMES = ['Bot A', 'Bot B', 'Bot C', 'Bot D', 'Bot E', 'Bot F', 'Bot G'];
  const COSTW = { 1: 1, 2: 1.25, 3: 1.6, 4: 2.1, 5: 2.7, 7: 3.6 }, STARW = { 1: 1, 2: 1.8, 3: 3.2 };

  /* ---------- helpers ---------- */
  const rid = () => `${S().stage}-${S().round}`;
  const extra = () => S().extra ||= []; // champions the bench had no place for: they stand at the left of the board (seatExtra) and count as benched
  const benched = () => [...S().bench.filter(Boolean), ...extra()];
  const units = () => [...S().board, ...benched()];
  const findU = id => units().find(u => u.id === id);
  const slotCost = u => u && u.champ === BARON ? 2 : 1;
  const usedTeamSlots = (board = S().board) => (board || []).reduce((n, u) => n + slotCost(u), 0);
  const maxTeamSlots = () => { syncPersistentAugments(); if (S().augFlags?.sizeOne) return 1; return baseCap() + Math.max(0, Number(S().augFlags?.teamSize) || 0); };
  const cap = () => maxTeamSlots();
  const TRS = (b, o = {}) => E.traits(b, { collab: (S() && S().collab) || [], ...o }); // traits with this game's Collab champions
  const shopPool = () => TL.data.champs().filter(c => (c.cost <= 5 || c.cost === 7) && !c.formOf && (!c.unlock || S().unlocked[c.id])); // 19.1: unlocked 7-costs join the legendary (5-cost) pool, 9 copies
  const BARON = 'baron-nashor';
  const baseCap = () => E.cap(S().level, S().board);
  function log(t, type = '') { S().log.unshift({ r: rid(), t, type }); S().log = S().log.slice(0, 250); }
  function poolLeftObj() {
    const s = S();
    return { get: id => s.pool[id] || 0, tierTotal: cost => TL.sum(shopPool().filter(c => c.cost === cost).map(c => s.pool[c.id] || 0)) };
  }
  const baseId = id => TL.data.baseId(id); // forms (Seraphine's stages, Sona's bands) are copies of the same champion
  function ownedCopies(cid) { return TL.sum(units().filter(u => baseId(u.champ) === baseId(cid)).map(u => E.copies(u.star))); }

  /* ---------- new game ---------- */
  function newGame(opts = {}) {
    lastFight = null; meterOpen = false; meterNow = null;
    scoutTarget = null; away = null; TL.unlockCard?.clear();
    const R = TL.data.rules(), tacs = TL.tactician.deal(BOT_NAMES.length);
    const pool = {}; TL.data.champs().forEach(c => { const p = E.poolSize(c.cost); pool[c.id] = p == null ? 0 : p; });
    TL.state.sim = {
      id: TL.uid('g'), startedAt: new Date().toISOString(), dataVersion: TL.data.patch().dataVersion,
      stage: 1, round: 1, phase: 'carousel', enc: null, augPlan: [null, null, null], augRerollsMax: 1, augRerolls: 0, freeRerolls: 0, hp: R.startingHp || 100, gold: 0, level: 1, xp: 0, streak: 0, lastResult: null,
      shop: [null, null, null, null, null], locked: false, board: [], bench: Array(R.benchSize || 9).fill(null), extra: [], items: [],
      augments: [], augOffer: [], augRerolled: false, pool, botsHeld: {}, botDiff: opts.botDiff || TL.state.settings.botDiff || 'max', bots: BOT_NAMES.map((n, i) => ({ name: n, tac: tacs[i], ...TL.tactician.dealLook(), hp: 100, alive: true })),
      unlocked: {}, guaranteed: [], carousel: [], history: [], log: [], cons: consInit(), choices: [], anvils: [], decisions: [], levelLog: [{ level: 1, r: '1-1' }],
      stats: { rollGold: 0, rolls: 0, xpGold: 0, xpBuys: 0, buys: 0, sells: 0, interest: 0, streakGold: 0, winGold: 0, passive: 0, damage: 0, wins: 0, losses: 0, goldStarts: [] },
      combatMode: opts.combatMode || 'battle', contest: { champ: null, players: 0 }, placement: null, roundStart: null, pendingCheckpoint: null, rankedSession: opts.ranked ? { startedAt: new Date().toISOString(), applied: false, season: 'Set 19 · Prismatic Tour' } : null,
    };
    TL.state.sim.collab = Array.isArray(opts.collab) ? opts.collab.slice() : pickCollab();
    assignDecks();
    if (opts.ranked && TL.views.ranked && TL.views.ranked.assignBots) TL.views.ranked.assignBots(TL.state.sim);
    const enc = startEncounter(opts.encounter);
    if (opts.scenario) applyScenario(opts.scenario);
    else if (hasStage1Encounter()) { TL.state.sim.phase = 'encounter'; applyEncounterStart(enc); log(`게임 시작 — 1-1 조우자: ${enc ? TL.data.name(enc) + (enc.host ? ' (' + (enc.hostKo || enc.host) + ')' : '') : '없음'}`, 'sys'); }
    else { genCarousel(); log('게임 시작 — 1-1 공동 선택: 챔피언 1명을 고르세요.', 'sys'); }
    TL.save();
  }
  function applyScenario(sc) {
    const s = S();
    s.stage = sc.stage; s.round = sc.round; s.hp = sc.hp; s.gold = sc.gold; s.level = sc.level; s.xp = sc.xp || 0; s.streak = sc.streak || 0;
    s.levelLog = [{ level: s.level, r: rid() }];
    // random board appropriate to level using real shop odds; stars by stage (training model)
    const odds = E.oddsRow(s.level); const n = Math.min(s.level, 9);
    for (let i = 0; i < n; i++) {
      const cost = rollTier(odds); const list = shopPool().filter(c => c.cost === cost && s.pool[c.id] >= 3); if (!list.length) continue;
      const c = TL.pick(list); const star = Math.random() < Math.min(0.75, 0.15 * s.stage) ? 2 : 1; s.pool[c.id] -= E.copies(star);
      s.board.push({ id: TL.uid('u'), champ: c.id, star, items: [], pos: pickPos(c) });
    }
    const comps = TL.data.items().filter(i => i.type === 'component' && !['spatula', 'frying-pan'].includes(i.id));
    for (let i = 0; i < Math.max(2, s.stage * 2 - 1); i++) s.items.push(TL.pick(comps).id);
    botsFastForward(sc.stage, sc.round, sc.hp);
    botsTick(true);
    s.phase = 'planning'; startPlanning(true); botsTurn();
    if (E.roundType(s.stage, s.round) === 'pvp') s.nextOpp = pickOpp();
    log(`시나리오 시작: ${rid()} · 체력 ${s.hp} · ${s.gold}G · Lv${s.level} (보드/아이템은 무작위 생성)${encOf() ? ' · 조우자 ' + TL.data.name(encOf()) : ''}`, 'sys');
  }
  function pickPos(c) {
    const used = new Set(S().board.map(u => u.pos));
    const front = /Tank|Fighter/.test(c.role); const rows = front ? [0, 1, 2, 3] : [3, 2, 1, 0];
    for (const r of rows) for (const col of TL.shuffle([0, 1, 2, 3, 4, 5, 6])) { const p = r * 7 + col; if (!used.has(p)) return p; }
    return 0;
  }
  function rollTier(odds) { let r = Math.random() * 100, acc = 0; for (let i = 0; i < odds.length; i++) { acc += odds[i]; if (r < acc) return i + 1; } return 1; }

  /* ---------- Opening Encounter (1-1) — data/encounters.json + game-rules (Set 19 live tables) ---------- */
  const rid10 = () => S().stage * 10 + S().round; // compare rounds like 46 = 4-6
  function weighted(list, wf) { const tot = TL.sum(list.map(wf)); let r = Math.random() * tot; for (const x of list) { r -= wf(x); if (r < 0) return x; } return list[list.length - 1]; }
  const encOf = () => (S().enc ? TL.data.encounters().find(e => e.id === S().enc.id) : null);
  const effOf = () => (encOf() || {}).effect || {};
  function hasStage1Encounter() { return (TL.data.rules().rounds?.stage1 || [])[0] === 'encounter'; }
  function augPlan(enc) {
    const seqs = TL.data.rules().augmentTierSequences;
    let plan = seqs && seqs.length ? weighted(seqs, x => x.w).t.slice() : [null, null, null];
    const ov = enc?.effect?.tiers; if (ov) plan = plan.map((t, i) => ov[i] || t);
    return plan;
  }
  const comps = () => TL.data.items().filter(i => i.type === 'component' && !['spatula', 'frying-pan'].includes(i.id));
  function grantChamp(cid, star = 1, more = {}) {
    cid = baseId(cid); const s = S(); const c = TL.data.champ(cid); if (!c) return null;
    const u = seatUnit({ id: TL.uid('u'), champ: cid, star, items: [], ...more }); s.pool[cid] = Math.max(0, (s.pool[cid] || 0) - E.copies(star)); return u;
  }
  const randChamp = (cost, filter = () => true) => { const s = S(); const l = TL.data.champs().filter(c => c.cost === cost && !c.unlock && !c.formOf && (s.pool[c.id] || 0) > 0 && filter(c)); return l.length ? TL.pick(l) : null; };
  function grantItems(list, why) {
    const s = S(); const got = [];
    const pickOf = kind => {
      if (kind === 'component' || kind === 'component-anvil') return TL.pick(comps()).id;
      if (kind === 'completed' || kind === 'completed-anvil') return TL.pick(TL.data.items().filter(i => i.type === 'completed' && i.id !== TL.THIEF)).id;
      if (kind === 'emblem') return (TL.pick(TL.data.items().filter(i => i.type === 'emblem')) || {}).id;
      if (kind === 'radiant' || kind === 'random-radiant') return (TL.pick(itemPool('radiant')) || {}).id;
      if (kind === 'radiant-thiefs-gloves') return (TL.data.items().find(i => /thief/i.test(i.name) && i.type === 'radiant') || {}).id;
      return TL.data.item(kind) ? kind : null;
    };
    list.forEach(([kind, n]) => {
      if (kind === 'gold') { s.gold += n; got.push(`${n}G`); return; }
      if (/^(unique|random)-(\d)cost$/.test(kind)) { const cost = +kind.match(/(\d)cost/)[1]; const seen = new Set(); for (let k = 0; k < n; k++) { const c = randChamp(cost, x => !kind.startsWith('unique') || !seen.has(x.id)); if (c && grantChamp(c.id)) { seen.add(c.id); got.push(c.name); } } return; }
      for (let k = 0; k < n; k++) { const id = pickOf(kind); if (id) { s.items.push(id); got.push(TL.data.itn(id)); } }
    });
    if (got.length) log(`${why}: ${got.join(', ')}`, 'item');
    merge(); return got;
  }
  function startEncounter(choice) {
    const s = S(); const all = TL.data.encounters();
    const enc = (choice && choice !== 'random' && all.find(e => e.id === choice)) || (all.length ? weighted(all, e => e.odds) : null);
    const R = TL.data.rules();
    s.enc = { id: enc?.id || null, combats: 0, carousels: 0, beatDone: false, granted: [] };
    s.augPlan = augPlan(enc);
    s.augRerollsMax = 1 + ((enc?.effect?.type === 'augment-rerolls') ? (enc.effect.extra || 1) : 0);
    if (enc?.effect?.type === 'gold-subscription' && R.goldSubscription) s.enc.goldRow = weighted(R.goldSubscription, r => r.odds).byStage;
    return enc;
  }
  function applyEncounterStart(enc) {
    const s = S(); const eff = enc?.effect || {};
    // starting champion: random 1-cost by default (inferred from "your starting champion" encounter text)
    if (eff.type !== 'prismatic-tour') {
      const c = randChamp(eff.type === 'starting-champion' && eff.cost ? eff.cost : 1);
      const u = c && grantChamp(c.id, eff.type === 'starting-champion' && eff.star ? eff.star : 1);
      if (u) { s.enc.startingChamp = c.id; s.enc.granted.push(`시작 챔피언 ${TL.data.name(c)}${u.star > 1 ? ' ' + u.star + '성' : ''}`); }
    } else {
      const seen = new Set();
      for (let k = 0; k < (eff.units || 3); k++) { const c = randChamp(1, x => x.traits.some(t => (eff.bands || []).includes(t)) && !seen.has(x.id)); if (c && grantChamp(c.id)) { seen.add(c.id); s.enc.granted.push(TL.data.name(c)); } }
      s.enc.startingChamp = [...seen][0] || null;
    }
    if (eff.type === 'grant' && eff.at === 'start') s.enc.granted.push(...grantItems(eff.items, `조우자 ${TL.data.name(enc)}`));
    if (eff.type === 'star-attraction') {
      const gift = () => { const c = randChamp(eff.cost || 5), l = c ? suited(c.id).filter(i => !NOGIFT.includes(i)) : []; return c && { c, it: TL.data.item(TL.pick(l.length ? l : suited(c.id))) }; };
      (s.bots || []).forEach(b => { const g = !b.mirror && gift(); if (g) b.guest = { id: TL.uid('b'), champ: g.c.id, star: 1, items: [g.it.id], stand: true }; }); const { c, it } = gift() || {};
      if (c) { const u = grantChamp(c.id, 1, { lockedUntil: eff.fieldableFrom || '4-6', stand: true }); if (u) { u.items = [it.id]; s.enc.granted.push(`${TL.data.name(c)} + ${TL.data.name(it)} (${eff.fieldableFrom} 전 배치 불가)`); } }
    }
    if (s.enc.goldRow) { s.gold += s.enc.goldRow[0] || 0; if (s.enc.goldRow[0]) s.enc.granted.push(`Stage 1 골드 +${s.enc.goldRow[0]}`); }
  }
  function stageStartEffects() { // called at x-1 planning
    const s = S(); const eff = effOf();
    if (s.enc?.goldRow) { const g = s.enc.goldRow[Math.min(s.stage, s.enc.goldRow.length) - 1] || 0; if (g) { s.gold += g; log(`조우자 Gold Subscription: Stage ${s.stage} +${g}G`, 'gold'); } }
    if (eff.type === 'reroll-subscription') { const n = eff.count || 2; s.freeRerolls = (s.freeRerolls || 0) + n; log(`조우자 Reroll Subscription: 무료 새로고침 +${n}${eff.count ? '' : ' (횟수 미공개 · 훈련값)'}`, 'roll'); }
  }
  function roundEffects() { // called at every planning start
    const s = S(); const eff = effOf(); const r = rid();
    if (eff.type === 'grant' && eff.at === r) grantItems(eff.items, `조우자 ${TL.data.name(encOf())} (${r})`);
  }
  function combatTick() { // every combat (PvE or PvP)
    const s = S(); const eff = effOf(); if (!s.enc) return; s.enc.combats++;
    if (eff.type === 'superstar' && s.enc.startingChamp && s.enc.combats % (eff.every || 3) === 0) { if (grantChamp(s.enc.startingChamp)) { log(`조우자 슈퍼스타: ${TL.data.name(TL.data.champ(s.enc.startingChamp))} 복사본 +1`, 'item'); merge(); } }
  }
  function beatDropCheck() {
    const s = S(); const eff = effOf(); const R = TL.data.rules();
    if (eff.type !== 'beat-drop' || s.enc.beatDone || s.hp > (eff.hp || 40) || s.hp <= 0 || !R.beatDrop) return;
    s.enc.beatDone = true;
    const q = Math.random() * 100 < R.beatDrop.high.chance ? 'high' : 'standard'; const roll = weighted(R.beatDrop[q].rolls, x => x[0]);
    grantItems(roll[1], `조우자 Beat Drop (체력 ${eff.hp || 40} 이하 · ${q === 'high' ? '고품질' : '일반'})`);
  }
  function xpNeed(level) { if (level === 10 && S().trk && S().trk.beast) return (M19().guFeng || {}).beast?.lv11Xp ?? 999; const n = E.xpToNext(level); if (n == null) return null; const ch = effOf().type === 'cheaper-levels' ? (effOf().xp || 2) : 0; return Math.max(0, n - ch); }

  /* ---------- shop ---------- */
  function drawChamp(level, excludeCounts = {}) {
    const odds = E.oddsRow(level);
    for (let tries = 0; tries < 12; tries++) {
      const cost = rollTier(odds);
      const list = shopPool().filter(c => (c.cost === cost || (cost === 5 && c.cost === 7)) && !maxed(c.id)); const w = list.map(c => Math.max(0, (S().pool[c.id] || 0) - (excludeCounts[c.id] || 0)));
      const tot = TL.sum(w); if (!tot) continue;
      let r = Math.random() * tot; for (let i = 0; i < list.length; i++) { r -= w[i]; if (r < 0) return list[i].id; }
    }
    return null;
  }
  const maxed = (cid, own = units()) => own.some(u => u.star >= 3 && baseId(u.champ) === baseId(cid)); // a champion you have at three stars no longer comes up in your shop
  function refreshShop() {
    const s = S(); const shown = {}; s.guaranteed = s.guaranteed.filter(id => !maxed(id));
    s.shop = Array.from({ length: 5 }, () => { const id = drawChamp(s.level, shown); if (id) shown[id] = (shown[id] || 0) + 1; return id; });
    if (s.guaranteed.length) { const g = s.guaranteed.shift(); if ((s.pool[g] || 0) > 0) { s.shop[4] = g; /* always the last card */ log(`해금 보장: ${TL.data.name(TL.data.champ(g))} 상점 등장`, 'sys'); } }
    instrumentShop();
  }
  function ticketRerollBonus(s) { if (s.augFlags?.prismaticTicket && Math.random() < 0.45) { s.freeRerolls = (s.freeRerolls || 0) + 1; log('프리즘 티켓: 무료 새로고침 +1', 'aug'); } }
  function reroll() {
    const s = S(); if (!shopOK()) return;
    if (s.stage < 2 || (s.stage === 2 && s.round < 4)) trk().preRolls++; // Seraphine: rerolls before the Stage 2 carousel (2-4)
    const cost = TL.data.rules().rerollCost ?? 2; if (s.freeRerolls > 0 || s.gold >= cost) s.rolledAt = rid();
    if (s.freeRerolls > 0) { s.freeRerolls--; s.stats.rolls++; s.locked = false; refreshShop(); ticketRerollBonus(s); cheatStep('r'); log(`무료 새로고침 (남은 ${s.freeRerolls})`, 'roll'); TL.save(); render(); return; }
    if (s.gold < cost) return TL.toast(`골드 부족 (새로고침 ${cost}G)`, 'err');
    s.gold -= cost; s.stats.rollGold += cost; s.stats.rolls++; s.locked = false; refreshShop(); ticketRerollBonus(s); cheatStep('r'); log(`새로고침 −${cost}G`, 'roll'); TL.save(); render();
  }
  function buyXp() {
    const s = S(); if (!shopOK()) return;
    const R = TL.data.rules(); const cost = Math.max(0, (R.xpBuyCost ?? 4) - Math.max(0, Number(s.augFlags?.xpCostReduction) || 0));
    if (s.level >= (R.maxLevelByXp || 10) + (trk().beast ? 1 : 0)) return TL.toast('XP로 올릴 수 있는 최대 레벨이야.', 'err');
    if (s.gold < cost) return TL.toast(`골드 부족 (XP 구매 ${cost}G)`, 'err');
    s.gold -= cost; s.stats.xpGold += cost; s.stats.xpBuys++; addXp((R.xpPerBuy ?? 4) + ((s.augFlags || {}).xpBonus || 0)); cheatStep('x'); log(`XP 구매 +${R.xpPerBuy ?? 4} −${cost}G → Lv${s.level} (${s.xp}/${xpNeed(s.level) ?? '-'})`, 'xp'); TL.save(); render();
  }
  /* ---------- consumables (아이템 제거기 · 재조합기 · 복제기) ---------- */
  const CONS_KO = { remover: '아이템 제거기', golden: '황금 아이템 제거기', reforger: '재조합기', dup: '챔피언 복제기', lesser: '하급 챔피언 복제기', tiny: '소형 챔피언 복제기', masterwork: '걸작 업그레이드', lucky: '행운의 아이템 상자', luckyRadiant: '찬란한 행운의 아이템 상자',
    contract: '음반 계약서', bias: '바이어스 선택기', scrollBeast: '야수의 두루마리', scrollPrayer: '천상의 기도 두루마리',
    is_ad: '용기의 부적', is_ap: '열정의 부적', is_as: '활력의 부적', is_crit: '행운의 부적', is_hp: '기쁨의 부적', isL_ap: '대형 마법 믹스', isL_as: '대형 상어 칩', isL_crit: '대형 부리토', isL_hp: '대형 셀러리', is_cookie: '소나의 쿠키' };
  const CONS_DESC = {
    remover:'챔피언에게 사용하면 모든 아이템 장착을 해제합니다.',
    golden:'장착 아이템을 모두 해제합니다. 사용 횟수 제한이 없으며, 보유 중에는 이후 획득하는 아이템 제거기가 재조합기로 바뀝니다.',
    reforger:'장착 아이템을 모두 해제하고, 각 아이템을 같은 분류의 무작위 아이템으로 바꿔 아이템 창고로 돌려보냅니다.',
    dup:'대상 챔피언의 1성 복사본을 하나 획득합니다. 현재 시뮬레이터에서는 5코스트 이하 챔피언에게 사용할 수 있습니다.',
    lesser:'3코스트 이하 챔피언의 1성 복사본을 하나 획득합니다.',
    tiny:'1코스트 챔피언의 1성 복사본을 하나 획득합니다.',
    masterwork:'챔피언이 장착한 완성 아이템 중 하나를 골라 찬란한 아이템으로 바꿉니다. 바뀐 아이템은 장착이 해제되어 아이템 창고로 돌아옵니다.',
    lucky:'챔피언에게 사용하면 어울리는 아이템 무기고를 엽니다. 아이템은 챔피언의 추천 아이템에 따라 제시됩니다.', luckyRadiant:'챔피언에게 사용하면 어울리는 찬란한 아이템 무기고를 엽니다. 아이템은 챔피언의 추천 아이템에 따라 제시됩니다.',
    contract:'보드의 챔피언에게 지정하면 피해 증폭 +5%를 부여합니다. 음반계 거물 효과가 있을 때 계약 챔피언이 처치에 관여하면 문도에게 영구 체력 +25를 부여합니다. 대기석으로 옮기거나 판매하면 계약서가 돌아옵니다.',
    bias:'하트스틸 챔피언을 바이어스 대상으로 지정해 하트스틸 특성의 보너스 효과를 강화합니다. 활성 단계에 따라 지정 가능한 대상 수가 달라집니다.',
    scrollBeast:'고풍 챔피언 전용. 사용 즉시 현재 체력의 20%만큼 XP를 얻습니다. 이후 플레이어 전투에서 이기면 XP +4(레벨 10은 +200)를 얻고, 플레이어 전투에서 2연패하면 탈락합니다. 999 XP로 11레벨에 도달하는 경로입니다.',
    scrollPrayer:'고풍 챔피언 전용. 매 라운드 해당 챔피언의 추천 아이템 중 하나를 무작위로 장착합니다.',
    is_ad:'Ionic Spark 챔피언 전용 부적. 공격력 +15%.',is_ap:'Ionic Spark 챔피언 전용 부적. 주문력 +15%.',
    is_as:'Ionic Spark 챔피언 전용 부적. 공격 속도 +12%.',is_crit:'Ionic Spark 챔피언 전용 부적. 치명타 확률 +10%.',
    is_hp:'Ionic Spark 챔피언 전용 부적. 최대 체력 +15%.',isL_ap:'Ionic Spark 챔피언 전용 대형 부적. 주문력 +50%.',
    isL_as:'Ionic Spark 챔피언 전용 대형 부적. 공격 속도 +50%.',isL_crit:'Ionic Spark 챔피언 전용 대형 부적. 치명타 확률 +50%.',
    isL_hp:'Ionic Spark 챔피언 전용 대형 부적. 최대 체력 +50%.',
    is_cookie:'소나의 쿠키. 공격력 +15%, 주문력 +15%, 최대 체력 +100% 효과를 부여합니다.'
  };
  const CI = 'https://explore.communitydragon.org/tft/19.1.0/tft/plugins/gamefeatures/item_shared/content/item/', CONS_ART = { lucky: CI + 'luckyitemchest/t_luckyitemchest.png', luckyRadiant: 'assets/items/radiant-lucky-item-chest.webp', masterwork: CI + 'masterworkupgrade/t_masterworkupgrade.png' }; // the client's own
  function consIcon(key, extraClass = '') {
    const src = (window.TFT_CONSUMABLE_ASSETS || {})[key] || CONS_ART[key];
    return src ? `<img class="cons-icon ${extraClass}" src="${src}" alt="${TL.esc(CONS_KO[key] || key)}" loading="lazy" draggable="false">` : `<span class="cons-icon cons-icon-fallback">${TL.esc((CONS_KO[key] || '?').slice(0,1))}</span>`;
  }
  function consInit() { const C = TL.data.rules().consumables || {}; return { remover: C.startRemovers ?? 0, golden: 0, reforger: 0, dup: 0, lesser: 0, tiny: 0 }; }
  function addCons(type, n, why) {
    const s = S(); s.cons = s.cons || consInit();
    if (type === 'remover' && s.cons.golden) { type = 'reforger'; } // golden remover converts future removers
    s.cons[type] = (s.cons[type] || 0) + n; return `${CONS_KO[type]} ${n}개`;
  }
  const suited = cid => TL.hud.best(TL.data.champ(cid)?.role) || itemPool('completed').map(i => i.id); // the eight recommended items of its role
  const radiantOf = id => TL.data.item(id)?.type === 'completed' ? TL.data.item('radiant-' + id)?.id || null : null;
  function takeChoice(id, note = '선택') { // one of the offered items; a Masterwork Upgrade takes the plain item off its champion
    const s = S(), ch = s.choices.shift(); if (!ch) return;
    if (ch.up) { const u = findU(ch.up), k = u ? (u.items || []).findIndex(x => radiantOf(x) === id) : -1; if (k < 0) return addCons('masterwork', 1); u.items.splice(k, 1); }
    s.items.push(id); log(`${ch.title}: ${TL.data.itn(id)} ${note}`, 'item'); augFire('chosen', id);
  }
  /* What the item window says about a consumable: text of the game, then the two grey lines */
  TL.consumable = key => CONS_KO[key] && { ko: CONS_KO[key], icon: consIcon(key, 'ii lg'), text: `<div class="it-d">${TL.esc(CONS_DESC[key] || '')}</div>${['contract', 'bias'].includes(key) ? '' : `<div class="it-note">전투 중인 챔피언에게는 사용할 수 없습니다.${key === 'golden' ? '' : '\n소모품: 이 아이템은 사용하면 사라집니다.'}</div>`}` };
  /* Dropped on a champion: the same light as with an item; whatever it wore goes back to the inventory */
  function dropCons(type, uid) {
    const s = S(), u = findU(uid), n = s.cons[type], had = s.items.length, bias = u?.bias; if (!u) return; const box = TL.$(`#sBoard [data-uid="${uid}"],#sBench [data-uid="${uid}"]`)?.getBoundingClientRect(); useCons(type, uid);
    if (s.cons[type] === n && s.items.length === had && u.bias === bias) return; TL.ingame.wear(uid); if (box && ['remover', 'golden', 'reforger'].includes(type)) TL.ingame.takeOff(box, s.items.slice(had));
  }
  function useCons(type, uid) {
    const s = S(); const u = findU(uid); if (!u) return; const c = TL.data.champ(u.champ);
    if (!(s.cons[type] > 0)) return;
    if (boardLocked() && s.board.includes(u) && !['contract', 'bias'].includes(type)) return lockMsg(); // these two alone do not say "cannot be used on champions in combat"
    if (useSet19Cons(type, u)) { if (type === 'bias') syncHeartsteelBias(); TL.save(); render(); if (type === 'bias' && u.bias) TL.ingame.home(TL.$('.ig-home'), false)?.d3?.flair?.(uid, /bias/i); return; } // the client's own clip of a member that becomes the Bias
    if (type === 'masterwork') { // game text: "choose a Radiant version of that champion's craftable completed items. Upgrade the item you choose to its Radiant equivalent and unequip it."
      const shiny = [...new Set((u.items || []).map(radiantOf).filter(Boolean))]; if (!shiny.length) return TL.toast('찬란하게 바꿀 완성 아이템이 없는 챔피언이야.', 'err');
      s.cons[type]--; (s.choices ||= []).push({ title: '걸작 업그레이드', options: shiny.slice(0, 4), up: u.id }); TL.save(); return render();
    }
    if (type === 'lucky' || type === 'luckyRadiant') { // an armory of the champion's recommended items; how many the client shows is not published → four, like its other armories
      const l = TL.shuffle(suited(u.champ)).map(id => type === 'lucky' ? id : radiantOf(id)).filter(Boolean).slice(0, 4); if (!l.length) return;
      s.cons[type]--; (s.choices ||= []).push({ title: CONS_KO[type], options: l }); log(`${CONS_KO[type]} → ${TL.data.name(c)}`, 'item'); TL.save(); return render();
    }
    if (type === 'remover' || type === 'golden' || type === 'reforger') {
      if (!(u.items || []).length) return TL.toast('장착한 아이템이 없는 챔피언이야.', 'err');
      let back = u.items.slice();
      if (type === 'reforger') back = back.map(reforged);
      u.items = []; s.items.push(...back); if (type !== 'golden') s.cons[type]--;
      log(`${CONS_KO[type]} → ${TL.data.name(c)}: ${back.map(TL.data.itn).join(', ')} ${type === 'reforger' ? '(재조합)' : '해제'}`, 'item');
    } else {
      const max = type === 'tiny' ? 1 : type === 'lesser' ? 3 : 5;
      if (c.cost > max) return TL.toast(`${CONS_KO[type]}는 ${max}코스트 이하 챔피언에만 쓸 수 있어.`, 'err');
      if (!grantChamp(u.champ, 1)) return; s.cons[type]--; log(`${CONS_KO[type]} → ${TL.data.name(c)} 1성 복제`, 'item'); merge();
    }
    TL.save(); render();
  }
  function consHTML() {
    const s = S(); const C = TL.data.rules().consumables || {};
    const list = Object.keys(CONS_KO).filter(k => s.cons[k] > 0);
    const biasSelected = s.board.filter(u => u.bias && heartsteelMember(u)).length;
    const qty = k => k === 'golden' ? '∞' : k === 'bias' ? `${biasSelected}/${s.cons[k]}명` : s.cons[k];
    return `<div class="cons-panel"><div class="small cons-panel-label">소모품</div><div class="cons-grid">${list.map(k => {
      return `<div class="cons-cell"><button type="button" class="cons-use" data-cons="${k}" draggable="true" aria-label="${TL.esc(CONS_KO[k])}">${consIcon(k)}<span class="cons-name">${TL.esc(CONS_KO[k])}</span><small class="cons-count" ${qty(k) === 1 ? 'hidden' : ''}>${qty(k)}</small></button><button type="button" class="cons-info" data-cons-info="${k}" aria-label="${TL.esc(CONS_KO[k])} 효과 보기" title="효과 보기">i</button></div>`;
    }).join('') || '<span class="tiny">없음</span>'}</div></div>
      <div class="tiny dim" style="margin-top:4px">시작 아이템 제거기 ${C.startRemovers ?? 0}개 <span class="pill st st-training-model" title="${TL.esc(C.startRemoversNote || '')}">사용자 확인</span> · PvE 라운드마다 +${C.pveRemover ?? 0} <span class="pill st st-live" title="${TL.esc(C.pveRemoverNote || '')}">공식</span></div>`;
  }
  function consInfoHTML(key) {
    const s = S();
    const biasSelected = s.board.filter(u => u.bias && heartsteelMember(u)).length;
    const qty = key === 'golden' ? '∞회 사용 가능' : key === 'bias' ? `${biasSelected}/${s.cons[key]}명 지정됨` : `보유 ${s.cons[key] || 0}개`;
    const hint = ['contract','bias','scrollBeast','scrollPrayer'].includes(key)
      ? '대상 챔피언 위로 끌어다 놓으세요. 특성/배치 조건을 확인해야 합니다.'
      : '적용할 챔피언 위로 끌어다 놓으세요.';
    return `<div class="cons-detail"><div class="cons-detail-head">${consIcon(key,'cons-icon-large')}<div><b>${TL.esc(CONS_KO[key])}</b><small>${TL.esc(qty)}</small></div></div><p>${TL.esc(CONS_DESC[key] || '효과 설명이 준비되지 않았습니다.')}</p><div class="cons-detail-hint">${TL.esc(hint)}</div></div>`;
  }
  // The client's armory popup (tftarmory): anvils, artifact and scroll choices, Sona's band. Its own textures and coordinates, css .hud-arm
  const armoryHTML = (cards, id, label, own) => `<div class="hud-arm" id="${id}" role="dialog" aria-label="${label}"><h3>하나 선택</h3>${timerOn() ? `<div class="arm-bar"><i class="${own ? 'own' : 't-bar'}"></i><b class="${own ? 'own' : 't-sec'}"></b></div>` : ''}<div class="arm-row" style="zoom:${Math.min(1, 5 / cards.length).toFixed(3)}">${cards.map(c => `<button class="hb arm-card ${c.radiant ? 'radiant' : ''} ${c.on ? 'on' : ''}" ${c.attr} title="${c.tip || c.name}"><span class="arm-art">${c.art}</span><b>${c.name}</b></button>`).join('')}</div></div>`;
  /* ---------- True Damage: the cashout ----------
     After every fourth fight against a player an armory with two cards: turn the Bling into loot, or go on collecting. The steps, what each is worth and what it can hold are the tables of
     the 19.2 client (data/game-rules.json trueDamageConvert). The loot jumps out of the record player as gold and orbs and lies there until the tactician takes it. */
  const tdRules = () => M19().trueDamageConvert || {}, tdLevel = bling => tdRules().levels.filter(x => bling >= x).length - 1;
  function tdLoot(bling) { // one bundle, drawn and made concrete: [gold, orbs: [[kind, what, n], …]]
    let gold = 0; const orbs = [], seen = [], one = (l, own) => { const f = l.filter(x => !own.includes(x)); const id = TL.pick(f.length ? f : l); own.push(id); return id; }, ids = (kind, f = () => true) => itemPool(kind).filter(f).map(i => i.id);
    const plain = i => !/^tacticians-/.test(i.id), L = { component: () => ids('component'), completed: () => ids('completed', plain), craftable: () => [...ids('completed', plain), ...ids('emblem')], emblem: () => ids('emblem'), radiant: () => ids('radiant', plain), tactician: () => ['tacticians-crown', 'tacticians-cape', 'tacticians-shield'] };
    TL.pick(tdRules().table[tdLevel(bling)]).forEach(([k, a, n = 1]) => {
      const draw = (same, f) => { let c = null; for (let i = 0; i < n; i++) { c = same && c || randChamp(a, f); if (c) { orbs.push(['champ', c.id]); if (same === 0) seen.push(c.id); } } };
      if (k === 'gold') gold += a; else if (k === 'cons' || k === 'anvil') orbs.push([k, a, n]); else if (k === 'item') for (let i = 0; i < n; i++) orbs.push(['item', a]); else if (k === 'champ') for (let i = 0; i < n; i++) orbs.push(['champ', a]);
      else if (k === 'cost') draw(false); else if (k === 'costSame') draw(true); else if (k === 'costUnique') draw(0, c => !seen.includes(c.id)); else if (k === 'member') { const l = TL.data.champs().filter(c => c.cost === a && !c.formOf && c.traits.includes('True Damage')); for (let i = 0; i < n; i++) orbs.push(['champ', TL.pick(l).id]); }
      else if (k === 'componentAny') for (let i = 0; i < a; i++) orbs.push(['item', TL.pick(L.component())]); else { const own = []; for (let i = 0; i < a; i++) orbs.push(['item', one(L[k](), own)]); }
    }); return [gold, orbs];
  }
  function tdTake(yes) {
    const s = S(), T = trk(); if (!T.tdOffer) return; T.tdOffer = false; T.tdAt = 0; if (!yes) { log('True Damage: 계속 올라가기', 'sys'); return; }
    const lv = tdLevel(T.bling), [gold, orbs] = tdLoot(T.bling), from = homeView().arena.props?.table || [1150, 1380]; log(`True Damage: 블링 ${T.bling} → 전리품 (추정 가치 ${tdRules().values[lv]}골드)`, 'gold'); T.bling = 0;
    s.orbs ||= []; const same = []; orbs.forEach(x => { const o = x[0] === 'champ' && same.find(y => y[0] === 'champ' && y[1] === x[1]); if (o) o[2]++; else same.push([x[0], x[1], x[2] || 1]); }); // copies of one champion share an orb
    TL.ingame.cashout?.(from); layLoot(same, from); if (gold) layCoins(gold, from, false, 40);
  }
  const tdHTML = () => { const T = trk(); if (!T.tdOffer || S().phase !== 'planning') return ''; const card = (yes, a, b) => `<button class="hb arm-card arm-word" data-td="${yes}"><b>${a}</b><small>${b}</small></button>`;
    return `<div class="hud-arm" id="sTdPanel" role="dialog" aria-label="True Damage"><h3>하나 선택</h3>${timerOn() ? '<div class="arm-bar"><i class="own"></i><b class="own"></b></div>' : ''}<div class="arm-row">${card(1, '블링을 전리품으로 변환', `추정 가치: ${tdRules().values[tdLevel(T.bling)]}골드`)}${card(0, '계속 올라가기', '블링을 계속 모으세요!')}</div></div>`; };
  function choiceHTML() {
    if (!(S().choices || []).length && tdHTML()) return tdHTML();
    const s = S(); const ch = (s.choices || [])[0]; if (!ch) return s.scrollOffer ? armoryHTML([['scrollPrayer', '천상의 기도 두루마리', '전투마다 무작위 추천 아이템으로 변합니다'], ['scrollBeast', '야수의 두루마리', '즉시 XP(체력의 20%) · 2연패 시 탈락 · 승리 시 XP 4(10레벨 200) · 999 XP로 11레벨']].map(([k, name, tip]) => ({ attr: `data-scroll="${k}"`, art: consIcon(k), name, tip })), 'sScrollPick', '고풍 두루마리') : '';
    return armoryHTML(ch.options.map(id => { const it = TL.data.item(id); return { attr: `data-pickc="${id}"`, art: TL.ui.item(id), name: TL.esc(TL.data.itn(id)), tip: TL.esc(TL.data.desc(it)), radiant: it?.type === 'radiant' }; }), 'sChoicePanel', TL.esc(ch.title), true);
  }
  /* The armory has its own thirty seconds, whatever the round is doing; then it takes one by itself */
  const ARMORY = 30000;
  function choiceTick() {
    const s = S(), ch = s?.choices?.[0], T = !ch && s?.trk?.tdOffer && s.phase === 'planning' && s.trk; if (!ch && !T || !timerOn()) return; const now = Date.now(), o = ch || T, k = ch ? 'at' : 'tdAt'; if (!o[k] || now - o[k] > 3e5) o[k] = now + ARMORY; const left = Math.max(0, o[k] - now);
    if (!left && T) { tdTake(false); TL.save(); if (TL.current === 'sim') render(); return; }
    if (!left) { takeChoice(TL.pick(ch.options), '(시간 초과 — 자동 선택)'); TL.save(); if (TL.current === 'sim') render(); return; }
    const bar = TL.$('.hud-arm i.own'), sec = TL.$('.hud-arm b.own'); if (sec) sec.textContent = Math.ceil(left / 1000); if (bar && !bar._on) { bar._on = true; bar.animate([{ transform: `scaleX(${left / ARMORY})` }, { transform: 'scaleX(0)' }], { duration: left, fill: 'forwards' }); }
  }
  /* ---------- augment immediate rewards (parsed from the official description) ---------- */
  function itemPool(kind, opt = {}) {
    let l = TL.data.items().filter(i => i.type === kind && i.id !== TL.THIEF && !/item-chest$/.test(i.id) && !(kind === 'component' && ['spatula', 'frying-pan'].includes(i.id)));
    if (kind === 'completed' && opt.from) l = l.filter(i => (i.recipe || []).includes(opt.from));
    if (kind === 'completed' && opt.tank) l = l.filter(i => (i.recipe || []).every(x => ['chain-vest', 'negatron-cloak', 'giants-belt'].includes(x)) || (i.recipe || []).filter(x => ['chain-vest', 'negatron-cloak', 'giants-belt'].includes(x)).length >= 1 && !(i.recipe || []).some(x => ['b-f-sword', 'needlessly-large-rod', 'recurve-bow'].includes(x)));
    if (kind === 'artifact' && opt.gold) { const g = l.filter(i => /\bgold\b/i.test(i.description || '')); if (g.length) l = g; }
    return l;
  }
  function queueChoice(pool, of, title, note, opt = {}) {
    const s = S(); const opts = TL.shuffle(itemPool(pool, opt)).slice(0, of).map(i => i.id);
    if (!opts.length) return null;
    if (of <= 1) { s.items.push(opts[0]); return TL.data.itn(opts[0]); }
    s.choices = s.choices || []; s.choices.push({ title, options: opts, note }); return `${title} (선택 대기)`;
  }
  function applyGrants(list, why, depth = 0) {
    const s = S(); const got = []; let lastChamp = null;
    const POOLKO = { artifact: '유물', radiant: '찬란한 아이템', component: '재료 아이템', emblem: '상징', completed: '완성 아이템' };
    list.forEach(g => {
      const n = g.n || 1;
      if (g.k === 'gold') { s.gold = Math.max(0, s.gold + n); got.push(`${n > 0 ? '+' : ''}${n}G`); }
      else if (g.k === 'dieGold') { const value = 1 + TL.rand(Math.max(2, g.sides || 6)); s.gold += value; got.push(`주사위 ${value}G`); }
      else if (g.k === 'mushrooms') {
        const rewards = { 0: x => { s.freeRerolls = (s.freeRerolls || 0) + x; return '무료 새로고침 +' + x; }, 1: x => { addXp(2 * x); return 'XP +' + 2 * x; }, 2: x => { s.hp = Math.min(100, s.hp + 3 * x); return '전략가 체력 +' + 3 * x; } };
        mushrooms(n).forEach(([kind, x]) => got.push((x > 1 ? '거대 버섯: ' : '') + rewards[kind](x)));
      }
      else if (g.k === 'randomStatCons') {
        const pool = ['is_ad', 'is_ap', 'is_as', 'is_crit', 'is_hp'];
        for (let i = 0; i < n; i++) got.push(addCons(TL.pick(pool), 1));
      }
      else if (g.k === 'sliceChampion') {
        s.augFlags = s.augFlags || {};
        for (let i = 0; i < n && !s.augFlags.sliceOfLifeDone; i++) {
          const cost = Math.min(5, Math.max(1, Number(s.stage) || 1));
          const c = randChamp(cost);
          if (!c || !grantChamp(c.id, 1)) continue;
          got.push(`${TL.data.name(c)} (${cost}코스트)`);
          if (cost >= 5) { s.augFlags.sliceOfLifeDone = true; log('인생의 한 조각: 5코스트 챔피언 획득으로 보상 종료', 'aug'); }
        }
      }
      else if (g.k === 'goldStoredPct') {
        const stored = Math.max(0, Number(s.augFlags?.capitalGainsStored) || 0);
        const value = Math.floor(stored * (Math.max(0, g.n || 0) / 100));
        s.gold += value; s.augFlags = s.augFlags || {}; s.augFlags.capitalGainsStored = 0;
        got.push(`누적 이자 ${stored}G의 ${g.n}% → +${value}G`);
      }
      else if (g.k === 'xp') { addXp(n); got.push(`XP +${n}`); }
      else if (g.k === 'reroll') { const k = g.perLevel ? s.level + 1 : n; s.freeRerolls = (s.freeRerolls || 0) + k; got.push(`무료 새로고침 ${k}회`); }
      else if (g.k === 'sameChamp') {
        const cid = why.champ; let count = 0;
        if (cid) for (let i = 0; i < n; i++) if (grantChamp(cid, 1)) count++;
        if (count) got.push(`${TL.data.name(TL.data.champ(cid))}${count > 1 ? ` ×${count}` : ''}`);
      }
      else if (g.k === 'copyChamp') { const cid = why.champ; if (cid && grantChamp(cid, g.star || 2)) got.push(`${TL.data.name(TL.data.champ(cid))} ${g.star || 2}★`); }
      else if (g.k === 'cloneRandomBoard') {
        const unique = new Set(s.board.map(u => u.champ)).size;
        if (s.board.length) {
          const target = TL.pick(s.board);
          const targetChamp = TL.data.champ(target.champ);
          if (unique >= 3) {
            if (grantChamp(target.champ, 1)) got.push(`${TL.data.name(targetChamp)} 복제`);
          } else {
            const gold = Math.max(0, Number(targetChamp?.cost) || 0);
            if (gold > 0) {
              s.gold += gold;
              got.push(`복제 대신 ${gold}G`);
              log(`복제 생성: 서로 다른 챔피언 3명 미만 → 복사 대상 ${TL.data.name(targetChamp)}의 코스트만큼 +${gold}G`, 'aug');
            } else log('복제 생성: 골드 보상을 계산할 챔피언이 없어 보상을 건너뜀', 'sys');
          }
        } else log('복제 생성: 보드에 챔피언이 없어 보상을 건너뜀', 'sys');
      }
      else if (g.k === 'hp') { s.hp += n; got.push(`체력 +${n}`); }
      else if (g.k === 'item' && s.augFlags?.buffet && TL.data.item(g.id)?.type === 'component') { for (let i = 0; i < n; i++) got.push(gain(g.id)); }
      else if (g.k === 'randItem') { for (let i = 0; i < n; i++) { const id = TL.pick(itemPool(g.pool)).id; s.items.push(id); got.push(TL.data.itn(id)); } }
      else if (g.k === 'item') { for (let i = 0; i < n; i++) s.items.push(g.id); got.push(TL.data.itn(g.id) + (n > 1 ? ' ×' + n : '')); }
      else if (g.k === 'randComp') {
        const first = g.same ? TL.pick(itemPool('component')).id : null;
        const seen = g.different ? (trk().componentQuestSeen = trk().componentQuestSeen || []) : null;
        for (let i = 0; i < n; i++) {
          let pool = itemPool('component');
          if (seen) { const unused = pool.filter(x => !seen.includes(x.id)); if (unused.length) pool = unused; }
          const id = g.same ? first : TL.pick(pool).id;
          if (seen && !seen.includes(id)) seen.push(id);
          got.push(gain(id));
        }
      }
      else if (g.k === 'randDone') { for (let i = 0; i < n; i++) { const l = itemPool('completed', g); if (l.length) { const id = TL.pick(l).id; s.items.push(id); got.push(TL.data.itn(id)); } } }
      else if (g.k === 'randEmblem') { for (let i = 0; i < n; i++) { const id = TL.pick(itemPool('emblem')).id; s.items.push(id); got.push(TL.data.itn(id)); } }
      else if (g.k === 'emblemOfLast') { const c = lastChamp && TL.data.champ(lastChamp); const tr = c ? c.traits.filter(t => { const T = TL.data.trait(t); return T && T.type !== 'unique' && (!g.cls || T.traitClass === 'class'); }) : []; const em = tr.map(t => TL.data.items().find(i => i.type === 'emblem' && i.grantsTrait === t)).filter(Boolean); const id = em.length ? TL.pick(em).id : TL.pick(itemPool('emblem')).id; s.items.push(id); got.push(TL.data.itn(id)); }
      else if (g.k === 'choice') { const r = queueChoice(g.pool, g.of || 3, `${TL.data.name(TL.data.aug(why.id)) || ''} — ${POOLKO[g.pool] || g.pool} ${g.of > 1 ? g.of + '개 중 1개 선택' : ''}`.trim(), g.gold ? '골드를 생성하는 유물(설명에 골드가 있는 유물) 중에서 제시' : '', g); if (r) got.push(r); }
      else if (g.k === 'cons') {
        const t = g.type;
        if (CONS_KO[t]) got.push(addCons(t, n));
        else for (let i = 0; i < n; i++) {
          if (t === 'compAnvil') got.push(addAnvil('component'));
          else if (t === 'doneAnvil') got.push(addAnvil('completed'));
          else if (t === 'artAnvil') got.push(addAnvil('artifact'));
          else if (t === 'luckyChest') got.push(addCons('lucky', 1));
          else if (t === 'radiantChest') got.push(addCons('luckyRadiant', 1));
          else if (t === 'grayOrb') { layOrbs(['s']); got.push('회색 전리품 구슬'); }
        }
      }
      else if (g.k === 'champ') { for (let i = 0; i < n; i++) if (grantChamp(g.id, g.star || 1)) { lastChamp = g.id; s._lastChamp = s._lastChamp || g.id; got.push(`${TL.data.name(TL.data.champ(g.id))}${g.star > 1 ? ' ' + g.star + '★' : ''}`); } }
      else if (g.k === 'randChamp') {
        const f = c => !g.tank || (g.tank === 'tank') === /Tank/.test(c.role || '');
        const fixed = g.same ? randChamp(g.cost, f) : null;
        for (let i = 0; i < n; i++) { const c = fixed || randChamp(g.cost, f); if (c && grantChamp(c.id, g.star || 1)) { lastChamp = c.id; s._lastChamp = s._lastChamp || c.id; got.push(`${TL.data.name(c)}${g.star > 1 ? ' ' + g.star + '★' : ''}`); } }
      }
      else if (g.k === 'traitChamps') { const l = TL.shuffle(TL.data.champs().filter(c => !c.formOf && !c.unlock && c.cost <= 4 && c.traits.includes(g.trait) && (s.pool[c.id] || 0) > 0)); l.slice(0, n).forEach(c => { if (grantChamp(c.id)) { lastChamp = c.id; got.push(TL.data.name(c)); } }); }
      else if (g.k === 'eachCost') { TL.data.champs().filter(c => c.cost === g.cost && !c.formOf && !c.unlock).forEach(c => { if (grantChamp(c.id)) got.push(TL.data.name(c)); }); }
      else if (g.k === 'goldChamps') {
        let left = n; const tr = g.shareTrait ? TL.pick(TL.data.traits().filter(t => t.type !== 'unique' && t.champions?.length >= 3)) : null; let guard = 40;
        while (left > 0 && guard-- > 0) { const l = TL.data.champs().filter(c => !c.formOf && !c.unlock && c.cost <= left && (s.pool[c.id] || 0) > 0 && (!tr || c.traits.includes(tr.name))); if (!l.length) break; const c = TL.pick(l); if (!grantChamp(c.id)) break; left -= c.cost; got.push(TL.data.name(c)); }
      }
      else if (g.k === 'randAug' && depth === 0) { const owned = new Set(s.augments.map(a => a.id)); const l = TL.data.augs().filter(a => a.tier === g.tier && (a.rounds || []).includes(rid()) && !owned.has(a.id) && a.id !== why.id && a.status !== 'disabled' && TL.augRules.solo(a)); if (l.length) { const a2 = TL.pick(l), own = { id: a2.id, name: a2.name, tier: a2.tier, at: rid(), reason: `${TL.data.name(TL.data.aug(why.id))}로 획득` }; s.augments.push(own); got.push(`증강 ${TL.data.name(a2)}`); const r2 = TL.augRules.parse(a2); registerAugmentEffects(a2, r2); s._lastChamp = null; applyGrants(r2.grants, { id: a2.id }, 1); TL.augRules.fire('take', holder('me'), [own]); } }
      else if (g.k === 'coin') { const heads = Math.random() < 0.5; got.push(`동전 ${heads ? '앞면' : '뒷면'}`); const sub = heads ? g.heads : g.tails; if (sub.length) applyGrants(sub, why, depth + 1); }
    });
    const a = TL.data.aug(why.id);
    if (got.filter(Boolean).length) log(`증강 ${a ? TL.data.name(a) : ''} ${why.label || ''}: ${got.filter(Boolean).join(', ')}`, 'item');
    merge(); return got;
  }
  /* ---------- augment triggers (conditional / ongoing effects parsed from the official text) ---------- */
  const ON_KO = { pcombat: '플레이어 전투 후', rounds: '라운드 경과', round: '라운드 시작', stage: '스테이지 시작', pvpRound: '플레이어 전투 라운드', level: '레벨 도달', levelup: '레벨 업', win: '승리', loss: '패배', atRound: '라운드 도달', carousel: '공동 선택', elim: '플레이어 탈락', hpBelow: '체력 조건' };
  function fireAug(on, ctx = {}) {
    const s = S(); if (['round', 'stage'].includes(on)) augFire(on); else if (on === 'levelup') augFire('levelup', ctx.level);
    (s.augTrig || []).forEach(t => {
      if (t.on !== on || t.done) return;
      if (t.from === rid() && (on === 'round' || on === 'stage' || on === 'rounds' || on === 'pvpRound')) return; // not in the round it was picked
      let go = false;
      if (on === 'pcombat' || on === 'rounds' || on === 'win' || on === 'loss') {
        if (t.n) { t.cnt++; go = t.every ? t.cnt % t.n === 0 : t.cnt === t.n; if (t.once && go) t.done = true; }
        else go = true;
      }
      else if (on === 'level') { go = ctx.level === t.n; if (go) t.done = true; }
      else if (on === 'atRound') { go = rid() === t.r; if (go) t.done = true; }
      else if (on === 'elim') { go = s.bots.filter(b => !b.alive).length >= t.n; if (go) t.done = true; }
      else if (on === 'hpBelow') { go = s.hp < t.n; if (go) t.done = true; }
      else if (on === 'threeStar') go = !!ctx.champ;
      else go = true;
      if (go && t.cond) { const bench = s.bench.filter(Boolean); go = t.cond === 'benchEmpty' ? !bench.length : t.cond === 'benchFull' ? bench.length >= s.bench.length : t.cond === 'noBenchItems' ? !s.items.length : t.cond === 'noBuy' ? s.boughtRound !== ctx.prevRound : true; }
      if (!go) return; t.fired++; if (t.times && t.fired >= t.times) t.done = true;
      applyGrants(t.grants, { id: t.aid, champ: t.contextChamp ? ctx.champ : t.champ, label: `효과(${ON_KO[on] || on})` });
    });
    if (on === 'threeStar' && ctx.champ && s.augFlags?.weightTheWorth) {
      const existing = (s.augTrig || []).find(t => t.aid === 'weight-the-worth' && t.on === 'round' && t.champ === ctx.champ && !t.done);
      if (existing) existing.grants[0].n = (existing.grants[0].n || 1) + 1;
      else (s.augTrig = s.augTrig || []).push({ on: 'round', grants: [{ k: 'sameChamp', n: 1 }], aid: 'weight-the-worth', champ: ctx.champ, cnt: 0, fired: 0, from: rid() });
    }
    if (on === 'win' && ctx.oppHadMoreHealth) {
      (s.augTrig || []).filter(t => t.aid === 'kingslayer' && t.on === 'win' && !t.done).forEach(t => applyGrants([{ k: 'gold', n: 5 }], { id: t.aid, label: '상대 체력이 더 높았을 때 추가 보상' }));
    }
  }
  /* Cheat Code I-III: the codes of each stage with their odds, and what they pay (littlebuddybot.com and tftips.app agree, patch 19.2b).
     b: buy a champion, x: buy XP, r: refresh the shop, s: sell a champion */
  const CHEAT = { 2: ['bxrs'], 3: ['rbrbrrs', 'xbrsxbr', 'xrbbbbb'], 4: ['brsbbrs', 'bbxxssr'], 5: ['xxrrbsbs', 'rrbbxxss'], 6: ['rsssbbbx', 'bsbsxxxr'] };
  const CHEAT_PAY = { // [gold, champions, their cost, components]
    'cheat-code': { 2: [0, 0, 0, 1], 3: [4, 2, 3, 0], 4: [5, 2, 4, 0], 5: [12, 2, 5, 0], 6: [10, 0, 0, 0] },
    'cheat-code-ii': { 2: [3, 0, 0, 1], 3: [5, 3, 3, 0], 4: [6, 3, 4, 0], 5: [10, 3, 5, 0], 6: [12, 0, 0, 0] },
    'cheat-code-iii': { 2: [8, 0, 0, 1], 3: [9, 3, 3, 0], 4: [4, 5, 4, 0], 5: [12, 4, 5, 0], 6: [14, 0, 0, 0] },
  };
  const CHEAT_KO = { b: '챔피언 구매', x: '경험치 구매', r: '상점 새로고침', s: '챔피언 판매' };
  function newCheat() {
    const s = S(), a = (s.augments || []).find(x => CHEAT_PAY[x.id]); if (!a) return; const st = Math.min(6, Math.max(2, s.stage));
    s.cheat = { id: a.id, st, seq: TL.pick(CHEAT[st]), past: '', done: false };
  }
  /* A wrong action starts the code over, except for the last actions that fit its beginning; at the last level the steps that buy XP pass by themselves */
  function cheatStep(k) {
    const c = S().cheat; if (!c || c.done) return; c.past += k;
    while (c.past && !c.seq.startsWith(c.past)) c.past = c.past.slice(1);
    cheatSkip();
  }
  function cheatSkip() {
    const s = S(), c = s.cheat; if (!c || c.done) return;
    while (c.seq[c.past.length] === 'x' && s.level >= (TL.data.rules().maxLevelByXp || 10) + (trk().beast ? 1 : 0)) c.past += 'x';
    if (c.past !== c.seq) return; c.done = true;
    const [gold, n, cost, comp] = CHEAT_PAY[c.id][c.st], got = []; if (gold) { s.gold += gold; got.push(gold + 'G'); }
    for (let i = 0; i < comp; i++) { const id = TL.pick(itemPool('component')).id; s.items.push(id); got.push(TL.data.itn(id)); }
    for (let i = 0; i < n; i++) { const h = randChamp(cost); if (h && grantChamp(h.id, 1)) got.push(TL.data.name(h)); }
    log('치트 코드 성공: ' + got.join(' · '), 'aug'); merge();
  }
  let augsOpen = false; // the window with the player's augments: a click on their icons opens it, one elsewhere closes it (seen in a game)
  const theirAugs = (l, cls) => (l || []).length ? `<div class="ig-augs ${cls}">${l.map(a => `<span class="ta tier-${TL.data.aug(a.id)?.tier}" data-tip="aug:${a.id}">${TL.ui.aug(a.id)}</span>`).join('')}</div>` : ''; // the opponent's hang on the far side (the owner's video, 1:05:50)
  const augsHTML = () => { const L = S().augments || []; return `<div class="ig-augs">${L.map(a => `<span class="ta tier-${a.tier}">${TL.ui.aug(a.id)}</span>`).join('')}</div>${augsOpen && L.length ? `<div class="aug-win"><h4>증강</h4>${L.map(a => `<div data-tip="aug:${a.id}"><i>${TL.ui.aug(a.id)}</i><span>${TL.esc(TL.data.name(TL.data.aug(a.id) || a))}</span></div>`).join('')}</div>` : ''}`; };
  document.addEventListener('pointerdown', e => {
    if (e.button) return; const on = !!e.target.closest?.('.ig-augs:not(.op,.near)'), was = augsOpen; if (!on && (!was || e.target.closest?.('.aug-win,.hud-dock'))) return; /* the shop goes on behind it */
    augsOpen = on && !was; if (augsOpen === was) return; const old = TL.$('.aug-win'); if (old) old.remove(); if (augsOpen) { const n = TL.$('.ig-augs:not(.op,.near)'); if (n) n.outerHTML = augsHTML(); }
  }, true);
  const cheatText = id => { // what is left to do, for the description of the augment
    const c = S()?.cheat; if (!c || c.id !== id) return null; const p = CHEAT_PAY[id][c.st], pay = [p[3] && '무작위 조합 아이템 1개', p[0] && p[0] + '골드', p[1] && `${p[2]}단계 챔피언 ${p[1]}명`].filter(Boolean).join(' · ');
    return { steps: [...c.seq].map((k, i) => ({ k, name: CHEAT_KO[k], done: c.done || i < c.past.length, next: !c.done && i === c.past.length })), pay, done: c.done };
  };
  function registerAugmentEffects(a, pr) {
    const s = S(); if (!s || !a || !pr) return;
    if (CHEAT_PAY[a.id]) { newCheat(); cheatSkip(); pr.skipped = []; }
    if (a.id === 'augmented-power') pr.flags = { ...(pr.flags || {}), nextAugTierUp: true };
    if (a.id === 'invested-plus' || a.id === 'invested-plus-plus') pr.flags = { ...(pr.flags || {}), investedRerolls: true };
    if (a.id === 'prismatic-ticket') pr.flags = { ...(pr.flags || {}), prismaticTicket: true };
    if (a.id === 'upward-mobility') pr.flags = { ...(pr.flags || {}), xpCostReduction: 1 };
    if (a.id === 'time-skip') { pr.flags = { ...(pr.flags || {}), shopDisabledFrom: roundSerial(s) + 1, shopDisabledUntil: roundSerial(s) + 3, shopDisabledXp: 32 }; pr.grants = (pr.grants || []).filter(g => !(g.k === 'xp' && g.n === 32)); pr.skipped = (pr.skipped || []).filter(x => !/gain 32 XP/i.test(x)); }
    if (a.id === 'cursed-crown') {
      pr.flags = { ...(pr.flags || {}), teamSize: 2, playerDamageMult: 2 };
      pr.skipped = (pr.skipped || []).filter(x => !/max team size|double player damage/i.test(x));
    }
    s.augTrig = s.augTrig || [];
    (pr.triggers || []).forEach(t => s.augTrig.push({ ...TL.clone(t), aid: a.id, cnt: 0, fired: 0, champ: s._lastChamp || null, from: rid() }));
    s.augFlags = { ...(s.augFlags || {}), ...(pr.flags || {}) };
    syncPersistentAugments();
    if ((pr.triggers || []).length || (pr.buffs || []).length || Object.keys(pr.flags || {}).length) log(`증강 ${TL.data.name(a)}: 조건부 효과 ${(pr.triggers || []).length}개 · 전투 버프 ${(pr.buffs || []).length}개 · 상태 효과 자동 적용`, 'aug');
    if ((pr.skipped || []).length) log(`특수 효과 ${pr.skipped.length}개는 자동 적용 안 됨 — 조건 달성 시 '수동 보정'으로 반영 (${TL.data.desc(a)})`, 'sys');
  }
  /* ---------- augments with rules of their own (js/aug-rules.js): the same for the player and the AI opponents ----------
     who: 'me' or an opponent. What a rule sees and may change of that player's game */
  function holder(who) {
    const s = S(), me = who === 'me', b = me ? s : who, board = () => me ? s.board : botBoard(b), list = () => me ? units() : b.units || [];
    const cut = u => { if (me) { dropExtra(u); const i = s.board.indexOf(u), k = s.bench.indexOf(u); if (i >= 0) s.board.splice(i, 1); if (k >= 0) s.bench[k] = null; } else { b.units = b.units.filter(x => x !== u); b.board = null; } const c = baseId(u.champ); s.pool[c] = (s.pool[c] || 0) + E.copies(u.star); b.items.push(...(u.items || [])); };
    const real = u => me ? u : (b.units || []).filter(x => x.champ === u.champ).sort((x, y) => y.star - x.star)[0]; // an opponent's board is a copy of its champions
    return {
      me, get stage() { return s.stage; }, get rid() { return rid(); }, get level() { return b.level; }, get hp() { return b.hp; }, get gold() { return b.gold; }, get streak() { return b.streak; }, set streak(n) { b.streak = n; }, get trk() { return me ? trk() : { hype: b.hype || 0, blingEarned: 0 }; }, get tdSide() { return me ? s.tdSide || 'A' : 'A'; },
      get last() { return me ? s._lastChamp : b.lastChamp; }, get lastItem() { return me ? null : b.items[b.items.length - 1]; }, get items() { return b.items; },
      units: list, board, bench: () => me ? s.bench : (() => { const on = new Set((b.board || []).map(x => x.champ)), l = b.units.filter(u => !on.has(u.champ)); return Array.from({ length: 9 }, (_, i) => l[i] || null); })(), traits: () => TRS(board()), is: memberOf, reforged, suited,
      players: () => 1 + s.bots.filter(x => x.alive).length,
      give(g, label) { if (me) applyGrants(g, { id: this.a.id, label }); else botGrants(b, g, { id: this.a.id }); }, log: t => { if (me) log(t, 'aug'); },
      everyItem(f) { list().forEach(u => { u.items = (u.items || []).map(f); }); b.items = b.items.map(f); if (!me) b.board = null; },
      turn(u, cost) { const c = randChamp(cost, x => x.id !== u.champ); if (!c) return null; const was = baseId(u.champ); s.pool[was] = (s.pool[was] || 0) + E.copies(u.star); s.pool[c.id] = Math.max(0, (s.pool[c.id] || 0) - E.copies(u.star)); const r = real(u); if (!r) return null; r.champ = c.id; ['bias', 'takedowns', 'permAp', 'fame', 'got', 'beatsOut'].forEach(k => delete r[k]); if (!me) b.board = null; return c; },
      perm(u, f) { const r = real(u); if (r) { r.perm ||= {}; for (const k in f) r.perm[k] = (r.perm[k] || 0) + f[k]; } }, lose: cut, makeStar(u, n) { const c = baseId(u.champ); s.pool[c] = Math.max(0, (s.pool[c] || 0) - E.copies(n) + E.copies(u.star)); u.star = n; if (me) { starFx.push({ id: u.id, star: n, gone: [] }); if (n === 3) onThreeStar(c); } },
      unlock(id) { if (!me) { (b.unlocked ||= {})[id] = true; (b.guaranteed ||= []).push(id); } else if (!s.unlocked[id]) { s.unlocked[id] = true; s.guaranteed.push(id); log(`🔓 해금: ${TL.data.name(TL.data.champ(id))}`, 'star'); showChampionUnlock(TL.data.champ(id)); } },
      rob(i, n) { const o = s.bots[i]; if (me && o && !o.mirror) o.gold = Math.max(0, o.gold - n); else if (!me && i === 'me') s.gold = Math.max(0, s.gold - n); else if (!me && s.bots[i]) s.bots[i].gold = Math.max(0, s.bots[i].gold - n); },
      sizeOne(n) { s.augFlags.sizeOne = n; const l = s.board.slice().sort((x, y) => y.star * 10 + TL.data.champ(y.champ).cost - x.star * 10 - TL.data.champ(x.champ).cost); if (n) l.slice(1).forEach(u => { s.board.splice(s.board.indexOf(u), 1); delete u.pos; seatUnit(u); }); },
      fortune() { s.shop = Array.from({ length: 5 }, () => { const c = randChamp(4); return c && 'two:' + c.id; }); s.locked = true; },
    };
  }
  const augFire = (on, ...x) => { const s = S(); if (s?.augments?.length) TL.augRules.fire(on, holder('me'), s.augments, ...x); }, botAugFire = (b, on, ...x) => { if (b?.augs?.length && !b.mirror) TL.augRules.fire(on, holder(b), b.augs, ...x); };
  const augOwner = list => { const s = S(); if (!s) return null; if (s.augments === list) return 'me'; const b = (s.bots || []).find(b => b.augs === list && !b.mirror); return b || null; };
  /* What the others need to know of a player's augments: their names and the numbers a fight is worked out with */
  const augIds = list => { const o = augOwner(list), H = o && holder(o); return (list || []).map(a => { const v = TL.augRules.facts(a, H); return Object.keys(v).length ? { id: a.id, v } : { id: a.id }; }); };
  function augBuffs(list) { return augIds(list).flatMap(({ id, v = {} }) => { const a = TL.data.aug(id); return a ? [...TL.augRules.buffs(a, v), ...(TL.augRules.combat[id] ? [{ aug: id, v }] : [])] : []; }); }
  /* Changes for one fight only: a borrowed item, the gloves' two best items, the hero's other ability */
  const augBoard = (who, list, L) => { (list || []).forEach(a => { const f = TL.augRules.rules[a.id]?.board; if (f) f(holder(who), { ...a, v: a.v || {} }, L); }); return L; };
  const interestOf = (gold, f = {}) => { const R = TL.data.rules().interest || { per: 10, max: 5 }; return Math.min(Math.max(R.max, f.maxInterest || 0) + (f.moreInterest || 0), Math.floor(Math.max(0, gold) / R.per)); };
  /* Another item of the same kind; Tactician's items, the Spatula and the Frying Pan stay */
  const reforged = id => { const it = TL.data.item(id), pan = x => ['spatula', 'frying-pan'].includes(x); if (!it || it.type === 'unique' || pan(id) || /^tacticians-/.test(id)) return id; const l = TL.data.items().filter(x => x.type === it.type && x.id !== id && x.id !== TL.THIEF && !pan(x.id) && !/item-chest$|^tacticians-/.test(x.id)); return l.length ? TL.pick(l).id : id; };
  const gain = id => { const s = S(); if (s.augFlags?.buffet && TL.data.item(id)?.type === 'component') { return addAnvil('component'); } s.items.push(id); return TL.data.itn(id); }; // Component Buffet: an anvil in place of every component
  function addXp(n) {
    const s = S(); const R = TL.data.rules(); const lv0 = s.level; s.xp += n;
    const maxL = (R.maxLevelByXp || 10) + (s.trk && s.trk.beast ? 1 : 0); // Scroll of The Beast: path to Level 11
    while (s.level < maxL) { const need = xpNeed(s.level); if (need == null || s.xp < need) break; s.xp -= need; s.level++; s.levelLog.push({ level: s.level, r: rid() }); log(`레벨 업 → Lv${s.level}${s.level === 11 ? ' — 야수를 계몽해 천상의 힘을 얻었다!' : ''}`, 'lvl'); }
    if (s.level >= maxL) s.xp = 0;
    for (let L = lv0 + 1; L <= s.level; L++) { fireAug('levelup', { level: L }); fireAug('level', { level: L }); }
  }
  /* A full bench loses nobody: whoever finds no place stands on the board's left side, one after the other, on a red outline. Such a champion counts as benched: not for the
     team size or the traits, and it stays where it is while the others fight. It goes to the bench as soon as a place is free. ("If the bench is full, they will overflow onto the board", patch 19.2) */
  const LEFT = Array.from({ length: 28 }, (_, i) => (3 - i % 4) * 7 + Math.floor(i / 4)); // the left column from the bench upwards, then the next one
  /* Star Attraction (GA_5CostEncounter): its 5-cost does not come to the bench. It stands beside the board (GetOffBoardLocation, 900 to the left and 670 towards the player from the
     board's middle: the round platform at the bench's left end) and up to the start of 4-6 it can be neither moved, sold nor given items; its item is a recommended one, never one of these seven */
  const NOGIFT = ['ionic-spark', 'void-staff', 'red-buff', 'evenshroud', 'last-whisper', 'sunfire-cape', 'morellonomicon'];
  const waits = u => { if (!u?.lockedUntil) return false; const [a, b] = u.lockedUntil.split('-').map(Number); return S().stage * 10 + S().round < a * 10 + b; };
  function seatUnit(u) { if (u.stand) { extra().push(u); return u; } const f = benchFree(); if (f >= 0) S().bench[f] = u; else { extra().push(u); seatExtra(); } return u; }
  function dropExtra(u) { const i = extra().indexOf(u); if (i >= 0) extra().splice(i, 1); }
  function seatExtra() {
    const s = S(); s.bench.forEach((u, i) => { if (u && !u.stand && waits(u)) { u.stand = true; s.bench[i] = null; extra().push(u); } }); // a game saved before 2.78.1
    const l = extra().filter(u => !u.stand), all = () => (s.extra = [...s.extra.filter(u => u.stand), ...l]); s.board.filter(u => u.over).forEach(u => { s.board.splice(s.board.indexOf(u), 1); delete u.over; delete u.pos; l.push(u); }); // a game saved before 2.78.1
    for (let f; l.length && (f = benchFree()) >= 0;) { const u = l.shift(); delete u.pos; s.bench[f] = u; }
    const used = new Set([...s.board, ...(s.objs || [])].map(x => x.pos)); l.forEach(u => { if (u.pos == null || used.has(u.pos)) u.pos = LEFT.find(p => !used.has(p) && !l.some(x => x.pos === p)); used.add(u.pos); });
    return all();
  }
  function benchFree() { return S().bench.findIndex((x, i) => !x && !anvilAt(i)); }
  /* Anvils stand on the bench like champions. Selling one opens the armory: four items, thirty seconds (Set 19 game, 27:10). With a full bench they wait. */
  const ANVIL = { component: '조합 아이템 모루', completed: '완성 아이템 모루', artifact: '유물 아이템 모루' };
  const anvilAt = slot => (S().anvils || []).find(a => a.slot === slot);
  function seatAnvils() { (S().anvils || []).forEach(a => { if (a.slot != null && !S().bench[a.slot]) return; a.slot = null; const f = benchFree(); if (f >= 0) a.slot = f; }); }
  function addAnvil(kind) { const s = S(), a = { id: TL.uid('anvil:'), kind, slot: null }; (s.anvils ||= []).push(a); seatAnvils(); addAnvil.last = a; return ANVIL[kind]; }
  function openAnvil(id) {
    const s = S(), a = (s.anvils || []).find(x => x.id === id); if (!a || ![...SHOP_PH, 'augment'].includes(s.phase)) return;
    s.anvils.splice(s.anvils.indexOf(a), 1); queueChoice(a.kind, 4, ANVIL[a.kind], ''); augFire('anvil', a.kind); seatAnvils(); log(`${ANVIL[a.kind]} 판매 → 무기고 개방`, 'item'); TL.save(); render();
  }
  // 실제 게임: 전투 중에도 상점·새로고침·XP 구매·대기석 정리·대기석 유닛 아이템은 가능, 보드 유닛은 전투가 끝날 때까지 고정
  const SHOP_PH = ['planning', 'combat', 'mpwait', 'mpnext'];
  const roundSerial = s => (Number(s?.stage) || 0) * 7 + (Number(s?.round) || 0);
  const shopOK = () => { const s = S(); const r = roundSerial(s); return SHOP_PH.includes(s.phase) && !(s.stage === 1 && s.round < 3) /* 1-2: one champion is given, the shop opens when its fight is over */ && !(Number.isFinite(s.augFlags?.shopDisabledFrom) && Number.isFinite(s.augFlags?.shopDisabledUntil) && r >= s.augFlags.shopDisabledFrom && r <= s.augFlags.shopDisabledUntil); };
  const boardLocked = () => ['combat', 'mpwait', 'mpnext'].includes(S().phase);
  const lockMsg = () => {}; // units on the field stay put during a fight; the game says nothing about it either
  function buy(slot) {
    const s = S(); if (!shopOK()) return;
    const cid = s.shop[slot]; if (!cid) return;
    if (String(cid).startsWith('inst:')) return buyInstrument(slot); if (String(cid).startsWith('two:')) return buyTwo(slot);
    const c = TL.data.champ(cid);
    if (!c) {
      s.shop[slot] = null;
      TL.save(); render();
      return TL.toast('현재 세트 데이터에 없는 오래된 상점 카드라 제거했어.', 'err');
    }
    if (s.gold < c.cost) return TL.toast('골드 부족', 'err');
    const oneStars = (boardLocked() ? benched() : units()).filter(u => baseId(u.champ) === cid && u.star === 1).length;
    const free = benchFree();
    if (free < 0 && oneStars < 2) return TL.toast('대기석이 가득 찼어 (3장째로 합성되는 경우만 구매 가능).', 'err');
    s.gold -= c.cost; s.pool[cid] = Math.max(0, (s.pool[cid] || 0) - 1); s.shop[slot] = null; s.stats.buys++; s.boughtRound = rid();
    const u = { id: TL.uid('u'), champ: cid, star: 1, items: [] };
    seatUnit(u); augFire('buy', u, c.cost);
    log(`${TL.data.name(c)} 구매 −${c.cost}G`, 'buy'); merge(); s.bench = s.bench.slice(0, TL.data.rules().benchSize || 9); while (s.bench.length < (TL.data.rules().benchSize || 9)) s.bench.push(null);
    if (s.augFlags?.aimHigh && c.cost === 5 && c.unlock && s.unlocked[cid]) {
      const seen = Array.isArray(trk().aimHighSeen) ? trk().aimHighSeen : (trk().aimHighSeen = []);
      s.gold += 7;
      if (!seen.includes(cid) && seen.length < 2) {
        seen.push(cid);
        const item = recommendedItem(cid);
        if (item) {
          s.items.push(item);
          log(`높은 곳을 향해: ${TL.data.name(c)} 구매 → 추천 아이템 ${TL.data.itn(item)} + 7G`, 'aug');
        } else log(`높은 곳을 향해: ${TL.data.name(c)} 구매 → 추천 아이템 데이터 없음 · +7G`, 'aug');
      } else log('높은 곳을 향해: 해금 챔피언 구매 → +7G', 'aug');
    }
    cheatStep('b'); TL.save(); render();
  }
  let stood = {}, passing = [], starFx = []; // champions that have just gained a star: { id, star, gone: ids of the two copies }; the next drawing of the own field shows it
  function merge() {
    const s = S(); let changed = true; syncSeraphine();
    while (changed) {
      changed = false;
      for (const star of s.augFlags?.noThreeStar ? [1] : [1, 2]) {
        const groups = {}; (boardLocked() ? benched() : units()).forEach(u => { if (u.star === star) (groups[baseId(u.champ)] = groups[baseId(u.champ)] || []).push(u); });
        for (const [cid, arr] of Object.entries(groups)) {
          if (arr.length < 3) continue;
          const three = arr.sort((a, b) => ((s.board.includes(b) ? 2 : 0) + (b.champ !== cid ? 1 : 0)) - ((s.board.includes(a) ? 2 : 0) + (a.champ !== cid ? 1 : 0))).slice(0, 3);
          const host = three[0]; const items = three.flatMap(u => u.items || []);
          three.slice(1).forEach(u => { dropExtra(u); const bi = s.board.indexOf(u); if (bi >= 0) s.board.splice(bi, 1); const si = s.bench.indexOf(u); if (si >= 0) s.bench[si] = null; });
          host.star = star + 1; host.items = []; ['takedowns', 'permAp', 'fame', 'got', 'beatsOut', 'hats'].forEach(k => { const n = Math.max(...three.map(u => u[k] || 0)); if (n) host[k] = n; });
          items.forEach(i => { const r = TL.itemsUI.equip(host, i, 3); if (r.ok) host.items = r.items; else s.items.push(i); });
          host.perm = three.reduce((p, u) => { for (const k in u.perm || {}) (p ||= {})[k] = Math.max(p[k] || 0, u.perm[k]); return p; }, null) || undefined; augFire('star', cid, host.star); if (host.star === 3) onThreeStar(cid); { const chain = starFx.find(x => three.some(u => u.id === x.id)); starFx = starFx.filter(x => x !== chain); starFx.push({ id: host.id, star: host.star, gone: [...three.slice(1).map(u => ({ id: u.id, champ: u.champ, star })), ...(chain && chain.id !== host.id ? [] : chain?.gone || [])].slice(0, 2) }); }
          log(`★ ${TL.data.name(TL.data.champ(cid))} ${host.star}성 완성!`, 'star'); changed = true;
        }
      }
    }
    seatExtra();
  }
  /* Good Fourtune: a shop of two-star 4-costs, of which one may be bought (at what three copies cost) */
  function buyTwo(slot) {
    const s = S(), id = s.shop[slot].slice(4), c = TL.data.champ(id), cost = c.cost * 3; if (s.gold < cost) return TL.toast('골드 부족', 'err'); if (benchFree() < 0) return TL.toast('대기석이 가득 찼어.', 'err');
    s.gold -= cost; grantChamp(id, 2); s.shop = s.shop.map(() => null); s.locked = false; s.stats.buys++; s.boughtRound = rid(); log(`${TL.data.name(c)} 2★ 구매 −${cost}G`, 'buy'); TL.save(); render();
  }
  function sell(uid) {
    if (uid === 'meep') return sellMeeps(); if (String(uid).startsWith('anvil:')) return openAnvil(uid);
    const s = S(); if (![...SHOP_PH, 'augment'].includes(s.phase)) return;
    const u = findU(uid); if (!u) return; const c = TL.data.champ(u.champ);
    if (boardLocked() && s.board.includes(u)) return lockMsg();
    if (waits(u)) return;
    if (u.noScoutLocked) return TL.toast('NO SCOUT NO PIVOT: 플레이어 전투에 참가한 챔피언은 벤치로 이동하거나 판매할 수 없어.', 'err');
    const v = E.sellValue(c.cost, u.star); s.gold += v; const pid = baseId(u.champ); s.pool[pid] = (s.pool[pid] || 0) + E.copies(u.star); s.stats.sells++; // forms (Seraphine, Sona bands) go back to the base champion's pool
    (u.items || []).forEach(i => { const r = s.augFlags?.salvage && TL.data.item(i)?.type === 'completed' && TL.data.item(i).recipe; r?.length === 2 && !r.some(x => ['spatula', 'frying-pan'].includes(x)) ? s.items.push(...r) : s.items.push(i); }); if (u.contract) { s.cons.contract = (s.cons.contract || 0) + 1; log('음반 계약서 반환 (판매)', 'item'); }
    dropExtra(u); const bi = s.board.indexOf(u); if (bi >= 0) s.board.splice(bi, 1); const si = s.bench.indexOf(u); if (si >= 0) s.bench[si] = null; seatExtra();
    if (s.bandPick === uid) s.bandPick = null;
    cheatStep('s'); if (sel === uid) sel = null; log(`${TL.data.name(c)} ${u.star}★ 판매 +${v}G${u.items?.length ? ' (아이템 반환)' : ''}`, 'sell'); TL.save(); render(); if (scoutTarget == null) TL.ingame.goldUp();
  }
  /* Things a trait lets the player place on their half: Beach Pop's instruments, Rock's Infernal Idol, Rakan's clones. They stay where they were put;
     a champion set down on one changes places with it. The Manager's spotlight is always the last hex of the back row (seen in three games). */
  const SPOT = 27, INST = ['북', '마라카스'];
  function syncObjs() {
    const s = S(), tr = TRS(s.board), tier = n => (tr.find(x => x.name === n) || {}).active ?? -1, want = [], old = s.objs || [];
    if (tier('Rock') >= 0) want.push({ id: 'obj:idol', kind: 'idol', name: '지옥의 우상', hp: 1000 });
    for (let i = 0, n = tier('Beach Pop'); i < (n < 0 ? 0 : n < 1 ? 1 : 2); i++) want.push({ id: 'obj:inst' + i, kind: 'inst', name: INST[i] });
    const rk = tier('Boy Band') >= 0 && s.board.filter(u => u.champ === 'rakan').sort((a, b) => b.star - a.star)[0]; if (rk) for (let i = 0; i < (rk.star >= 3 ? 9 : 2); i++) want.push({ id: 'obj:clone' + i, kind: 'clone', name: '라칸 분신', champ: 'rakan', star: rk.star, hp: 1000 });
    s.augments.forEach(a => { if (TL.augRules.DUMMIES[a.id]) want.push({ id: 'obj:' + a.id, kind: 'dummy', name: '훈련 봇' }); });
    if (!want.length) return s.objs = [];
    const used = new Set([...s.board, ...extra()].map(u => u.pos)), xy = p => [p % 7 + (Math.floor(p / 7) & 1) / 2, Math.floor(p / 7) * .866], far = (a, b) => Math.hypot(xy(a)[0] - xy(b)[0], xy(a)[1] - xy(b)[1]);
    want.forEach(o => { const was = old.find(x => x.id === o.id); if (was && !used.has(was.pos)) { o.pos = was.pos; used.add(o.pos); } });
    want.forEach(o => { if (o.pos != null) return; const was = old.find(x => x.id === o.id), free = Array.from({ length: 28 }, (_, p) => p).filter(p => !used.has(p) && p !== SPOT), at = was ? was.pos : o.kind === 'idol' || o.kind === 'dummy' ? 3 : o.kind === 'clone' ? rk.pos : null;
      const near = p => s.board.reduce((n, u) => n + (far(p, u.pos) < 1.1 ? (memberOf(u, 'Beach Pop') ? 3 : 1) : 0), 0); o.pos = free.sort((a, b) => at != null ? far(a, at) - far(b, at) : near(b) - near(a) || b - a)[0]; used.add(o.pos); });
    return s.objs = want.filter(o => o.pos != null);
  }
  function moveObj(id, pos) {
    const s = S(), o = (s.objs || []).find(x => x.id === id); if (!o || o.pos === pos) return; if (boardLocked()) return lockMsg();
    const u = s.board.find(x => x.pos === pos), p = s.objs.find(x => x.pos === pos); if (u) u.pos = o.pos; else if (p) p.pos = o.pos; o.pos = pos; TL.save(); render();
  }
  function moveUnit(uid, target) {
    const s = S(); const u = findU(uid); if (!u) return; const onBoard = s.board.includes(u);
    if (waits(u) || boardLocked() && (onBoard || target.zone === 'board')) return lockMsg();
    if (target.zone === 'board') {
      const occ = s.board.find(x => x.pos === target.pos);
      const thing = (s.objs || []).find(x => x.pos === target.pos); if (thing && onBoard) thing.pos = u.pos;
      if (onBoard) { if (occ && occ !== u) occ.pos = u.pos; u.pos = target.pos; }
      else { if (occ?.noScoutLocked) return TL.toast('NO SCOUT NO PIVOT: 전투 참가 챔피언은 다른 유닛과 교체해 벤치로 보낼 수 없어.', 'err'); const si = s.bench.indexOf(u), ei = extra().indexOf(u); if (si < 0 && ei < 0) return; const projected = usedTeamSlots(s.board) - (occ ? slotCost(occ) : 0) + slotCost(u); if (projected > maxTeamSlots()) return TL.toast(`배치 인원 초과 (사용 ${projected}/${maxTeamSlots()} 슬롯${u.champ === BARON ? ' · 내셔 남작은 2칸' : ''})`, 'err'); if (occ) { s.board.splice(s.board.indexOf(occ), 1); delete occ.pos; } if (si >= 0) s.bench[si] = occ || null; else extra().splice(ei, 1, ...(occ ? [occ] : [])); u.pos = target.pos; delete u.stand; s.board.push(u); if (baseId(u.champ) === 'sona') s.bandPick = u.id; /* Producer: choose the band on every placement */ }
    } else if (target.zone === 'bench') {
      if (onBoard && u.noScoutLocked) return TL.toast('NO SCOUT NO PIVOT: 플레이어 전투에 참가한 챔피언은 벤치로 이동할 수 없어.', 'err');
      const occ = s.bench[target.slot], anvil = anvilAt(target.slot); if (anvil) { const to = onBoard || extra().includes(u) ? benchFree() : s.bench.indexOf(u); if (to < 0) return; anvil.slot = to; }
      if (onBoard) { s.board.splice(s.board.indexOf(u), 1); const p = u.pos; delete u.pos; s.bench[target.slot] = u; if (occ) { occ.pos = p; s.board.push(occ); } }
      else { const si = s.bench.indexOf(u), ei = extra().indexOf(u); if (si >= 0) s.bench[si] = occ || null; else if (ei >= 0) { delete u.pos; delete u.stand; extra().splice(ei, 1, ...(occ ? [occ] : [])); } else return; s.bench[target.slot] = u; }
    }
    TL.save(); render();
  }
  function moveAnvil(id, slot) {
    const s = S(), a = (s.anvils || []).find(x => x.id === id); if (!a || a.slot === slot) return; const u = s.bench[slot], b = anvilAt(slot);
    if (u) { s.bench[a.slot] = u; s.bench[slot] = null; } else if (b) b.slot = a.slot; a.slot = slot; TL.save(); render();
  }
  /* Two components of the item bench become the completed item, in the place of the second one */
  function combineItems(a, b) {
    const s = S(), x = s.items[a], y = s.items[b], r = a !== b && x && y && TL.data.combine(x, y); if (!r) return false;
    s.items[b] = r.id; s.items.splice(a, 1); fireAug('craft', { item: r }); log(`${TL.data.itn(x)} + ${TL.data.itn(y)} → ${TL.data.name(r)} 완성`, 'item'); TL.save(); render(); return true;
  }
  /* The recipe list of a component lying in the item bench: which other component of the bench would go with it, and "Create Item" */
  TL.itemTip.bench = { // a: the place it was opened at, id: what lay there
    mate: (a, id, other) => { const l = S()?.items || []; return l[a] !== id ? -1 : l.findIndex((x, i) => i !== a && x === other); },
    make(a, id, other) { const b = this.mate(a, id, other); return b >= 0 && combineItems(b, a); }
  };
  /* An item dropped on another one of the item bench. Held on it for a moment, two components become the completed item, before and during a
     fight; let go at once, or on a free place, it only changes its place (LoL Wiki "Item", patch notes 14.23). */
  function dropOnItems(e) {
    let d; try { d = JSON.parse(e.dataTransfer.getData('text/plain')); } catch { return; } if (d.kind !== 'item' || d.from !== 'sim') return;
    e.preventDefault(); e.stopPropagation(); const s = S(), a = +d.idx, id = s.items[a]; if (id !== d.item) return;
    const n = e.target.closest?.('.itm[data-idx]'), b = n ? +n.dataset.idx : -1; if (b >= 0 && b !== a && TL.ingame.forged(b) && combineItems(a, b)) return;
    if (b !== a) { s.items.splice(a, 1); s.items.splice(b < 0 ? s.items.length : b, 0, id); } else return;
    TL.save(); render();
  }
  function equipFromBench(itemIdx, uid) {
    const s = S(); const u = findU(uid); const id = s.items[itemIdx]; if (!u || !id || waits(u)) return;
    const r = TL.itemsUI.equip(u, id, TL.data.rules().maxItemsPerUnit || 3); if (!r.ok) return TL.toast(r.msg, 'err');
    const was = (u.items || []).slice(); u.items = r.items; s.items.splice(itemIdx, 1); const own = boardLocked() && s.board.includes(u), f = own && liveRes?.units.find(x => x.side === 'P' && x.startPos === u.pos && x.champ && !x.clone); if (own) wearNow(u, was); // LoL Wiki: champions can be equipped before or during combat
    if (r.combined) fireAug('craft', { item: r.combined }); log(`${TL.data.itn(id)} → ${TL.data.name(TL.data.champ(u.champ))}${r.combined ? ` (${TL.data.name(r.combined)} 완성)` : ''}`, 'item'); TL.save(); render(); TL.ingame.wear(uid, f && livePlayer?.nodes[f.id] ? { id: f.id, player: () => livePlayer } : null);
  }


  /* ---------- trait progress (Hyperpop Hype · True Damage Bling · Manager gold) and automatic champion unlocks ----------
     Unlock conditions = data/champions.json unlockCondition (game text). Board conditions are checked whenever the board changes;
     combat conditions accumulate from the battle engine's own counters. Conditions whose number is unpublished stay manual. */
  const myTr = () => ({ gold: units().some(u => u.items?.includes('gamblers-blade')) ? Math.min(30, S().gold) : 0, objs: syncObjs().map(o => ({ kind: o.kind, pos: o.pos, ...(o.kind === 'dummy' ? { id: o.id } : {}) })), hype: trk().hype, td: S().tdSide || 'A', instruments: trk().instruments.length, mix: S().mix || null, noAutoBias: true });
  const myBattleOpts = () => ({ stage: S().stage, pHype: trk().hype, pTdSide: S().tdSide || 'A', pTr: myTr(), collab: S().collab || [] });
  const trOpts = (a, b) => ({ pHype: a ? a.hype : 0, pTdSide: a ? a.td : 'A', eHype: b ? b.hype : 0, eTdSide: b ? b.td : 'A', pTr: a || {}, eTr: b || {}, collab: S().collab || [] });
  const TRK0 = () => ({ itsMeKills: 0, preRolls: 0, hyperCasts: 0, hyperKills: 0, captSec: 0, cheers: 0, xayahDmg: 0, xayahInterest: 0, xayahPlayerDmg: 0, bling: 0, blingEarned: 0, bLoss: 0, hype: 0, hypeLv: 0, pyke: false, beachAll: false,
    score8: 0, prizes8: 0, mundoHp: 0, mogulOn: 0, instruments: [], malzDmg: 0, collabInsp: 0, sonaInsp: 0, threeStars: 0, indieOn: false, ionicPc: 0, tdRounds: 0, tdOffer: false, l8w: 0, l8l: 0, l8wDone: false, l8lDone: false, beast: null, scrollOffered: false, biasGiven: 0 });
  function trk() { const s = S(); if (!s.trk) s.trk = TRK0(); else if (s.trk.score8 == null) { const d = TRK0(); Object.keys(d).forEach(k => { if (s.trk[k] === undefined) s.trk[k] = d[k]; }); } return s.trk; } // fill in place: callers keep a reference
  const memberOf = (u, name) => { const c = TL.data.champ(u.champ); return !!c && (c.traits.includes(name) || (u.items || []).some(i => TL.data.item(i)?.grantsTrait === name)); };
  const uniqOf = (B, names) => { const m = new Map(); B.forEach(u => { if (names.some(n => memberOf(u, n))) m.set(u.champ, Math.max(m.get(u.champ) || 0, u.star || 1)); }); return m; };
  const realItems = u => (u.items || []).length;
  const fielding = id => S().board.some(u => u.champ === id);
  const heartsteelMember = u => memberOf(u, 'Heartsteel') || memberOf(u, 'HEARTSTEEL');
  function syncHeartsteelBias() {
    const s = S(); if (!s) return { available: 0, selected: 0 };
    const hs = TRS(s.board).find(t => t.trait?.id === 'heartsteel' || String(t.name || '').toLowerCase() === 'heartsteel' || String(t.ko || '').toLowerCase() === 'heartsteel');
    const available = hs && hs.active >= 2 ? 2 : hs && hs.active >= 1 ? 1 : 0;
    const eligible = s.board.filter(heartsteelMember);
    units().forEach(u => { if (u.bias && (!available || !s.board.includes(u) || !heartsteelMember(u))) u.bias = false; });
    const selected = eligible.filter(u => u.bias);
    selected.slice(available).forEach(u => { u.bias = false; });
    s.cons = s.cons || consInit(); s.cons.bias = available; trk().biasGiven = available;
    return { available, selected: Math.min(selected.length, available) };
  }
  function syncPersistentAugments() {
    const s = S(); if (!s) return; s.augFlags = s.augFlags || {};
    if ((s.augments || []).some(a => a.id === 'no-scout-no-pivot')) s.augFlags.noScoutNoPivot = true;
    if ((s.augments || []).some(a => a.id === 'aim-high')) s.augFlags.aimHigh = true;
    if ((s.augments || []).some(a => a.id === 'it-s-me-baby')) s.augFlags.itsMeBaby = true;
    if ((s.augments || []).some(a => a.id === 'cursed-crown')) {
      s.augFlags.teamSize = Math.max(2, Number(s.augFlags.teamSize) || 0);
      s.augFlags.playerDamageMult = Math.max(2, Number(s.augFlags.playerDamageMult) || 0);
    }
  }
  function pvpLossDamage(survivingUnits) {
    const s = S(); syncPersistentAugments(); const base = E.stageDamage(s.stage) + Math.max(1, Number(survivingUnits) || 0);
    return Math.round(base * Math.max(1, Number(s.augFlags?.playerDamageMult) || 1));
  }
  function battleTrack(res, side) { // pull the player's side counters out of a battle result
    if (!res || !res.stats) return null; const st = res.stats[side] || {}; const mine = res.units.filter(u => u.side === side && !u.monster && !u.clone);
    return { hyperCasts: st.hyperCasts || 0, hyperKills: st.hyperKills || 0, captSec: st.captSec || 0, cheers: st.cheers || 0, dmg: TL.sum(mine.map(u => u.dealt)), mgrGold: st.mgrGold || 0, beachCosts: st.beachCosts || [], captJoin: st.captJoin || [],
      tdKills: st.tdKills || 0, inspire: st.inspire || 0, mogulHp: st.mogulHp || 0, augGold: st.augGold || 0, itemGold: st.itemGold || null, mixGold: st.mixGold || 0, physicalDamage: st.physicalDamage || 0, manaSpent: st.manaSpent || 0, swiftstrikerAttacks: st.swiftstrikerAttacks || 0, aug: st.aug || {}, itsMeKills: mine.find(u => u.startPos === 27)?.itsMeKills || 0, units: mine.map(u => ({ champ: u.champ, star: u.star, kills: u.kills || 0, dealt: u.dealt, taken: u.taken, startPos: u.startPos, ...(u.gain ? { gain: u.gain } : {}), ...(u.hats ? { hats: u.hats } : {}), ...(u.takedowns ? { td: u.takedowns } : {}), ...(u.fame != null ? { fame: u.fame } : {}), ...(u.got ? { got: u.got } : {}), ...(u.beats ? { beats: u.beats } : {}), ...(u.meeps ? { meeps: u.meeps } : {}), ...(u.permAp ? { ap: u.permAp } : {}) })) };
  }
  function freestyle(n, star) { // Akali (True Damage), after every 4 takedowns: A-Side 2/3/20 gold, B-Side 1/1/10 Player Health
    const s = S(); if (!(n > 0)) return; const b = (s.tdSide || 'A') === 'B', v = n * ((b ? [1, 1, 10] : [2, 3, 20])[star - 1] || (b ? 10 : 20));
    if (b) { s.hp = Math.min(100, s.hp + v); log(`프리스타일 B면: 아칼리 처치 관여 → 플레이어 체력 +${v}`, 'sys'); } else { s.gold += v; log(`프리스타일 A면: 아칼리 처치 관여 → +${v}G`, 'gold'); }
  }
  /* Bard's Horn of the Traveler: lies with the items while the player owns a Bard, comes off when he is benched. Meeps wait on the bench until they are sold, 1 XP each. */
  function syncHorn() {
    const s = S(), bards = units().filter(u => u.champ === 'bard'); let n = s.items.filter(i => i === TL.HORN).length;
    benched().forEach(u => { if (u?.items?.includes(TL.HORN)) { u.items = u.items.filter(i => i !== TL.HORN); s.items.push(TL.HORN); n++; } });
    const worn = s.board.some(u => u.items?.includes(TL.HORN)), want = bards.length && !worn ? 1 : 0; if (n === want) return;
    s.items = s.items.filter(i => i !== TL.HORN); if (want) s.items.push(TL.HORN);
  }
  function sellMeeps() { const s = S(), n = s.meeps || 0; if (!n || ![...SHOP_PH, 'augment'].includes(s.phase)) return; s.meeps = 0; if (sel === 'meep') sel = null; addXp(n); log(`정령 ${n}마리 판매 → XP +${n}`, 'xp'); TL.save(); render(); }
  /* Twisted Fate, Wildcard Cortado: a card for each champion in the shop at combat start, loot when the shop was refreshed this round. Hands, odds and boxes: LoL Wiki and TFTips (patch 19.2). */
  const ROYALS = ['ashe', 'viego', 'qiyana', 'wukong', 'elise', 'baron-nashor', 'swain', 'mel'];
  function cardLoot(star) {
    const s = S(), ids = (s.shop || []).map(id => typeof id === 'string' && TL.data.champ(id) ? baseId(id) : null), hand = ids.filter(Boolean), count = l => l.reduce((o, x) => (o[x] = (o[x] || 0) + 1, o), {}), n = count(hand), cost = count(hand.map(id => TL.data.champ(id).cost)), best = Math.max(0, ...Object.values(cost));
    if (!hand.length) return; const got = [], gold = v => { s.gold += v; got.push(`+${v}G`); }, item = id => { s.items.push(id); got.push(TL.data.itn(id)); }, champ = (id, st = 1) => { if (id && grantChamp(id, st)) got.push(TL.data.name(TL.data.champ(id)) + (st > 1 ? ` ${st}성` : '')); }, of = c => champ(randChamp(c)?.id);
    const anvil = kind => got.push(addAnvil(kind)), third = l => l[TL.rand(l.length)](), all = l => l.every(id => n[id]);
    const royal = ROYALS.filter(id => n[id]).length, lucky = ids.some((_, i) => [0, 1, 2].every(k => ids[i + k] && TL.data.champ(ids[i + k]).cost === 7));
    let name;
    if (n['twisted-fate'] === 5) { name = '조커 다섯 장'; champ('twisted-fate', 4); }
    else if (Object.values(n).includes(5)) { name = '완벽한 파이브 카드'; champ(hand[0], 3); item(TL.pick(itemPool('completed')).id); }
    else if (n.graves >= 4) { name = '공범'; champ('graves', 2); ['eternal-pact', 'beach-pop-emblem'].forEach(item); s.cons.reforger = (s.cons.reforger || 0) + 1; got.push('재조합기'); }
    else if (n.jhin === 4) { name = '넷!'; for (let i = 0; i < 4; i++) item('b-f-sword'); s.freeRerolls = (s.freeRerolls || 0) + 4; got.push('무료 새로고침 4회'); gold(4); }
    else if (lucky) { name = '행운의 7'; gold(40); }
    else if (royal === 5) { name = '로열 플러시'; item('tacticians-crown'); }
    else if (all(['evelynn', 'ahri', 'akali-k-da', 'kai-sa'])) { name = 'K/DA 완전체'; item('hellfire-hatchet'); s.cons.reforger = (s.cons.reforger || 0) + 1; got.push('재조합기'); }
    else if (best === 5 && !s.tfFive) { name = '같은 비용 5장'; s.tfFive = true; const own = units().filter(u => u.champ === 'twisted-fate').reduce((a, u) => a + E.copies(u.star), 0);
      third([() => { anvil('completed', '완성 아이템 모루'); gold(12); }, ...(own >= 3 && own <= 5 ? [] : [() => { anvil('component', '조합 아이템 모루'); champ('twisted-fate'); gold(12); }]), () => { item(TL.pick(itemPool('completed')).id); gold(10); }]); }
    else if (best === 5) { name = '같은 비용 5장'; third([() => [4, 3, 2, 1].forEach(of), () => gold(12), () => { of(5); gold(6); }]); }
    else if (best === 4) { name = '같은 비용 4장'; third([() => { of(4); of(3); }, () => gold(6), () => item(TL.pick(comps()).id)]); }
    else if (best === 3) { name = '같은 비용 3장'; const r = Math.random(); of(r < .75 ? 3 : r < .95 ? 4 : 5); }
    else { name = '카드'; gold(star >= 3 ? 100 : 1); }
    log(`트위스티드 페이트 · ${name} → ${got.filter(Boolean).join(', ') || '받을 자리가 없음'}`, 'item'); merge();
  }
  /* Smeech: "After unleashing 15 Beats, gain an emblem of a trait you don't have active and increase the number of Beats required." The counts of the game itself and which emblem comes: TFTips (patch 19.2) */
  /* Smeech: Beats for the 1st, 2nd … Emblem: the client's table CT_Smeech19_BeatRequirements with its BaseBeatReq of 15 on top */ const BEATS = [30, 120, 225, 360, 600, 840, 1050, 1275, 1500, 1750, 2000, 2500, 5000], beatsNeed = () => (BEATS[S()?.trk?.smeech || 0] || 5000);
  function missingEmblem() {
    const s = S(), on = new Set(TRS(s.board).filter(t => t.active >= 0).map(t => t.name)), own = new Set([...s.items, ...units().flatMap(u => u.items || [])]), all = itemPool('emblem').filter(i => i.grantsTrait && !on.has(i.grantsTrait) && !own.has(i.id)), here = all.filter(i => s.board.some(u => TL.data.champ(u.champ)?.traits.includes(i.grantsTrait)));
    return TL.pick(here.length > 1 ? here : all)?.id;
  }
  function championLoot(units, playerCombat) { // gold and loot that an Ability text promises
    const s = S(), T = trk();
    const own = x => s.board.find(v => v.pos === x.startPos && v.champ === x.champ);
    units.forEach(x => { const u = (x.fame != null || x.got) && own(x); if (!u) return; if (x.fame != null) { if (x.fame >= 175 && (u.fame || 0) < 175) log('일라오이가 플래티넘에 돌입했습니다! 내구력 15%, 스킬 사용 시 1골드', 'star'); u.fame = x.fame; } if (x.got) u.got = x.got; }); // their gold has dropped as coins during the fight
    units.forEach(x => { const u = x.beats && own(x); if (!u) return; u.beatsOut = x.beats; for (let need; u.beatsOut >= (need = beatsNeed()); ) { const id = missingEmblem(); T.smeech = (T.smeech || 0) + 1; u.beatsOut -= need; if (id) { s.items.push(id); log(`스미치: 비트 ${need}개 발산 → ${TL.data.itn(id)}`, 'item'); } } });
    units.forEach(x => { if (x.meeps) { s.meeps = (s.meeps || 0) + x.meeps; log(`여행자 나팔: 정령 ${x.meeps}마리가 대기석으로 (판매하면 1마리에 XP 1)`, 'xp'); } });
    const tf = s.rolledAt === rid() && s.board.filter(u => u.champ === 'twisted-fate').sort((a, b) => b.star - a.star)[0]; if (tf) cardLoot(tf.star);
  }
  const hatsAfter = (n = 0, [more, lost]) => Math.floor((n + more) * (lost ? .8 : 1)); // Cappa Juice: "On death lose 20% of all Hats"
  function applyTrack(pb, win, playerCombat) {
    const s = S(); const T = trk(); const b = pb && pb.trk; if (!b) return;
    (b.units || []).forEach(x => { const u = x.hats && s.board.find(v => v.pos === x.startPos && v.champ === x.champ); if (u) u.hats = hatsAfter(u.hats, x.hats); });
    (b.units || []).forEach(x => { const u = x.gain && s.board.find(v => v.pos === x.startPos && v.champ === x.champ); if (u) { u.perm ||= {}; for (const k in x.gain) u.perm[k] = (u.perm[k] || 0) + x.gain[k]; } });
    (b.units || []).forEach(x => { const u = (x.td || x.ap) && s.board.find(v => v.pos === x.startPos && v.champ === x.champ); if (!u) return; if (x.td) { const was = u.takedowns || 0; u.takedowns = was + x.td; if (u.champ === 'akali-true-damage') freestyle(Math.floor(u.takedowns / 4) - Math.floor(was / 4), u.star); } if (x.ap) u.permAp = (u.permAp || 0) + x.ap; }); // Viego's swords, Neeko's Ability Power
    T.hyperCasts += b.hyperCasts; T.hyperKills += b.hyperKills; T.captSec += b.captSec; T.cheers += b.cheers;
    T.augPhysicalDamage = (Number(T.augPhysicalDamage) || 0) + (Number(b.physicalDamage) || 0);
    T.augManaSpent = (Number(T.augManaSpent) || 0) + (Number(b.manaSpent) || 0);
    T.augSwiftAttacks = (Number(T.augSwiftAttacks) || 0) + (Number(b.swiftstrikerAttacks) || 0);
    augFire('combat', { win, pvp: !!playerCombat, T: b, foe: pb.opp, hit: win ? E.stageDamage(s.stage) + Math.max(1, pb.mySurv || 1) : 0 });
    if (fielding('xayah')) T.xayahDmg += b.dmg;
    if ((T.beachN = new Set(b.beachCosts).size) >= 5) T.beachAll = true;
    if (b.mgrGold) { s.gold += b.mgrGold; log(`매니저: 스포트라이트 골드 +${b.mgrGold}G`, 'gold'); }
    if (b.mixGold && playerCombat) { s.gold += b.mixGold; log(`일류 비트 믹서: 처치 골드 +${b.mixGold}G`, 'gold'); }
    s.mixUsed = mixState()?.mix || null;
    if (b.augGold) { log(`전투 중 얻은 골드: +${b.augGold}G`, 'gold'); s.gold += Math.max(0, b.augGold - (b.laid || 0)); } /* what was not seen to drop (a skipped fight) */ Object.entries(b.itemGold || {}).forEach(([k, n]) => { (T.itemGold ||= {})[k] = (T.itemGold[k] || 0) + n; });
    if (Number.isFinite(b.itsMeKills)) T.itsMeKills = b.itsMeKills;
    b.captJoin.forEach(id => { if (TL.data.champ(id) && TL.data.champ(id).cost <= 5) { seatUnit({ id: TL.uid('u'), champ: id, star: 1, items: [] }); log(`클래식: 매혹된 ${TL.data.name(TL.data.champ(id))}이(가) 대기석에 합류 (15%)`, 'buy'); } });
    if (s.level >= 7 && s.gold >= 85) T.pyke = true;
    set19AfterCombat(b, win, playerCombat); championLoot(b.units || [], playerCombat);
    const tl = TRS(s.board); const act = name => tl.find(x => x.name === name && x.active >= 0);
    if (playerCombat) { // Hyperpop: after player combat, Hype = star Hype + 1 per takedown, × trait multiplier (tier text)
      const hp = act('Hyperpop'); const H = TL.data.rules().hyperpop || {};
      if (hp) { const mult = +((hp.trait.tiers[hp.active].effect || '').match(/([\d.]+)x Hype/) || [0, 1])[1];
        const man = act('Hype Man'); const every = H.hypeManEvery || 2500;
        const hu = b.units.filter(u => { const c = TL.data.champ(u.champ); return c && c.traits.includes('Hyperpop'); });
        let base = TL.sum(hu.map(u => (H.hypeByStar || [3, 6, 12, 40])[Math.min(4, u.star) - 1] + u.kills * (H.perTakedown ?? 1)));
        const extra = man ? TL.sum(hu.map(u => Math.floor(u.dealt / every) + Math.floor(u.taken / every))) : 0;
        const gain = Math.round(base * mult) + extra; hypeFx = { was: T.hype, from: hu.map(u => ({ champ: u.champ, n: TL.clamp(Math.round((H.hypeByStar || [3, 6, 12, 40])[Math.min(4, u.star) - 1] / 3 + u.kills), 1, 7) })) }; T.hype += gain;
        const lv = (H.levels || []).filter(x => T.hype >= x).length; const up = lv > T.hypeLv; const lv0 = T.hypeLv; T.hypeLv = lv;
        log(`하이퍼팝 열광 +${gain} (총 ${T.hype}${extra ? ` · 바람잡이 저장 ${extra}` : ''})${up ? ` → 열광 레벨 ${lv} 도달` : ''}`, 'sys'); if (up) hypeRewards(lv0, lv); }
      const td = act('True Damage'); // True Damage Bling (tier text): A-Side win, B-Side lose
      if (td) { const side = s.tdSide || 'A'; const L = td.trait.sides || {}; const txt = (L[side] || [])[Math.min(td.active, (L[side] || []).length - 1)] || (td.trait.tiers[td.active].effect || '');
        let g = 0;
        if (side === 'A') { const m = txt.match(/(\d+) Bling on kill \+ (\d+) if you win/); if (m) g = b.tdKills * +m[1] + (win ? +m[2] : 0); T.bLoss = 0; }
        else { const m = (L.B || [])[0]?.match(/gain (\d+) Bling \+ (\d+) per consecutive loss/); if (!win) { g = m ? +m[1] + +m[2] * T.bLoss : 0; T.bLoss++; } else { const lost = Math.floor(T.bling * +((L.B || [])[0]?.match(/lose (\d+)% of your Bling/) || [0, 10])[1] / 100); T.bling -= lost; T.bLoss = 0; if (lost) log(`True Damage B면: 승리 → 블링 −${lost}`, 'sys'); }
          if (td.active >= 1) { s.hp = Math.min(100, s.hp + 2); addXp(2); log('True Damage B면: 플레이어 체력 +2 · XP +2', 'sys'); } }
        if (g) { T.bling += g; T.blingEarned += g; log(`True Damage ${side}면: 블링 +${g} (보유 ${T.bling} · 누적 ${T.blingEarned})`, 'sys'); }
        if (++T.tdRounds % (tdRules().every || 4) === 0) { T.tdOffer = true; T.tdAt = 0; } }
    }
  }
  /* unlock checks: return true/false, or null = manual (requirement number not published) */
  const LV = n => S().level >= n;
  const UNLOCK_VEST = B => B.some(u => /Caster|Marksman/.test(TL.data.champ(u.champ)?.role || '') && (u.items || []).includes('chain-vest'));
  const UNLOCK = {
    kobuko: B => B.some(u => u.champ === 'ziggs' && u.star >= 2 && realItems(u) >= 1),
    ashe: B => B.some(u => memberOf(u, 'Beach Pop') && realItems(u) >= 2),
    lulu: () => trk().hyperCasts >= 10,
    samira: B => B.some(u => ['Classical', 'Renegade', 'Trickshot'].some(n => memberOf(u, n)) && realItems(u) >= 2),
    seraphine: () => trk().preRolls >= 4,
    tristana: () => trk().hyperKills >= 5,
    evelynn: B => uniqOf(B, ['K/DA', 'Renegade']).size >= 3,
    tibbers: B => B.some(u => u.champ === 'annie' && u.star >= 2 && realItems(u) >= 1),
    alistar: B => LV(7) && UNLOCK_VEST(B),
    alune: B => LV(7) && uniqOf(B, ['Heartsteel', 'Prodigy']).size >= 4,
    jinx: B => LV(7) && B.some(u => ['Ionic Spark', 'Hitmaker'].some(n => memberOf(u, n)) && realItems(u) >= 3),
    kayle: B => LV(7) && uniqOf(B, ['Pentakill', 'Swiftstriker']).size >= 4,
    thresh: () => trk().captSec >= 275,
    vayne: B => LV(7) && TL.sum([...uniqOf(B, ['Rock', 'Trickshot']).values()]) >= 5,
    wukong: () => trk().xayahDmg >= 25000,
    yasuo: B => LV(7) && TL.sum([...uniqOf(B, ['True Damage', 'Slayer']).values()]) >= 6,
    zac: B => LV(7) && uniqOf(B, ['Beach Pop', 'Juggernaut']).size >= 5,
    'akali-k-da': B => !S().unlocked['akali-true-damage'] && TL.sum([...uniqOf(B, ['K/DA']).values()]) >= 12,
    'akali-true-damage': () => !S().unlocked['akali-k-da'] && trk().blingEarned >= 320,
    aphelios: () => units().some(u => (u.champ === 'alune' || u.champ === 'yone') && u.star >= 2),
    gwen: () => trk().cheers >= 250,
    janna: () => trk().xayahInterest >= 25,
    'lee-sin': () => trk().xayahPlayerDmg >= 40,
    mordekaiser: B => TL.sum([...uniqOf(B, ['Pentakill']).values()]) >= 9,
    pyke: () => trk().pyke,
    taliyah: () => trk().beachAll,
    teemo: () => trk().hype >= 900,
    vladimir: B => LV(8) && B.length > 0 && B.filter(u => u.pos < 14).length === 1,
    rakan: () => LV(8) && trk().l8wDone && trk().l8lDone,
    smeech: B => LV(9) && TRS(B).filter(t => t.active >= 0 && t.trait && t.trait.type !== 'unique').length >= 9,
    sona: () => LV(10) && trk().sonaInsp >= 20,
    'baron-nashor': () => trk().instruments.length >= 5 && trk().malzDmg >= 60000,
  };
  /* Teams of the Team Planner. They belong to the player, not to one game. One team at a time is switched on: its champions are marked in the shop. */
  const teamsBox = () => {
    const T = TL.state.teams || (TL.state.teams = { list: [], sort: 'viewed', active: null, open: null }), s = S();
    if (s?.targetParty?.length && !T.list.length) { const t = newTeam(s.targetParty, s.targetName); T.list.push(t); T.open = t.id; if (!s.targetOff) T.active = t.id; } // the one team of earlier versions
    if (s?.targetParty) { delete s.targetParty; delete s.targetName; delete s.targetOff; }
    return T;
  };
  const cleanTeam = ids => { const ok = plannerData().validChampIds, out = []; [...new Set(ids || [])].forEach(id => { if (ok.has(id) && teamSlots([...out, id]) <= 10) out.push(id); }); return out; };
  const teamSlots = ids => ids.reduce((n, id) => n + (id === BARON ? 2 : 1), 0);
  const DEFAULT_NAME = /^새 팀( \(\d+\))?$/;
  function newTeam(ids = [], name = '') { const now = Date.now(); return { id: TL.uid('t'), name: name || '', champs: cleanTeam(ids), made: now, viewed: now, used: 0 }; }
  function saveTeam(t) { // a new team is listed from its first champion on
    const T = TL.state.teams; if (T.list.includes(t)) return; if (!t.name) { const names = new Set(T.list.map(x => x.name)); let n = 1, v = '새 팀'; while (names.has(v)) v = `새 팀 (${++n})`; t.name = v; }
    T.list.push(t); T.open = t.id; if (draft === t) { if (draftOn) activate(t); draft = null; }
  }
  const activate = t => { const T = TL.state.teams; T.active = t ? t.id : null; if (t) t.used = Date.now(); };
  let draft = null, draftOn = true, plannerView = null; // draft: the "새 팀" being made, not saved while it is empty
  const openTeam = () => { const T = teamsBox(); return draft || T.list.find(t => t.id === T.open) || (draft = newTeam()); };
  const teamOn = t => t === draft ? draftOn : teamsBox().active === t.id;
  const targetParty = () => { const T = teamsBox(); return T.list.find(t => t.id === T.active)?.champs || []; };
  /* How far each condition is, as [have, need]: the client writes "2/6" under every condition by itself (yasuo at 48:38 of the footage), and a
     streak as the streak of the moment (its texts: "전투 연속 승리 @Value@/@RequiredValue@"). A condition that is met stays full. */
  function unlockSteps(id) {
    const s = S(), B = s.board || [], T = trk(), n = ns => uniqOf(B, ns).size, stars = ns => TL.sum([...uniqOf(B, ns).values()]);
    const items = ok => Math.max(0, ...B.filter(ok).map(realItems)), of = (...ns) => u => ns.some(x => memberOf(u, x));
    const f = {
      kobuko: () => [[items(u => u.champ === 'ziggs' && u.star >= 2), 1]], tibbers: () => [[items(u => u.champ === 'annie' && u.star >= 2), 1]],
      ashe: () => [[items(of('Beach Pop')), 2]], samira: () => [[items(of('Classical', 'Renegade', 'Trickshot')), 2]], jinx: () => [[items(of('Ionic Spark', 'Hitmaker')), 3]],
      alistar: () => [[UNLOCK_VEST(B) ? 1 : 0, 1]], evelynn: () => [[n(['K/DA', 'Renegade']), 3]], alune: () => [[n(['Heartsteel', 'Prodigy']), 4]], kayle: () => [[n(['Pentakill', 'Swiftstriker']), 4]], zac: () => [[n(['Beach Pop', 'Juggernaut']), 5]],
      vayne: () => [[stars(['Rock', 'Trickshot']), 5]], yasuo: () => [[stars(['True Damage', 'Slayer']), 6]], 'akali-k-da': () => [[stars(['K/DA']), 12]], mordekaiser: () => [[stars(['Pentakill']), 9]],
      aphelios: () => [[units().some(u => (u.champ === 'alune' || u.champ === 'yone') && u.star >= 2) ? 1 : 0, 1]], pyke: () => [[T.pyke ? 85 : s.gold, 85]], taliyah: () => [[T.beachAll ? 5 : T.beachN || 0, 5]],
      vladimir: () => { const k = B.filter(u => Number(u.pos) < 14).length; return [[k, 1]]; }, smeech: () => [[TRS(B).filter(t => t.active >= 0 && t.trait && t.trait.type !== 'unique').length, 9]],
      lulu: () => [[T.hyperCasts, 10]], seraphine: () => [[T.preRolls, 4]], tristana: () => [[T.hyperKills, 5]], thresh: () => [[T.captSec, 275]], wukong: () => [[T.xayahDmg, 25000]], 'akali-true-damage': () => [[T.blingEarned, 320]],
      sona: () => [[T.sonaInsp, 20]], gwen: () => [[T.cheers, 250]], janna: () => [[T.xayahInterest, 25]], 'lee-sin': () => [[T.xayahPlayerDmg, 40]], teemo: () => [[T.hype, 900]],
      'baron-nashor': () => [[T.instruments.length, 5], [T.malzDmg, 60000]], rakan: () => [[T.l8wDone ? 4 : T.l8w, 4], [T.l8lDone ? 3 : T.l8l, 3]],
    }[id];
    return f ? f().map(([v, max]) => [id === 'vladimir' ? v : Math.min(max, Math.floor(+v || 0)), max]) : [];
  }
  function targetUnlockProgress(c) {
    const s = S(); if (s.unlocked[c.id]) return { text: '해금 완료', pct: 100, done: true, steps: [] };
    const steps = unlockSteps(c.id), need = +((c.unlockCondition || '').match(/^Req\. Lvl (\d+)/) || [])[1] || 0;
    const part = steps.map(([v, max]) => c.id === 'vladimir' ? (v === 1 ? 1 : 0) : v / max), all = c.id === 'rakan' ? TL.sum(part) / 2 : Math.min(...part, need ? Math.min(1, s.level / need) : 1);
    return { text: steps.map(x => x.join('/')).join(' · '), pct: steps.length ? Math.round(all * 100) : null, steps };
  }
  // The text of the window: one paragraph per condition, each with its count
  function unlockLines(c, p = targetUnlockProgress(c)) {
    const full = (TL.data.ko() && c.unlockConditionKo || c.unlockCondition || '').replace(/^(?:요구 레벨: |Req\. Lvl )\d+ - /, ''), t = p.steps?.length > 1 || ['rakan', 'baron-nashor'].includes(c.id) ? full.split(/, |(?<=ensemble)\. /) : [full];
    return t.map((x, i) => ({ text: x, count: p.steps?.[i]?.join('/') || '' }));
  }
  function targetPlannerTraits() { return plannerData().traits; }
  /* The unlock tracker over the shop: the client's panel (ui_unlocks/unlocknub), its two side tabs and its Korean words */
  let unlockOpen = false, unlockTab = 'plan';
  function unlockPanelHTML() {
    const s = S(), plan = unlockTab === 'plan';
    const list = (plan ? targetParty().map(id => TL.data.champ(id)) : TL.data.champs().filter(c => s.unlocked[c.id])).filter(c => c && c.unlock && !c.formOf);
    const rows = list.map(c => {
      const p = targetUnlockProgress(c), full = TL.data.ko() && c.unlockConditionKo || c.unlockCondition || '', lv = full.match(/^요구 레벨: (\d+) - /);
      return `<li class="${p.done ? 'done' : ''}"><span class="uk-pic cost-${c.cost}">${TL.ui.champ(c, 'xs')}${p.done ? '' : '<i class="uk-lock"></i>'}${p.done || !p.pct ? '' : `<i class="uk-bar"><b style="width:${p.pct}%"></b></i>`}<em>${TL.esc(TL.data.name(c))}</em></span>
        <span class="uk-tx">${lv ? `<u class="${s.level < +lv[1] ? 'low' : ''}">요구 사항: ${lv[1]}레벨</u>` : ''}${unlockLines(c, p).map(l => `<span>${TL.esc(l.text)}</span>${l.count ? `<b>${l.count}</b>` : ''}`).join('')}${p.done ? '<b>해금했습니다!</b>' : ''}</span></li>`;
    }).join('');
    return `<div class="uk-panel" id="sUnlockPanel"><h4>${plan ? '팀 구성 해금 유닛' : '해금한 챔피언'}</h4><ul>${rows || (plan ? '<li class="uk-none">해금 챔피언을 팀 구성에 추가하고 퀘스트를 확인하세요.</li>' : '')}</ul>
      <button type="button" class="hb uk-tab plan ${plan ? 'on' : ''}" data-uk="plan" title="팀 구성 해금 유닛" aria-label="팀 구성 해금 유닛"></button><button type="button" class="hb uk-tab got ${plan ? '' : 'on'}" data-uk="got" title="해금한 챔피언" aria-label="해금한 챔피언"></button></div>`;
  }
  /* Team Planner, laid out like the client's own window: units by cost on the left, the traits of the team, the team on splash cards.
     Card frames, hexes and icons are the client's (teamplanner atlas on CommunityDragon). */
  const traitIcon = n => { const i = TL.img.traitByName(n); return i ? `<img src="${TL.esc(i)}" alt="" title="${TL.esc(TL.data.tn(n))}">` : ''; };
  let plannerOpen = false, plannerMore = false; const plannerUndo = [];
  const had = () => S()?.unlocked || {}, drawSim = () => { if (TL.current === 'sim') render(); };
  const unlockBar = c => { if (!S() || !c.unlock || had()[c.id]) return ''; const p = targetUnlockProgress(c).pct; return p ? `<span class="pl-bar"><i style="width:${p}%"></i></span>` : ''; }; // how far the unlock is, on the picture
  /* "내 팀": the saved teams, as in the Set 19 video (846–852 s); words from the game's Korean texts */
  const TEAM_SORT = { viewed: '최근 확인', made: '최근 생성', used: '최근 사용', name: '이름순' };
  function myTeamsHTML() {
    const T = teamsBox(), list = [...T.list].sort(T.sort === 'name' ? (a, b) => a.name.localeCompare(b.name, 'ko') : (a, b) => (b[T.sort] || 0) - (a[T.sort] || 0));
    const face = id => { const c = TL.data.champ(id); return `<span class="mt-u c${c.cost}" title="${TL.esc(TL.data.name(c))}"><img src="${TL.img.champ(id) || ''}" alt="">${unlockBar(c)}${c.unlock ? `<i class="pl-lock ${had()[id] ? 'open' : ''}"></i>` : ''}</span>`; };
    return `<div class="pl mt"><h3>내 팀 <i class="pl-help" title="팀 구성에서 여러 팀을 저장해 두고 게임에서 활용하세요.">?</i></h3><button type="button" class="win-x" data-close aria-label="닫기"></button>
      <label class="mt-sort"><span>${TEAM_SORT[T.sort]}</span><em></em><select aria-label="정렬" data-mt-sort>${Object.entries(TEAM_SORT).map(([k, v]) => `<option value="${k}" ${k === T.sort ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <div class="mt-tools"><button type="button" class="pl-btn" data-mt-paste><i class="bp"></i>팀 붙여넣기</button><button type="button" class="pl-btn" data-mt-snapshot><i class="bs"></i>스냅샷</button><button type="button" class="pl-btn" data-mt-new><i class="bn"></i>새 팀</button></div>
      <div class="mt-list">${list.map(t => `<div class="mt-row" data-mt-row="${t.id}"><button type="button" class="mt-open" data-mt-open="${t.id}" aria-label="${TL.esc(t.name)} 열기"></button><b>${TL.esc(t.name)}</b><span class="mt-us">${t.champs.map(face).join('')}${'<span class="mt-u none"></span>'.repeat(Math.max(0, 10 - teamSlots(t.champs)))}</span>
        <button type="button" class="pl-tog ${T.active === t.id ? 'on' : ''}" role="switch" aria-checked="${T.active === t.id}" aria-label="${TL.esc(t.name)} 상점에 표시" data-mt-on="${t.id}"><i></i></button><button type="button" class="mt-dots" aria-label="${TL.esc(t.name)} 메뉴" data-mt-menu="${t.id}"><i></i></button></div>`).join('') || '<p class="mt-none">첫 팀을 생성해 보세요!</p>'}</div></div>`;
  }
  const boardTeam = () => cleanTeam((S()?.board || []).map(u => baseId(u.champ)));
  function openMyTeams() {
    const top = TL.$('#modalBody .mt-list')?.scrollTop || 0; plannerView = 'list'; if (draft && !draft.champs.length) draft = null;
    const T = teamsBox(); T.list = T.list.filter(t => t.champs.length || !DEFAULT_NAME.test(t.name)); if (!T.list.some(t => t.id === T.active)) T.active = null;
    TL.modal('내 팀', myTeamsHTML(), { className: 'planner-modal', onOpen: body => {
      scaleWindow(); body.querySelector('.mt-list').scrollTop = top; const win = body.querySelector('.pl');
      const on = (q, fn) => body.querySelectorAll(q).forEach(b => b.onclick = e => fn(b, e)), get = id => T.list.find(t => t.id === id), redo = () => { TL.save(); drawSim(); openMyTeams(); };
      const edit = t => { draft = T.list.includes(t) ? null : t; draftOn = true; if (!draft) { T.open = t.id; t.viewed = Date.now(); } plannerUndo.length = 0; TL.save(); openTargetPartyPlanner(); };
      const add = (ids, name) => { const t = newTeam(ids, name); draft = t; draftOn = false; saveTeam(t); drawSim(); edit(t); };
      const box = (html, wire) => { win.insertAdjacentHTML('beforeend', `<div class="mt-ask"><div>${html}</div></div>`); const a = win.lastElementChild; a.onclick = e => { if (e.target === a) a.remove(); }; a.querySelector('[data-no]').onclick = () => a.remove(); wire(a); };
      on('[data-close]', TL.closeModal); on('[data-mt-open]', b => edit(get(b.dataset.mtOpen))); on('[data-mt-new]', () => edit(newTeam()));
      body.querySelector('[data-mt-sort]').onchange = e => { T.sort = e.target.value; redo(); };
      on('[data-mt-on]', b => { activate(T.active === b.dataset.mtOn ? null : get(b.dataset.mtOn)); redo(); });
      on('[data-mt-snapshot]', () => { const ids = boardTeam(); if (!ids.length) return TL.toast('게임보드에서 챔피언을 찾지 못했습니다.', 'err'); add(ids); });
      const paste = text => { const r = TL.planner.decode(text); if (!r.ok || r.setMismatch) return false; add(r.champs); return true; };
      on('[data-mt-paste]', async () => {
        let text = null; try { text = await navigator.clipboard.readText(); } catch (e) { /* the browser does not hand it over: ask for it */ }
        if (text != null) { if (!paste(text)) TL.toast('클립보드에서 팀 코드를 인식하지 못했습니다.', 'err'); return; }
        box('<h4>팀 붙여넣기</h4><input aria-label="팀 코드" placeholder="팀 코드"><p><button type="button" class="pl-btn" data-yes>확인</button><button type="button" class="pl-btn" data-no>취소</button></p>', a => { const f = a.querySelector('input'); f.focus(); a.querySelector('[data-yes]').onclick = () => { if (!paste(f.value)) { f.value = ''; f.placeholder = '팀 코드를 인식하지 못했습니다.'; f.focus(); } }; });
      });
      on('[data-mt-menu]', (b, e) => { e.stopPropagation(); const was = win.querySelector('.mt-menu'), t = get(b.dataset.mtMenu); was?.remove(); if (was?.dataset.of === t.id) return;
        const row = b.closest('.mt-row'), y = row.offsetTop - row.parentNode.scrollTop + row.parentNode.offsetTop + 112;
        win.insertAdjacentHTML('beforeend', `<div class="mt-menu" data-of="${t.id}" style="top:${Math.min(y, 640)}px"><button type="button" data-copy ${t.champs.length ? '' : 'disabled'}>팀 코드 복사</button><button type="button" data-del>팀 삭제</button></div>`); const m = win.lastElementChild;
        m.querySelector('[data-copy]').onclick = () => { m.remove(); TL.planner.copy(TL.planner.encode(t.champs).code); };
        m.querySelector('[data-del]').onclick = () => { m.remove(); box(`<h4>팀 삭제</h4><span><b>${TL.esc(t.name)}</b> 팀을 삭제하시겠습니까?</span><p><button type="button" class="pl-btn" data-yes>삭제</button><button type="button" class="pl-btn" data-no>취소</button></p>`, a => { a.querySelector('[data-yes]').onclick = () => { T.list = T.list.filter(x => x !== t); if (T.active === t.id) T.active = null; if (T.open === t.id) T.open = null; redo(); }; }); };
      });
      win.addEventListener('click', e => { if (!e.target.closest('.mt-menu,.mt-dots')) win.querySelector('.mt-menu')?.remove(); }); body.querySelector('.mt-list').onscroll = () => win.querySelector('.mt-menu')?.remove();
    } });
  }
  const openPlanner = () => plannerView === 'edit' ? openTargetPartyPlanner() : openMyTeams(); // opens where it was left
  function targetPartyPlannerHTML() {
    const s = S(), now = openTeam(), selected = now.champs, on = teamOn(now), traits = targetPlannerTraits(), filter = traits.find(t => t.id === targetTraitFilter) || null;
    if (!filter) targetTraitFilter = 'all';
    const roster = plannerData().champions.filter(c => (!plannerOpen || !c.unlock || had()[c.id]) && (!filter || (c.traits || []).includes(filter.name))).sort((a, b) => TL.data.name(a).localeCompare(TL.data.name(b), 'ko'));
    const unit = c => { const on = selected.includes(c.id),  art = TL.img.champ(c.id);
      return `<button type="button" class="pl-u c${c.cost} ${on ? 'on' : ''}" data-tp-pick="${c.id}" aria-pressed="${on}" title="${TL.esc(TL.data.name(c))}"><span class="pl-pic">${art ? `<img src="${art}" alt="" loading="lazy">` : ''}${c.unlock ? `<i class="pl-lock ${had()[c.id] ? 'open' : ''}" title="${had()[c.id] ? '해금됨' : '해금 필요'}"></i>` : ''}<span class="pl-ti">${(c.traits || []).map(traitIcon).join('')}</span></span><b>${TL.esc(TL.data.name(c))}</b></button>`; };
    const costs = [...new Set(roster.map(c => c.cost))].sort((a, b) => a - b);
    const team = selected.map(id => TL.data.champ(id)).filter(Boolean), free = Math.max(0, 10 - teamSlots(selected));
    const cards = team.map(c => { const art = TL.img.champSplash(c.id) || TL.img.champ(c.id);
      return `<button type="button" class="pl-card c${c.cost}" data-tp-remove="${c.id}" title="${TL.esc(TL.data.name(c))} 빼기">${art ? `<img src="${art}" alt="" onerror="this.onerror=null;this.src='${TL.img.champ(c.id)}'">` : ''}${unlockBar(c)}${c.unlock ? `<i class="pl-lock ${had()[c.id] ? 'open' : ''}"></i>` : ''}<span class="pl-ti">${(c.traits || []).map(traitIcon).join('')}</span><b>${TL.esc(TL.data.name(c))}</b></button>`; }).join('') + '<span class="pl-card none"></span>'.repeat(free);
    const syn = traits.map(t => { const n = team.filter(c => (c.traits || []).includes(t.name)).length; if (!n) return null; const tiers = t.tiers || [], at = tiers.filter(x => n >= x.min).length; return { t, n, at, max: tiers.length, next: (tiers.find(x => x.min > n) || tiers[tiers.length - 1] || {}).min || n }; }).filter(Boolean).sort((a, b) => (b.at > 0) - (a.at > 0) || b.at / b.max - a.at / a.max || b.n - a.n);
    const tone = x => !x.at ? 0 : x.max === 1 ? 5 : x.at === x.max && x.max > 3 ? 4 : Math.min(3, x.max === 2 ? x.at * 2 - 1 : x.at);
    const code = TL.planner.encode(team.map(c => c.id)).code;
    return `<div class="pl">
      <button type="button" class="pl-back" data-tp-list aria-label="내 팀"><i></i></button><h3>팀 구성 <i class="pl-help" title="챔피언을 눌러 팀에 넣고, 팀 카드를 눌러 빼. 특성 육각형을 누르면 그 특성의 챔피언만 보여.">?</i></h3><button type="button" class="win-x" data-close aria-label="닫기"></button>
      <div class="pl-list"><div class="pl-head"><label class="pl-filter"><i></i><span>${filter ? TL.esc(TL.data.tn(filter.name)) : '필터'}</span><em></em><select aria-label="필터"  data-tp-filter><option value="all">전체</option>${traits.map(t => `<option value="${TL.esc(t.id)}" ${filter === t ? 'selected' : ''}>${TL.esc(TL.data.tn(t.name))}</option>`).join('')}</select></label><button type="button" class="pl-only ${plannerOpen ? 'on' : ''}" role="switch" aria-checked="${plannerOpen}" data-tp-open title="해금한 챔피언만 보기"><i></i></button></div>
        ${costs.map(n => `<h4><i></i>${n}</h4><div class="pl-row">${roster.filter(c => c.cost === n).map(unit).join('')}</div>`).join('')}</div>
      <div class="pl-syn">${(plannerMore ? syn : syn.slice(0, 9)).map(x => `<button type="button" class="t${tone(x)} ${filter === x.t ? 'on' : ''}" data-tp-trait-use="${TL.esc(x.t.id)}" title="${TL.esc(TL.data.tn(x.t.name) + '\n' + TL.data.desc(x.t))}"><i>${traitIcon(x.t.name)}</i>${x.n}/${x.next}</button>`).join('')}${syn.length > 9 && !plannerMore ? `<button type="button" class="more" data-tp-more>${syn.length - 9}+</button>` : ''}</div>
      <div class="pl-team"><div class="pl-name"><label class="pl-pen" for="tpName"><i></i></label><input id="tpName" maxlength="24" value="${TL.esc(now.name)}" placeholder="새 팀" aria-label="팀 이름"/>${team.length ? `<button type="button" class="pl-code" data-tpcopy="${TL.esc(code)}" title="팀 코드 복사" aria-label="팀 코드 복사"></button>` : ''}<button type="button" class="pl-tog ${on ? 'on' : ''}" role="switch" aria-checked="${on}" data-tp-show title="상점에 목표 챔피언 표시"><i></i></button></div>
        <div class="pl-cards">${cards}</div>
        <div class="pl-foot"><button type="button" class="pl-btn" data-tp-clear><i class="bc"></i>지우기</button><button type="button" class="pl-btn" data-tp-snapshot title="현재 보드 저장"><i class="bs"></i>스냅샷</button><button type="button" class="pl-btn" data-tp-undo ${plannerUndo.length ? '' : 'disabled'}><i class="bu"></i>되돌리기</button></div></div></div>`;
  }
  // Windows are drawn at the client's size and scaled to the screen
  const scaleWindow = () => { const m = TL.$('#modal .modal'), w = m?.classList.contains('planner-modal') ? [1533, 753, 0.605, 0.53, 0.45] /* 774 × 381 of 1280 × 720 in the game */ : m?.classList.contains('settings-modal') ? [1120, 626, 0.72, 0.86] : null; if (w) m.style.setProperty('--win', Math.max(Math.min(innerWidth * (w[2] || 0.97) / w[0], innerHeight * (w[3] || 0.95) / w[1]), Math.min(w[4] || 0.6, innerWidth * 0.97 / w[0]))); };
  addEventListener('resize', scaleWindow);
  function openTargetPartyPlanner() {
    const top = TL.$('#modalBody .pl-list')?.scrollTop || 0, now = openTeam(); plannerView = 'edit';
    TL.modal('팀 구성', targetPartyPlannerHTML(), { className: 'planner-modal', onOpen: body => {
      scaleWindow(); body.querySelector('.pl-list').scrollTop = top;
      const on = (q, fn) => body.querySelectorAll(q).forEach(b => b.onclick = () => fn(b)), redo = () => { TL.save(); drawSim(); openTargetPartyPlanner(); };
      on('[data-close]', TL.closeModal); on('[data-tp-list]', openMyTeams); const set = ids => { keep(); now.champs = cleanTeam(ids); if (now.champs.length) saveTeam(now); redo(); }; TL.planner.bind(body);
      const keep = () => { plannerUndo.push(now.champs.slice()); if (plannerUndo.length > 30) plannerUndo.shift(); };
      on('[data-tp-open]', () => { plannerOpen = !plannerOpen; openTargetPartyPlanner(); }); on('[data-tp-more]', () => { plannerMore = true; openTargetPartyPlanner(); });
      on('[data-tp-undo]', () => { if (plannerUndo.length) { now.champs = plannerUndo.pop(); redo(); } });
      body.querySelector('[data-tp-filter]').onchange = e => { targetTraitFilter = e.target.value; openTargetPartyPlanner(); TL.$('#modalBody .pl-list').scrollTop = 0; };
      on('[data-tp-trait-use]', b => { targetTraitFilter = targetTraitFilter === b.dataset.tpTraitUse ? 'all' : b.dataset.tpTraitUse; openTargetPartyPlanner(); TL.$('#modalBody .pl-list').scrollTop = 0; });
      body.querySelector('#tpName').onchange = e => { now.name = e.target.value.trim(); if (now.champs.length || now.name) saveTeam(now); TL.save(); drawSim(); };
      on('[data-tp-show]', () => { if (now === draft) draftOn = !draftOn; else activate(teamOn(now) ? null : now); redo(); });
      on('[data-tp-pick]', b => {
        const id = b.dataset.tpPick, list = now.champs; if (list.includes(id)) return set(list.filter(x => x !== id));
        if (teamSlots([...list, id]) > 10) return TL.toast('팀이 가득 찼습니다! 챔피언을 눌러 팀에서 제외하세요.', 'err'); set([...list, id]);
      });
      on('[data-tp-remove]', b => set(now.champs.filter(x => x !== b.dataset.tpRemove)));
      on('[data-tp-snapshot]', () => { const ids = boardTeam(); if (!ids.length) return TL.toast('게임보드에서 챔피언을 찾지 못했습니다.', 'err'); set(ids); });
      on('[data-tp-clear]', () => set([]));
    } });
  }

  /* Settings window: only entries of the client's own (words from its Korean texts, layout from a recording of it), and of those the ones that do something here. What belongs to this app
     (tools, review, going back a round, 3D models from files …) is in the app settings, outside of the game */
  let settingsTab = 'general', binding = null; // binding: the hotkey waiting for a key
  const KEYS = [['roll', 'd', '상점 새로고침'], ['xp', 'f', '경험치 구매'], ['sell', 'e', '챔피언 판매'], ['field', 'w', '챔피언 배치 / 대기석으로 돌아가기'], ['prev', '1', '이전 전력 확인'], ['next', '3', '다음 전력 확인'], ['emote', 't', '감정표현 메뉴 열기']];
  const keyOf = id => TL.state.settings.keys?.[id] || KEYS.find(k => k[0] === id)[1];
  const playing = () => { const s = S(); return !!s && s.phase !== 'over' && s.hp > 0; };
  function settingsHTML() {
    const s = S(), set = TL.state.settings, o = TL.online?.state || {}, inGame = !!s && TL.current === 'sim';
    const btn = (id, t, cls = '') => `<button type="button" class="st-btn ${cls}" id="${id}">${t}</button>`;
    const sw = (id, on, t) => `<div class="st-sw"><button type="button" role="switch" aria-checked="${on}" class="${on ? 'on' : ''}" id="${id}" aria-label="${t}"><i></i></button><span>${t}</span></div>`;
    const radio = (name, t, list, cur) => `<div class="st-radio" role="radiogroup" aria-label="${t}"><b>${t}</b>${list.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${String(cur) === String(v) ? 'checked' : ''}/><i></i>${l}</label>`).join('')}</div>`;
    const page = {
      general: () => `${o.on ? `<p>다음으로 로그인: ${TL.esc(TL.myName())}${o.me?.tag ? '#' + TL.esc(o.me.tag) : ''}</p>` : '<p></p>'}<div class="st-col">${inGame && playing() ? btn('sSurrender', '항복') : ''}${inGame ? btn('sLeaveGame', '지금 게임 종료') : ''}${!inGame && o.on ? btn('sSignOut', '로그아웃') : ''}</div>`,
      graphics: () => radio('stMode', '설정 모드', [['auto', '자동'], ['custom', '사용자 설정']], ['high', 'low'].includes(set.gfx) ? 'custom' : 'auto') + (['high', 'low'].includes(set.gfx) ? radio('stGfx', '효과 품질', [['low', '낮음'], ['high', '높음']], set.gfx) : '') + radio('stImm', '디스플레이 모드', [['0', '창 모드'], ['1', '전체 화면']], simImm() ? '1' : '0'),
      play: () => sw('sRecapAfter', !!set.recapAfter, '전투 후 전투 정보 열기'),
      keys: () => `<div class="st-keys">${KEYS.map(([id, , t]) => `<div><span>${t}</span><button type="button" data-key="${id}" class="${binding === id ? 'on' : ''}">${binding === id ? '지정하려면 키를 누르세요' : TL.esc(keyOf(id).toUpperCase())}</button></div>`).join('')}</div>`,
    }[settingsTab]();
    const foot = settingsTab === 'keys' || settingsTab === 'graphics' ? '<button type="button" id="sDefaults">기본값 복원</button>' : settingsTab === 'general' && !inGame ? '<button type="button" id="sSetApp">앱 설정</button>' : '';
    return `<div class="stg"><header><h3>설정</h3><small>${TL.esc(TL.APP_VERSION)}</small><button type="button" class="win-x" data-close aria-label="닫기"></button></header>
      <nav>${[['general', '일반'], ['graphics', '그래픽'], ['play', '게임플레이'], ['keys', '단축키']].map(([k, t]) => `<button type="button" class="${settingsTab === k ? 'on' : ''}" data-st-tab="${k}">${t}</button>`).join('')}</nav>
      <div class="st-page">${page}</div>${foot ? `<footer>${foot}</footer>` : ''}</div>`;
  }
  function surrender() {
    const s = S(); if (!playing()) return; TL.confirm('게임 항복', '항복하시겠습니까? 항복하면 게임으로 돌아올 수 없으며 탈락 처리됩니다.', () => {
      if (S() === s && playing()) surrenderNow(); }, '항복', 'danger');
  }
  function surrenderNow() { // out with no Health at this moment, for the others too; the lobby goes on by its clock
    const s = S(); if (mpOn() && s.mp.lastRes) { later = s.mp.lastRes; s.mp.lastRes = null; clearTimeout(laterT); laterT = setTimeout(lateSeats, Math.max(0, (s.mp.clock?.at || 0) - Date.now() - 1200)); } // the fights of the others end when they end
    if (livePlayer) { livePlayer.stop(); livePlayer = null; } liveRes = null; bout = null; s.pendingBattle = null; s.timer = null; s.hp = 0; if (mpOn()) { s.mp.quit = true; if (s.mp.host) TL.mp.send('all', { k: 'fell', seat: s.mp.seat }); } gameOver();
  }
  function openSettings() {
    TL.modal('설정', settingsHTML(), { className: 'settings-modal', onOpen: body => {
      scaleWindow(); const s = S(), set = TL.state.settings, q = (id, fn) => { const e = body.querySelector(id); if (e) e.onclick = fn; }, redo = () => { TL.save(); if (TL.current === 'sim') drawSim(); openSettings(); }, gfx = v => { set.gfx = v; TL.graphics(); if (s?.phase !== 'combat') TL.ingame.closeHome(true); redo(); };
      const shut = () => { binding = null; TL.closeModal(); }; body.querySelectorAll('[data-close]').forEach(b => b.onclick = shut);
      body.querySelectorAll('[data-st-tab]').forEach(b => b.onclick = () => { settingsTab = b.dataset.stTab; binding = null; openSettings(); });
      q('#sSurrender', surrender); q('#sLeaveGame', () => { shut(); TL.go('home'); }); q('#sSignOut', async () => { shut(); await TL.online.out(); if (TL.current !== 'sim') TL.go(TL.current); }); q('#sSetApp', () => { shut(); TL.go('settings'); });
      body.querySelectorAll('[name=stMode]').forEach(r => r.onchange = () => gfx(r.value === 'auto' ? 'auto' : 'high')); body.querySelectorAll('[name=stGfx]').forEach(r => r.onchange = () => gfx(r.value));
      body.querySelectorAll('[name=stImm]').forEach(r => r.onchange = () => { set.simImm = r.value === '1'; redo(); });
      q('#sRecapAfter', () => { set.recapAfter = !set.recapAfter; redo(); });
      body.querySelectorAll('[data-key]').forEach(b => b.onclick = () => { binding = b.dataset.key; openSettings(); });
      q('#sDefaults', () => TL.confirm('기본값 복원', '이 페이지의 기본값을 복원하시겠습니까?', () => { if (settingsTab === 'keys') { delete set.keys; redo(); } else { set.simImm = true; gfx('auto'); } }, '기본값 복원'));
    } });
  }
  document.addEventListener('keydown', e => { // a key for the hotkey that was clicked; one that had it already takes the other's place
    if (!binding) return; if (!document.querySelector('.stg [data-key]')) { binding = null; return; } e.preventDefault(); e.stopImmediatePropagation(); const k = e.key.toLowerCase(); if (k === 'escape') { binding = null; return openSettings(); }
    if (!/^[a-z0-9]$/.test(k)) return; const set = TL.state.settings, now = Object.fromEntries(KEYS.map(([id]) => [id, keyOf(id)])), had = KEYS.find(([id]) => id !== binding && now[id] === k); if (had) { now[had[0]] = now[binding]; TL.toast(`${had[2]} 단축키가 변경됩니다.`); } now[binding] = k; set.keys = now; binding = null; TL.save(); openSettings();
  }, true);
  /* What the app has beyond the game, for its settings page */
  function rewind() {
    const s = S(); if (!s) return; if (mpOn()) return TL.toast('멀티플레이 중에는 되돌리기를 쓸 수 없어.'); if (!s.roundStart) return TL.toast('되돌릴 시작 상태가 없어.');
    TL.confirm('라운드 시작으로 되돌리기', `${s.roundStart.stage}-${s.roundStart.round} 계획 단계 시작 상태로 되돌릴까? (연습용 · 실제 게임엔 없는 기능)`, () => { const keepLog = s.log, keepHist = s.history, rs = s.roundStart; TL.state.sim = TL.clone(rs); TL.state.sim.log = keepLog; TL.state.sim.history = keepHist; TL.state.sim.roundStart = TL.clone(rs); log('라운드 시작 상태로 되돌림(연습)', 'sys'); TL.save(); TL.current === 'sim' ? render() : TL.go('sim'); });
  }
  const practice = {
    html() {
      const s = S(), set = TL.state.settings, chk = (id, on, t, off) => `<label class="row" style="margin-top:8px;color:var(--text)"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} ${off ? 'disabled' : ''}/> ${t}</label>`;
      return `<div class="panel" id="pracBox"><h3>연습 도구 <span class="tiny">실제 게임에는 없는 기능</span></h3>${s ? `<div class="tiny">현재 게임 ${rid()} · 봇 ${TL.esc(diffOf().ko)}</div><div class="row" style="margin-top:6px"><button class="sm" id="pTools">도구 · 기록 · 규칙</button><button class="sm" id="pReview">복기</button><button class="sm" id="pRestart">라운드 처음으로</button><button class="sm danger" id="pNew">새 게임</button></div>
        <div class="field" style="margin-top:8px"><label>전투 방식</label><select id="pMode" ${mpOn() ? 'disabled' : ''}>${[['battle', '실전 전투'], ['auto', '자동 추정'], ['manual', '수동 입력']].map(([v, l]) => `<option value="${v}" ${s.combatMode === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>` : '<div class="tiny">진행 중인 게임이 없어.</div>'}
        ${chk('pWatch', set.watchFights !== false, '상대끼리의 전투 보기 (끄면 배치만 보여서 가벼워)')}${chk('p3d', set.battle3d !== false, '3D 모델')}${TL.localModels.settingsHTML()}</div>`;
    },
    bind(redraw) {
      const s = S(), q = (id, f, ev = 'onclick') => { const e = TL.$(id); if (e) e[ev] = f; }, st = TL.state.settings;
      q('#pTools', () => { toolsOpen = true; TL.go('sim'); }); q('#pReview', review); q('#pRestart', rewind); q('#sGlb', () => TL.localModels.openAdd());
      q('#pNew', () => TL.confirm('새 게임', '진행 중인 게임을 버리고 새로 시작할까?' + (mpOn() ? ' (멀티플레이 방에서도 나가)' : ''), () => { if (mpOn() && TL.mp) TL.mp.disconnect(true); TL.state.sim = null; TL.save(); TL.go('sim'); }, '새 게임', 'danger'));
      q('#pMode', e => { if (s.phase === 'combat') TL.toast('전투가 끝난 뒤에 바꿀 수 있어.'); else s.combatMode = e.target.value; TL.save(); redraw(); }, 'onchange');
      q('#pWatch', () => { st.watchFights = st.watchFights === false; TL.save(); }, 'onchange'); q('#p3d', () => { st.battle3d = st.battle3d === false; TL.ingame.closeHome(true); TL.save(); }, 'onchange');
    },
  };

  // TFT-style center-screen unlock card. Queue simultaneous unlocks so notices never overlap.
  const showChampionUnlock = c => TL.unlockCard.show(c);

  /* "전투에 배치:" — conditions on the team count when a fight with that team is over; the others (casts, kills, rerolls, interest …) at once */
  const FIELD = new Set(['kobuko', 'ashe', 'samira', 'evelynn', 'tibbers', 'alistar', 'alune', 'jinx', 'kayle', 'vayne', 'yasuo', 'zac', 'akali-k-da', 'mordekaiser', 'vladimir', 'smeech']);
  function checkUnlocks(fought) {
    const s = S(); if (!s || s.phase === 'over') return; const B = s.board;
    plannerData().unlockableChampions.forEach(c => { if (s.unlocked[c.id] || FIELD.has(c.id) && !fought) return; const f = UNLOCK[c.id]; if (!f) return; let ok = false; try { ok = f(B); } catch (e) { ok = false; }
      if (ok) { s.unlocked[c.id] = true; s.guaranteed.push(c.id); log(`🔓 해금: ${TL.data.name(c)} — ${c.unlockCondition} (다음 상점 1장 보장)`, 'star'); showChampionUnlock(c); } });
  }
  /* The little window over the shop when the team comes closer to a champion: portrait with its progress, condition, level. Four seconds, one at a time */
  const AFTER = new Set(['pyke', 'rakan']); // looked at when a fight ends ("전투 종료:")
  let hints = { id: null }, hint = null; const HINT = 4000;
  function unlockHint() {
    const s = S(); if (s.phase !== 'planning' || scoutTarget != null) return; const first = hints.id !== s.id, was = first ? {} : hints.pct, now = {}; let best = null;
    plannerData().unlockableChampions.forEach(c => { if (s.unlocked[c.id] || !FIELD.has(c.id) && !AFTER.has(c.id)) return; const g = targetUnlockProgress(c), p = c.id === 'rakan' ? Math.max(...g.steps.map(([v, max]) => v < max ? Math.round(v / max * 100) : 0)) : g.pct || 0; now[c.id] = p; if (!first && p > (was[c.id] ?? 0) && p >= 50 && (!best || p > best.p)) best = { c, p, i: Math.max(0, g.steps.findIndex(([v, max]) => Math.round(v / max * 100) === p)) }; });
    hints = { id: s.id, pct: now }; if (best) hint = { c: best.c, p: best.p, i: best.i, at: performance.now() };
  }
  function hintHTML() {
    if (!hint || performance.now() - hint.at > HINT || S().unlocked[hint.c.id] || S().phase !== 'planning') return ''; const c = hint.c, lv = +((c.unlockCondition || '').match(/^Req\. Lvl (\d+)/) || [])[1];
    return `<div class="uh cost-${c.cost}" style="--at:${Math.round(hint.at - performance.now())}ms"><span class="uh-p">${TL.ui.champ(c)}<i style="--p:${hint.p}%"></i><u></u></span><small>${TL.esc(TL.data.name(c))}</small><p><b>${AFTER.has(c.id) ? '전투 종료:' : '전투에 배치:'}</b>${unlockLines(c).filter((l, i, a) => a.length < 2 || i === hint.i).map(l => `<span>${TL.esc(l.text)} ${l.count}</span>`).join('')}${lv ? `<b>${Math.min(S().level, lv)}/${lv}레벨</b>` : ''}</p></div>`;
  }
  // Running totals, shown in the trait panel (TL.traitTip)
  function traitNote(name) {
    const T = trk(), L = TL.data.rules().hyperpop?.levels || [], nx = L.find(x => x > T.hype);
    return { Hyperpop: `열광 ${T.hype}${nx ? ' / ' + nx : ''} · 레벨 ${T.hypeLv}`, 'True Damage': `블링 ${T.bling}`, Classical: `누적 매혹 ${T.captSec}초`, 'Ionic Spark': `응원 ${T.cheers}회` }[name] || '';
  }
  function unlockInfo(c) {
    if (!c.unlock) return null; const p = targetUnlockProgress(c);
    return { done: !!S().unlocked[c.id], pct: p.pct, level: S().level, lines: unlockLines(c, p) };
  }
  TL.traitTip.game = {
    side: () => S() ? S().tdSide || 'A' : null, note: n => S() && scoutTarget == null ? traitNote(n) : '', unlock: c => S() && unlockInfo(c),
    owns: id => S() && (S().items.includes(id) || units().some(u => (u.items || []).includes(id))),
    flip() { const s = S(); if (scoutTarget != null) return; s.tdSide = (s.tdSide || 'A') === 'A' ? 'B' : 'A'; trk().bLoss = 0; log(`True Damage 레코드 ${s.tdSide}면으로 전환`, 'sys'); TL.save(); render(); },
  };
  function unlockHTML() {
    const s = S(); const list = plannerData().unlockableChampions;
    return `<div class="unl-list">${list.map(c => { const done = s.unlocked[c.id]; const auto = !!UNLOCK[c.id]; const pr = done ? '' : targetUnlockProgress(c).text;
      return `<div class="unl ${done ? 'done' : ''}" title="${TL.esc(c.unlockCondition || '')}">${TL.ui.champ(c, 'xs')}<span class="unl-n">${TL.esc(TL.data.name(c))}</span><span class="tiny">${done ? '<b class="green-t">해금됨</b>' : auto ? (pr ? `<b>${pr}</b>` : '자동') : '<span class="dim">수동 (조건 수치 미공개)</span>'}</span></div>`; }).join('')}</div>`;
  }


  /* ---------- Set 19 unique-trait progression (v2.12) ----------
     Numbers: trait / item text (Blitz live feed) and LoL Wiki pages. Unpublished values come from data/game-rules.json set19Model
     (status 'training-model') and are labelled in the UI. */
  const M19 = () => TL.data.rules().set19Model || {};
  function pickCollab() { // "Each game a different set of champions gain the Collab trait" — how many is unpublished (model)
    const n = (M19().collab || {}).countPerGame || 6;
    return TL.shuffle(TL.data.champs().filter(c => c.cost <= 5 && !c.formOf && !c.unlock && !c.traits.includes('Collab') && !TL.data.champs().some(x => x.traits.includes('Collab') && x.id === c.id))).slice(0, n).map(c => c.id);
  }
  const actT = (name, B) => TRS(B || S().board).find(x => x.name === name && x.active >= 0);
  const onBoard = re => S().board.filter(u => re.test(u.champ));
  function recommendedItem(cid) { // Heavenly Prayer: meta recommendation first, then any completed item.
    const M = TL.data.meta(); const its = [];
    (M?.comps || []).forEach(c => {
      if (!Array.isArray(c?.units)) return;
      c.units.forEach(u => {
        if (u?.champ === cid) (Array.isArray(u.items) ? u.items : []).forEach(i => {
          if (TL.data.item(i)?.type === 'completed') its.push(i);
        });
      });
    });
    const fallback = TL.data.items().filter(i => i && i.type === 'completed' && i.id !== TL.THIEF).map(i => i.id);
    const pool = its.length ? its : fallback;
    return pool.length ? TL.pick(pool) : null;
  }
  function prayed(u) { const s = S(), key = rid(); if (u.prayer?.at !== key) { const l = suited(u.champ).filter(i => !(u.items || []).includes(i)); u.prayer = { at: key, id: TL.pick(l.length ? l : suited(u.champ)) }; } return u.prayer.id; } // the same one all round long
  function battleBoard(B) { // board copy with the per-unit extras the battle engine reads (u.fx)
    syncHeartsteelBias(); const T = trk(); const mundo = (B || []).filter(u => u.champ === 'dr-mundo').sort((a, b) => b.star - a.star)[0];
    const L = (B || []).map(u => { const fx = {};
      if (u.champ === 'twisted-fate' && B === S().board) fx.hand = (S().shop || []).map(id => typeof id === 'string' && TL.data.champ(id)?.cost).filter(Boolean); // the cards over his head: one for each champion in the shop as the fight starts
      if (u.contract) fx.contract = true; if (u.bias) fx.bias = true; if (u.gifts) fx.gifts = { ...u.gifts }; if (u.scroll) fx.scroll = u.scroll; /* saved games */ if (u.noScoutStacks) fx.noScoutStacks = u.noScoutStacks;
      if (S().augFlags?.itsMeBaby && u.pos === 27) { fx.itsMeBaby = true; fx.itsMeKills = T.itsMeKills || 0; }
      if (u === mundo && T.mundoHp) fx.permHp = T.mundoHp; if (u.takedowns) fx.viego = u.takedowns; if (u.permAp) fx.permAp = u.permAp; if (u.perm) fx.perm = { ...u.perm }; if (u.hats) fx.hats = u.hats; if (u.champ === 'illaoi') { fx.fame = u.fame || 0; fx.fameGain = E.roundType(S().stage, S().round) === 'pvp' ? 3 + Math.min(7, Math.floor(S().gold / 10)) : 0; } if (u.got) fx.got = u.got; if (u.beatsOut) fx.beats = u.beatsOut;
      let items = (u.items || []).slice();
      if (u.scroll === 'prayer') items.push(TL.SCROLL.prayer); items = items.map(id => id === TL.SCROLL.prayer ? prayed(u) : id).filter(Boolean); // "Becomes a random recommended item each combat"
      return { ...u, items, fx }; }); return augBoard('me', S().augments, L);
  }
  /* Composer: Mystical Instruments in the shop (one of each rarity) */
  function buildInstrumentShop(shop, owned, chance, random = Math.random) {
    // Preserve existing shop instruments first. The first copy of each rarity
    // occupies its original slot; duplicate and already-owned rarities disappear.
    const seen = new Set((owned || []).map(Number).filter(k => Number.isInteger(k) && k >= 1 && k <= 5));
    const existing = new Map();
    (shop || []).forEach((id, i) => {
      if (typeof id !== 'string' || !id.startsWith('inst:')) return;
      const k = Number(id.slice(5));
      if (Number.isInteger(k) && k >= 1 && k <= 5 && !seen.has(k) && !existing.has(k)) existing.set(k, i);
    });
    return (shop || []).map((id, i) => {
      if (!id) return id;
      if (typeof id === 'string' && id.startsWith('inst:')) {
        const k = Number(id.slice(5));
        return Number.isInteger(k) && k >= 1 && k <= 5 && existing.get(k) === i ? id : null;
      }
      const c = TL.data.champ(id);
      const k = c ? Math.min(5, c.cost) : 0;
      if (k >= 1 && k <= 5 && !seen.has(k) && !existing.has(k) && random() < chance) {
        seen.add(k);
        return 'inst:' + k;
      }
      return id;
    });
  }
  function sanitizeInstrumentShop() {
    const s = S(); if (!s || !Array.isArray(s.shop)) return;
    const clean = buildInstrumentShop(s.shop, trk().instruments, 0, () => 1);
    if (clean.some((id, i) => id !== s.shop[i])) { s.shop = clean; TL.save(); }
  }
  function instrumentShop() {
    const s = S(); const T = trk(); if (!actT('Composer')) return; const p = (M19().composer || {}).shopChance ?? 0.1;
    s.shop = buildInstrumentShop(s.shop, T.instruments, p);
  }
  function buyInstrument(slot) {
    const s = S(); const raw = s.shop?.[slot]; const k = typeof raw === 'string' ? Number(raw.split(':')[1]) : NaN;
    if (!Number.isInteger(k) || k < 1 || k > 5) {
      if (Array.isArray(s.shop)) s.shop[slot] = null;
      TL.save(); render();
      return TL.toast('유효하지 않은 악기 상점 카드라 제거했어.', 'err');
    }
    if (trk().instruments.includes(k)) { s.shop[slot] = null; TL.toast('이미 보유한 등급의 악기야.', 'err'); TL.save(); return render(); }
    // All five Mystical Instrument rarities are free in the source game.
    s.shop[slot] = null; trk().instruments.push(k); log(`신비로운 악기 (${k}등급) 무료 획득 · 보유 ${trk().instruments.length}/5 (아군 주문력 +${3 * trk().instruments.length}% · 말자하 2배)`, 'buy'); TL.save(); render();
  }
  /* Indie: the first 3-star turns Seraphine into a Rising Star, the 4th into a Superstar. Rewards per stage: tftraits.com and tftflow.com, Set 19 tables */
  /* Bundle o' Shrooms, the client's values: at least 2 of them are not Health, each is HUGE (double) with 5%, at most 2 are */
  const mushrooms = n => { let huge = 0; return Array.from({ length: n }, (_, i) => [TL.rand(i < 2 ? 2 : 3), huge < 2 && Math.random() < 0.05 ? (huge++, 2) : 1]); };
  const seraphineForm = n => n >= 4 ? 'seraphine-superstar' : n >= 1 ? 'seraphine-rising-star' : 'seraphine';
  function syncSeraphine() { const id = seraphineForm(trk().threeStars); units().forEach(u => { if (baseId(u.champ) === 'seraphine') u.champ = id; }); } // copies bought later join in the same stage
  function onThreeStar(cid) {
    fireAug('threeStar', { champ: cid });
    const s = S(), T = trk(); if (!s.board.some(u => baseId(u.champ) === 'seraphine')) return; T.threeStars++;
    if (T.threeStars !== 1 && T.threeStars !== 4) return;
    syncSeraphine(); const got = [];
    if (T.threeStars === 1) got.push(addCons('lesser', 1));
    else { s.gold += 5; got.push('5G', addAnvil('component')); }
    const c = TL.data.champ(seraphineForm(T.threeStars)); // no card in the game: only her model, portrait and ability change
    log(`인디: 3성 ${T.threeStars}회 → ${TL.data.name(c)}! 구독자 보상: ${got.join(', ')}`, 'star');
  }
  /* Producer: Sona's band decides her trait, portrait and model */
  const BANDS = [['sona-heartsteel', 'Heartsteel'], ['sona-ionic-spark', 'Ionic Spark'], ['sona-k-da', 'K/DA'], ['sona-pentakill', 'Pentakill'], ['sona-true-damage', 'True Damage']];
  function bandHTML() {
    const s = S(), u = s.phase === 'planning' && s.bandPick && s.board.find(x => x.id === s.bandPick && baseId(x.champ) === 'sona'); if (!u) return '';
    const now = Object.fromEntries(TRS(s.board.filter(x => x !== u)).map(t => [t.name, t.count]));
    const order = ['sona-k-da', 'sona-pentakill', 'sona-true-damage', 'sona-ionic-spark', 'sona-heartsteel']; // left to right in the client
    return `<div class="hud-arm band" id="sBandPick" role="dialog" aria-label="특성 선택"><h3>특성 선택</h3>${timerOn() ? '<i class="t-bar"></i><b class="t-sec"></b>' : ''}<div class="arm-row">${order.map(id => { const tr = BANDS.find(b => b[0] === id)[1], n = (now[tr] || 0) + (TL.data.trait(tr)?.countMode === 'stars' ? u.star : 1), hit = (TL.data.trait(tr)?.tiers || []).some(t => t.min === n);
      return `<button class="hb band-card ${u.champ === id ? 'on' : ''}" data-band="${id}" aria-pressed="${u.champ === id}" title="배치 시 ${n}${hit ? ' · 단계 달성' : ''}"><img src="${TL.img.traitByName(tr)}" alt="" draggable="false"><b>${TL.esc(TL.data.tn(tr))}</b></button>`; }).join('')}</div></div>`;
  }
  function grant8(list) { // 8-Bit prize table (LoL Wiki)
    const s = S(); const got = [];
    list.forEach(([k, n]) => {
      if (k === 'gold') { s.gold += n; got.push(n + 'G'); }
      else if (['lesser', 'dup', 'golden', 'reforger'].includes(k)) got.push(addCons(k, n));
      else if (/^random-(\d)cost$/.test(k)) got.push(...grantItems([[k, n]], '8비트'));
      else if (k === 'completed' || k === 'artifact') { for (let i = 0; i < n; i++) { const l = itemPool(k); if (l.length) { const id = TL.pick(l).id; s.items.push(id); got.push(TL.data.itn(id)); } } }
      else if (k.startsWith('radiant:')) { const id = 'radiant-' + k.slice(8); if (TL.data.item(id)) { s.items.push(id); got.push(TL.data.itn(id)); } }
      else if (TL.data.item(k)) { s.items.push(k); got.push(TL.data.itn(k)); }
    }); return got;
  }
  const IS_CONS = { is_ad: ['Fearless Charm', { ad: 15 }], is_ap: ['Passion Charm', { ap: 15 }], is_as: ['Energetic Charm', { as: 12 }], is_crit: ['Lucky Charm', { crit: 10 }], is_hp: ['Joyous Charm', { hp: 15 }],
    isL_ap: ['Large Hex Mix', { ap: 50 }], isL_as: ['Large Shark Chips', { as: 50 }], isL_crit: ['Large Purritos Bag', { crit: 50 }], isL_hp: ['Large SHREDDED Celery', { hp: 50 }], is_cookie: ["Sona's Homemade Cookies", { ad: 15, ap: 15, hp: 100 }] };
  function set19AfterCombat(b, win, playerCombat) {
    const s = S(); const T = trk(); const R = M19();
    const mf = b.units.find(u => u.champ === 'miss-fortune'); // 8-Bit: team damage, Miss Fortune ×3
    if (mf && actT('8-Bit')) { const add = Math.round(b.dmg + 2 * mf.dealt); T.score8 += add; const P = (R.eightBit || {}).prizes || [];
      while (T.prizes8 < P.length && T.score8 >= P[T.prizes8][0]) { const got = grant8(P[T.prizes8][1]); log(`8비트 최고 점수 ${P[T.prizes8][0].toLocaleString()} 돌파! 상품: ${got.join(', ')}`, 'star'); T.prizes8++; } }
    if (b.mogulHp) { T.mundoHp += b.mogulHp; log(`음반계 거물: 계약 챔피언 처치 → 문도 영구 체력 +${b.mogulHp} (총 ${T.mundoHp})`, 'sys'); }
    const malz = b.units.filter(u => u.champ === 'malzahar').sort((a, x) => x.dealt - a.dealt)[0]; if (malz && actT('Composer')) T.malzDmg += malz.dealt;
    if (playerCombat && b.inspire) { T.collabInsp += b.inspire; if (s.level >= 10) T.sonaInsp += b.inspire;
      while (T.collabInsp >= 7) { T.collabInsp -= 7; const cl = TRS(s.board).find(x => x.name === 'Collab'); const mem = s.board.filter(u => { const c = TL.data.champ(u.champ); return c && c.cost <= 5 && (c.traits.includes('Collab') || (s.collab || []).includes(c.id)); });
        const c = mem.length && TL.pick(mem); if (cl && c && grantChamp(c.champ)) { log(`콜라보: 영감 7회 → ${TL.data.name(TL.data.champ(c.champ))} 복사본 (모델: 1명)`, 'item'); merge(); } } }
    if (s.board.some(u => /^seraphine/.test(u.champ))) { const id = drawChamp(s.level); if (id && grantChamp(id)) { log(`인디: 새 추종자 → ${TL.data.name(TL.data.champ(id))} (코스트 = 현재 레벨 상점 확률 · 모델)`, 'item'); merge(); } }
    const io = actT('Ionic Spark'); if (playerCombat && io && io.active >= 2) { T.ionicPc++; const every = io.active >= 3 ? 1 : 2; // 7: every 2 player combats gold + consumable / 10: model
      if (T.ionicPc % every === 0) { const g = (R.ionicSpark || {}).gold ?? 3; s.gold += g; const pool = Object.keys(IS_CONS).filter(k => io.active >= 3 ? k.startsWith('isL') : !k.startsWith('isL')); const k = TL.pick(pool); addCons(k, 1); log(`Ionic Spark 팬 선물: +${g}G · ${IS_CONS[k][0]} (골드 양·10단계 효과는 모델)`, 'item'); } }
    if (playerCombat && T.beast) { const G = (R.guFeng || {}).beast || {}; // Scroll of The Beast
      if (win) { if (T.beast.lossRow && s.level < 11) beastSays('야수가 물러납니다. 당장은 말이죠...', 0); T.beast.lossRow = 0; const x = s.level >= 10 ? (G.winXpLv10 ?? 200) : (G.winXp ?? 4); addXp(x); log(`야수의 두루마리: 승리 → XP +${x}`, 'xp'); }
      else if (++T.beast.lossRow >= (G.loseRowDeath ?? 2)) { s.hp = 0; T.beast.ate = true; log('야수의 두루마리: 플레이어 전투 2연패 — 야수가 당신을 집어삼켰다!', 'loss'); }
      else if (s.level < 11) beastSays('야수가 당신의 약점을 감지했습니다! 다음 전투에서 패배하면 잡아먹히고 맙니다!', 1300); }
    if (playerCombat && s.level >= 8) { if (win) { T.l8l = 0; if (++T.l8w >= 4) T.l8wDone = true; } else { T.l8w = 0; if (++T.l8l >= 3) T.l8lDone = true; } } else if (playerCombat) { T.l8w = 0; T.l8l = 0; }
  }
  function hypeRewards(from, to) { // Hype level rewards: unpublished → labelled model (game-rules hyperpop.levelRewardsModel)
    const L = (TL.data.rules().hyperpop || {}).levelRewardsModel || []; for (let lv = from + 1; lv <= to; lv++) { const g = L[lv - 1]; if (g) log(`열광 레벨 ${lv} 보상(모델): ${grantItems(g, '열광 보상').join(', ') || '-'}`, 'item'); }
  }
  function set19Round() { // every planning phase
    const s = S(); const T = trk();
    if (actT('Record Mogul')) { if (T.mogulOn % 4 === 0) { addCons('contract', 1); log(`음반계 거물: 음반 계약서 획득 (다음 ${4}라운드 후)`, 'item'); } T.mogulOn++; }
    const previousBiasSlots = T.biasGiven; const biasState = syncHeartsteelBias();
    if (biasState.available !== previousBiasSlots) log(biasState.available ? `하트스틸: 최애 선택기 ${biasState.available}개 사용 가능` : '하트스틸 비활성화: 최애 지정과 선택기가 초기화됨', 'item');
syncScroll();
    benchReturns();
  }
  /* The Beast itself (the owner's video, 7:00–13:50 of it): it lands by its player's tactician a second after the scroll is put on, stands calm, rears up over them after a lost fight, backs off after the next win and
     dances in a golden outline once enlightened at level 11. Place: BeastGridOffset of the client, 600 to the left and 950 below the middle of the grid */
  let beastUntil = 0, beastIn = 0, beastHeld = null, eating = null;
  const beastSays = (text, late) => { if (late) { beastHeld = 'calm'; setTimeout(() => { beastHeld = null; if (S()?.trk?.beast) render(); }, late); } setTimeout(() => TL.toast(text, 'beast'), 60); };
  const beastPose = (b, level) => !b || b.ate ? null : level >= 11 ? 'high' : b.lossRow > 0 ? 'near' : 'calm';
  const beast3d = (pose, side) => ({ id: 'beast:' + side, monster: true, beast: true, name: '야수', star: 1, side, face: side === 'P' ? Math.PI / 2 - .12 : -Math.PI / 2 - .12, at: side === 'P' ? [1050, 1400] : [2950, 2600], pose, enter: side === 'P' && performance.now() < beastIn ? 'AS_ChogathSummonSpawn' : null, line: pose === 'high' ? 0xf8e31a : null });
  const FIRE = 'https://explore.communitydragon.org/tft/19.1.0/tft/plugins/gamefeatures/set_19/content/champions/chogath/vfx/textures/', fireHTML = '<i class="beast-fire" aria-hidden="true">' + ['l', 'r'].map(k => `<b class="${k}"><img src="${FIRE}t_fire_chogath.png" alt=""><img src="${FIRE}t_fire_chogath.png" alt=""><img src="${FIRE}t_chogath_firebacker.png" alt=""></b>`).join('') + '</i>';
  /* Two losses in a row: seven seconds in which the Beast eats the tactician, then the usual end */
  function devour(then) {
    const root = TL.$('.ig'); if (!root || eating || TL.state.settings.battle3d === false || document.hidden) return then();
    const el = document.createElement('div'); el.className = 'beast-eat'; el.innerHTML = `<div class="ar-field"></div><i class="be-wipe"><img src="${FIRE}t_fire_chogath.png" alt=""><img src="${FIRE}t_chogath_firebacker.png" alt=""></i>`; document.body.append(el); // not in the view: that is drawn anew meanwhile
    const view = TL.arena.view(), d3 = TL.battle3d.attach(el.firstChild, view, null, {}); eating = { el, d3 }; let began = 0; const done = () => { if (!eating) return; eating = null; clearInterval(iv); d3.stop(); el.remove(); then(); };
    d3.statics([{ ...beast3d('near', 'P'), enter: null }, { id: 'tac:me', tactician: true, tac: TL.tactician.mine(), star: 1, side: 'P', at: [1165, 1600] }]);
    const t0 = performance.now(), iv = setInterval(() => { const now = performance.now(); if (!began && d3.devour()) { began = now; el.classList.add('on'); } if (began ? d3.eaten() || now - began > 14000 : now - t0 > 4000) done(); }, 60);
  }
  function syncScroll() { // Gu Feng (4): the choice of scrolls opens as soon as four are on the field, once a game. The scroll of the Beast starts to count when it is put on
    const s = S(), T = trk(); if (!s?.board) return; const gf = !T.scrollOffered && actT('Gu Feng');
    if (gf && gf.active >= 2) { T.scrollOffered = true; s.scrollOffer = true; log('고풍 4: 두루마리 2개 중 하나를 선택해', 'sys'); }
    ['scrollBeast', 'scrollPrayer'].forEach(k => { while (s.cons?.[k] > 0) { s.cons[k]--; s.items.push(TL.SCROLL[k === 'scrollBeast' ? 'beast' : 'prayer']); } }); // saved games: they were consumables
    if (!T.beast && units().some(u => (u.items || []).includes(TL.SCROLL.beast))) { const G = (M19().guFeng || {}).beast || {}, x = Math.floor(s.hp * (G.xpPctOfHp ?? 20) / 100); T.beast = { lossRow: 0 }; beastUntil = performance.now() + 800; setTimeout(() => { if (S() === s) { beastIn = performance.now() + 2500; render(); } }, 820); addXp(x); log(`야수의 두루마리: XP +${x} · 이제 플레이어 전투 2연패 시 패배, 승리마다 XP · 11레벨까지`, 'item'); }
  }
  function benchReturns() { // Record Contract: "returned when the Recording Artist is sold or benched"
    const s = S(); benched().forEach(u => { if (u && u.contract) { u.contract = false; s.cons.contract = (s.cons.contract || 0) + 1; log(`${TL.data.name(TL.data.champ(u.champ))} 대기석 이동 → 음반 계약서 반환`, 'item'); } });
  }
  function useSet19Cons(type, u) { // returns true when handled
    const s = S(); const c = TL.data.champ(u.champ); const nm = TL.data.name(c);
    const memb = n => c.traits.includes(n) || (u.items || []).some(i => TL.data.item(i)?.grantsTrait === n);
    if (type === 'contract') { if (!s.board.includes(u)) return TL.toast('보드의 챔피언에게만 계약할 수 있어 (대기석으로 가면 반환).', 'err'), true; if (u.contract) return TL.toast('이미 계약된 챔피언이야.', 'err'), true; u.contract = true; s.cons.contract--; if (boardLocked()) wearNow(u, u.items || [], { contract: true }); log(`음반 계약: ${nm} → 피해 증폭 5% · 처치 시 문도 영구 체력 25`, 'item'); return true; }
    if (type === 'bias') { if (!s.board.includes(u)) return TL.toast('보드에 배치한 하트스틸 챔피언만 최애로 지정할 수 있어.', 'err'), true; if (!memb('Heartsteel') && !memb('HEARTSTEEL')) return TL.toast('하트스틸 챔피언에게만 쓸 수 있어.', 'err'), true; if (!(s.cons.bias > 0)) return TL.toast('하트스틸 3명 이상을 배치해야 최애를 지정할 수 있어.', 'err'), true;
      if (u.bias) { u.bias = false; log(`최애 해제: ${nm}`, 'item'); syncHeartsteelBias(); return true; } const cur = s.board.filter(x => x.bias && heartsteelMember(x)).length; if (cur >= (s.cons.bias || 0)) return TL.toast(`최애는 ${s.cons.bias}명까지 지정할 수 있어. 기존 최애를 먼저 해제해.`, 'err'), true; u.bias = true; log(`최애 지정: ${nm} (스킬 강화)`, 'item'); return true; }
    if (IS_CONS[type]) { if (!memb('Ionic Spark')) return TL.toast('Ionic Spark 챔피언에게만 쓸 수 있어.', 'err'), true; const g = u.gifts = u.gifts || {}; Object.entries(IS_CONS[type][1]).forEach(([k, v]) => { g[k] = (g[k] || 0) + v; }); s.cons[type]--; log(`${IS_CONS[type][0]} → ${nm}`, 'item'); return true; }
    return false;
  }
  // The Illbeats Mixer (js/mixer.js): its button sits in the trait's own row while the trait is active
  function mixState(tr) {
    const s = S(); if (!s) return null; const t = (tr || TRS(s.board)).find(x => /^illbeats$/i.test(x.name)); if (!t || !t.count) return null;
    const eff = t.active >= 0 ? t.trait.tiers[t.active].effect : '', dec = TL.mixer.cap(eff);
    return { dec, mult: /50% stronger/.test(eff) ? 1.5 : 1, mix: TL.mixer.fit(s.mix, dec), applied: s.mixUsed };
  }
  TL.mixer.use({ get: () => !S() || scoutTarget != null ? null : mixState(), set: m => { S().mix = m; TL.save(); } });
  function set19HTML(tr, act) { // act: only the lines with something to press (they stay under the trait list); without it: every counter, for the tools panel
    const s = S(); const T = trk(); const R = M19(); const on = n => tr.some(x => x.name === n && x.active >= 0); const out = []; const mdl = t => `<span class="pill st st-training-model" title="${TL.esc(t || '')}">모델</span>`;
    if (on('8-Bit') || T.score8) { const P = (R.eightBit || {}).prizes || []; const nx = P[T.prizes8]; out.push(`<div class="tiny">8비트 점수 <b class="gold-t">${T.score8.toLocaleString()}</b>${nx ? ` · 다음 상품 ${nx[0].toLocaleString()}` : ' · 모든 상품 획득'}</div>`); }
    if (on('Record Mogul') || T.mundoHp) out.push(`<div class="tiny">음반계 거물: 문도 영구 체력 <b>${T.mundoHp}</b> · 다음 계약서 ${4 - (T.mogulOn % 4 || 4) + 0 || 4}라운드 후 · 계약 ${units().filter(u => u.contract).map(u => TL.esc(TL.data.name(TL.data.champ(u.champ)))).join(', ') || '없음'}</div>`);
    if (on('Composer') || T.instruments.length) out.push(`<div class="tiny">작곡가: 신비로운 악기 ${[1, 2, 3, 4, 5].map(k => `<b class="${T.instruments.includes(k) ? 'gold-t' : 'dim'}">${k}</b>`).join(' ')} · 말자하 누적 피해 ${Math.round(T.malzDmg).toLocaleString()}/60,000 ${mdl(R.composer?.note)}</div>`);
    if (on('Collab') || T.collabInsp) out.push(`<div class="tiny">콜라보 영감 ${T.collabInsp}/7 · 이번 게임 콜라보: ${(s.collab || []).map(id => TL.esc(TL.data.name(TL.data.champ(id)))).join(', ')} ${mdl(R.collab?.note)}</div>`);
    if (units().some(u => /^seraphine/.test(u.champ))) out.push(`<div class="tiny">인디: 3성 ${T.threeStars}/4 ${T.threeStars >= 4 ? '· 슈퍼스타' : T.threeStars ? '· 떠오르는 별' : ''} ${mdl(R.indie?.note)}</div>`);
    if (on('Ionic Spark')) out.push(`<div class="tiny">Ionic Spark 플레이어 전투 ${T.ionicPc}회 (7: 2회마다 골드+소모품) ${mdl(R.ionicSpark?.note)}</div>`);
    const ib = mixState(tr); if (ib?.dec) out.push(`<div class="tiny">일류 비트 믹서: ${ib.dec} 데시벨 · 체력 ${ib.mix.hp} · 공격력 ${ib.mix.ad} · 주문력 ${ib.mix.ap} · 골드 ${ib.mix.gold} ${mdl(R.illbeats?.note)}</div>`);
    if (T.beast) out.push(`<div class="tiny red-t">야수의 두루마리: 플레이어 전투 연패 ${T.beast.lossRow}/2 · 11레벨 경로 ${s.level === 10 ? `(XP ${s.xp}/${xpNeed(10)})` : ''}</div>`);
    const show = act ? out.filter(x => x.includes('<button')).map(x => x.replace(/<span class="pill[^>]*>.*?<\/span>/g, '')) : out;
    return show.length ? `<div class="divider"></div>${show.join('')}` : '';
  }
  function bind19() {
    const s = S(); const T = trk();
    TL.$$('[data-scroll]').forEach(b => b.onclick = () => { s.scrollOffer = false; s.items.push(TL.SCROLL[b.dataset.scroll === 'scrollBeast' ? 'beast' : 'prayer']); log(`고풍: ${b.dataset.scroll === 'scrollBeast' ? '야수의 두루마리' : '천상의 기도 두루마리'} 선택 → 고풍 챔피언에게 장착`, 'item'); TL.save(); render(); });
    TL.$$('[data-band]').forEach(b => b.onclick = () => { const u = s.board.find(x => x.id === s.bandPick); s.bandPick = null; if (u && s.phase === 'planning' && u.champ !== b.dataset.band) { u.champ = b.dataset.band; log(`프로듀서: 소나 → ${TL.data.name(TL.data.champ(u.champ))}`, 'sys'); } TL.save(); b.classList.add('taken'); setTimeout(render, 260); });
    const again = TL.$('#sBand'); if (again) again.onclick = () => { s.bandPick = sel; TL.save(); render(); };
  }

  /* ---------- round flow ---------- */
  function income() {
    const s = S(); const R = TL.data.rules();
    const interest = (s.augFlags || {}).noInterest ? 0 : interestOf(s.gold, s.augFlags), passive = E.passiveIncome(s.stage, s.round), streakG = E.streakGold(s.streak);
    const total = interest + passive + streakG; s.gold += total;
    s.stats.interest += interest; s.stats.passive += passive;
    if (interest && fielding('xayah')) trk().xayahInterest += interest;
    if (interest && (s.augments || []).some(a => a.id === 'capital-gains' || a.id === 'capital-gains-ii')) {
      s.augFlags = s.augFlags || {}; s.augFlags.capitalGainsStored = (Number(s.augFlags.capitalGainsStored) || 0) + interest;
    }
    s.stats.streakGold += streakG;
    log(`수입 +${total}G (기본 ${passive} · 이자 ${interest} · ${s.streak > 0 ? '연승' : s.streak < 0 ? '연패' : '연속'} ${streakG})`, 'gold');
    s.lastResult = null; augFire('income', interest);
  }
  function startPlanning(skipIncome) {
    const s = S(); s.phase = 'planning'; merge(); // merges that involved board units wait until combat is over
    if (Number.isFinite(s.augFlags?.shopDisabledUntil) && roundSerial(s) > s.augFlags.shopDisabledUntil) {
      const delayedXp = Math.max(0, Number(s.augFlags.shopDisabledXp) || 0);
      delete s.augFlags.shopDisabledFrom; delete s.augFlags.shopDisabledUntil; delete s.augFlags.shopDisabledXp;
      if (delayedXp) { addXp(delayedXp); log(`시간 건너뛰기 종료: XP +${delayedXp}`, 'aug'); }
    }
    if (!skipIncome) income();
    if (!skipIncome && s.augFlags?.investedRerolls) { const capped = Math.min(80, Math.max(0, s.gold)); const extra = Math.floor(Math.max(0, capped - 50) / 10); if (extra) { s.freeRerolls = (s.freeRerolls || 0) + extra; log(`투자+: 보유 골드 ${capped}G → 무료 새로고침 +${extra}`, 'aug'); } }
    if (!skipIncome && s.round === 1 && s.stage >= 2) stageStartEffects();
    if (!skipIncome) { roundEffects(); set19Round(); }
    if (!skipIncome) botsTurn();
    if (!skipIncome) { fireAug('round', { prevRound: s.prevRid }); fireAug('rounds'); if (s.round === 1 && s.stage >= 2) { fireAug('stage'); newCheat(); cheatSkip(); } if (E.roundType(s.stage, s.round) === 'pvp') fireAug('pvpRound'); fireAug('atRound'); fireAug('elim'); fireAug('hpBelow'); }
    if (s.stage === 1) autoFill(); // real game: in stage 1 your champions go straight onto the board
    s.stats.goldStarts.push({ r: rid(), g: s.gold });
    if (!s.locked) refreshShop(); else { s.locked = false; log('잠근 상점을 그대로 이어받고 잠금이 풀림', 'sys'); } // the lock holds for one round
    if (E.isAugmentRound(s.stage, s.round) && !s.augments.some(a => a.at === rid())) { s.phase = 'augment'; s.augOffer = []; s.augRerolled = false; s.augRerolls = 0; const idx = (TL.data.rules().augmentRounds || []).indexOf(rid()); const planned = (s.augPlan || [])[idx]; if (planned) genAugOffer(planned); }
    checkpoint();
    s.roundStart = null; s.roundStart = TL.clone({ ...s, roundStart: null, log: [], history: [] });
  }
  function checkpoint() {
    const s = S(); const r = rid(); let q = null;
    const CP = {
      '2-1': '첫 PvP 라운드. 4레벨(XP 4G) 갈 보드인가? 연승/연패 중 어느 쪽을 노릴지 결정해.',
      '2-5': '5레벨 타이밍. 현재 연속 기록과 이자(10/20/30G 구간)를 고려해 레벨업 여부를 정해.',
      '3-2': '6레벨 표준 타이밍. 보드를 안정시킬지, 이자를 유지할지?',
      '3-5': '7레벨 타이밍 — 레벨업 후 30G 이상(패배 중이면 40G) 남는가? (tft.ninja 기준 가이드)',
      '4-1': '8레벨 + 롤다운 표준 구간. 50G 확보 여부, 목표 4코스트 캐리 결정.',
      '4-2': '증강 + 8레벨 타이밍. 리롤 하한선(예: 10~20G)을 미리 정해.',
      '5-1': '후반 진입. 남은 체력으로 버틸 수 있는 패배 횟수를 계산해 지출을 결정해.',
    };
    if (CP[r]) q = CP[r];
    else if (s.hp <= 40 && !s.decisions.some(d => d.lowHp)) q = `체력 ${s.hp}: 스테이지 ${s.stage} 패배 시 기본 피해 ${E.stageDamage(s.stage)} + 생존 유닛 수. 몇 번 더 질 수 있는지 계산하고 지금 롤다운할지 결정해.`;
    s.pendingCheckpoint = q ? { r, q, lowHp: s.hp <= 40 && !CP[r] } : null;
  }
  /* Which champions the next carousel brings. Drawn in the round before it, so that their models are open when it begins; whoever is sold out by then is drawn again */
  const following = s => s.round < E.roundsInStage(s.stage) ? { stage: s.stage, round: s.round + 1 } : { stage: s.stage + 1, round: 1 };
  function dealCarousel(ahead) {
    const s = S(), n = ahead ? following(s) : s, id = n.stage + '-' + n.round, cr = (TL.data.rules().carousel || {})[String(Math.min(n.stage, 7))] || {};
    if (s.carDeal?.id !== id) { const size = cr.size ? weighted(cr.size, x => x[1])[0] : 9, champLay = cr.champions ? weighted(cr.champions.filter(x => x[1] > 0), x => x[1])[0] : 'Normal';
      s.carDeal = { id, size, champLay, costs: TL.shuffle((TL.data.rules().carouselCosts?.[champLay] || [1, 2, 2, 2, 2, 3, 3, 3, 3, 1, 1, 1, 3]).slice(0, size)), champs: [] }; } // nine places, two more for 11, two more for 13
    const D = s.carDeal, open = shopPool().filter(x => !x.unlock && (s.pool[x.id] || 0) > 0), fine = new Set(open.map(x => x.id)); // unlockable champions never show up on the carousel (even once unlocked)
    const used = new Set(D.champs.filter(c => fine.has(c))), draw = cost => { const same = open.filter(x => x.cost === cost), c = TL.pick(same.filter(x => !used.has(x.id))) || TL.pick(same) || TL.pick(open); used.add(c.id); return c.id; };
    D.champs = D.costs.map((c, k) => fine.has(D.champs[k]) ? D.champs[k] : draw(c)); return D;
  }
  function genCarousel() {
    if (mpOn() && carDeal?.r === rid()) { // multiplayer: the whole lobby stands round the same stage
      const s = S(), D = carDeal, who = seat => seat === s.mp.seat ? 'me' : s.bots.findIndex(b => b.seat === seat); s.carDeal = null;
      s.carousel = D.units.map(o => ({ champ: o.champ, item: o.item })); s.carouselLayout = D.layout || {}; s.carouselOrder = D.order.map(who).filter(w => w !== -1); s.car = { at: Date.now(), go: {}, shared: true }; return;
    }
    if (mpOn() && !hostDealing) { // the lobby's stage has not come: ask the host for it and draw nothing of one's own
      const s = S(); s.carDeal = null; s.carousel = []; s.carouselOrder = []; s.car = { at: Date.now(), go: {}, shared: true }; TL.mp.send('host', { k: 'car?', r: rid() }); return;
    }
    // Size, cost line-up and item line-up as in the Set 19 carousel tables (tftflow, data/game-rules.json carousel + carouselCosts).
    const s = S(); const st = Math.min(s.stage, 7); const cr = (TL.data.rules().carousel || {})[String(st)] || {};
    const { size, champs } = dealCarousel(), champLay = s.carDeal.champLay; s.carDeal = null;
    const itemLay = cr.items ? weighted(cr.items.filter(x => x[1] > 0), x => x[1])[0] : 'Opening';
    const comps = TL.data.items().filter(i => i.type === 'component' && !['spatula', 'frying-pan'].includes(i.id));
    const done = TL.data.items().filter(i => i.type === 'completed' && i.id !== TL.THIEF);
    const emb = TL.data.items().filter(i => i.type === 'emblem');
    const FULL = { 'Sword Full': 'b-f-sword', 'Vest Full': 'chain-vest', 'Belt Full': 'giants-belt', 'Bow Full': 'recurve-bow', 'Cloak Full': 'negatron-cloak', 'Tear Full': 'tear-of-the-goddess', 'Gloves Full': 'sparring-gloves', 'Rod Full': 'needlessly-large-rod' };
    const spat = () => TL.pick(['spatula', 'frying-pan']), comp = () => TL.pick(comps).id, full = () => TL.pick(done).id, em = () => TL.pick(emb).id;
    const all = f => Array.from({ length: 13 }, (_, k) => f(k)), eight = () => TL.shuffle(comps).map(i => i.id);
    const built = new Set([...s.items, ...units().flatMap(u => u.items || []), ...s.bots.flatMap(b => [...(b.items || []), ...(b.units || []).flatMap(u => u.items || [])])]);
    const crown = ['tacticians-crown', 'tacticians-cape', 'tacticians-shield'], cmp = FULL[itemLay];
    const items = (itemLay === 'One Of All' ? [...eight(), spat(), comp(), comp(), comp(), spat()]
      : itemLay === 'Spats And Random' ? all(k => ([0, 3, 6, 9, 12].includes(k) ? spat() : comp()))
      : itemLay === 'All Random Full' ? all(full)
      : itemLay === 'Completed Unbuilt' ? (l => all(k => l[k]?.id || full()))(TL.shuffle(done.filter(i => !built.has(i.id)))) // items nobody has yet
      : itemLay === 'Completed And 2 Emblems' ? all(k => ([1, 7].includes(k) ? em() : full()))
      : itemLay === 'Completed And 3 Emblems' ? all(k => ([1, 4, 7].includes(k) ? em() : full()))
      : itemLay === 'Half Full Half Comp' ? all(k => (k < 5 || k === 9 || k === 11 ? full() : comp()))
      : itemLay === 'All Tactician Items' ? all(k => crown[k % 3])
      : cmp ? (l => [(TL.pick(emb.filter(i => (i.recipe || []).includes(cmp))) || TL.pick(emb)).id, ...l, ...TL.shuffle(l)])(TL.shuffle(TL.data.items().filter(i => i.type === 'completed' && (i.recipe || []).includes(cmp))).map(i => i.id))
      : [...eight(), comp(), 'recurve-bow', 'b-f-sword', 'needlessly-large-rod', 'sparring-gloves']).slice(0, size); // Opening
    const row = TL.shuffle(items); s.carousel = champs.map((champ, k) => ({ champ, item: row[k] }));
    s.carouselLayout = { size, champLay, itemLay };
    // Lowest HP first (ties at random). Each player waits on their petal until their turn comes: see carouselTick.
    const order = [{ me: true, hp: s.hp }, ...s.bots.map((b, i) => ({ i, hp: b.hp })).filter(x => s.bots[x.i].alive)].map(x => ({ ...x, r: Math.random() })).sort((a, b) => a.hp - b.hp || a.r - b.r);
    s.carouselOrder = order.map(x => (x.me ? 'me' : x.i)); s.car = { at: Date.now(), go: {} };
  }
  const comingStage = s => { const n = following(s); return E.roundType(n.stage, n.round) === 'carousel' ? [...s.bots.filter(b => b.alive).map(b => ({ tactician: true, tac: b.tac })), ...dealCarousel(true).champs.map(champ => ({ champ }))] : []; };
  /* The carousel runs on a clock of its own: `lead` seconds, then `group` player(s) every `step` seconds, and a longer time for the last */
  function carouselTimes() {
    const s = S(), T = TL.data.rules().timers || {}, group = T.carouselGroup || 1, step = (T.carouselPick || 6) / 2 * group, order = s.carouselOrder || [], turns = Math.max(1, Math.ceil(order.length / group));
    const at = who => { const k = who === 'me' && s.augFlags?.freeWalk ? 0 : order.indexOf(who); return k < 0 ? 0 : (T.carouselLead ?? 6) + Math.floor(k / group) * step; };
    return { step, at, last: (T.carouselLead ?? 6) + (turns - 1) * step, end: (T.carouselLead ?? 6) + (turns - 1) * step + (T.carouselPick || 6) + (T.carouselFinalBonus || 3) };
  }
  const CAR_END = 3.5; // seconds from the last pick to the end of the round; the leap through the portals takes the last 1.5
  const carClock = () => { const s = S(); if (!s.car) s.car = { at: Date.now(), go: {} }; return (Date.now() - s.car.at) / 1000; };
  const carOwner = o => !o.takenBy ? null : o.takenBy === 'me' ? 'me' : +o.takenBy.slice(1); // player id on the stage: 'me' or the seat of another one, never the name (two players can share it)
  const carDone = who => S().carousel.some(o => carOwner(o) === who);
  const carLeft = () => S().carousel.map((o, k) => (o.takenBy ? -1 : k)).filter(k => k >= 0);
  function carouselTick() { // bots go when released: choose, walk, take
    const s = S(); if (!s || s.phase !== 'carousel' || !s.carousel?.length || !s.carouselOrder?.length) return;
    const t = carClock(), T = carouselTimes(); let changed = false;
    if (sharedCar()) { if (s.car.quick && carDone('me')) return endCarousel(); } // the host lets everyone go and says who took what
    else s.carouselOrder.forEach(who => {
      if (who === 'me' || !s.bots[who]?.alive || t < T.at(who) || carDone(who)) return;
      const g = s.car.go[who];
      if (!g || s.carousel[g.k].takenBy) { const k = botCarouselChoice(s.bots[who]); if (k != null) s.car.go[who] = { k, at: t + TL.concert.eta(who, k) + (g ? 0 : .1 + Math.random() * .7) }; } // somebody was faster: the next best one
      else if (t >= g.at) { botCarouselPick(s.bots[who], g.k); changed = true; }
    });
    if (changed) TL.save();
    const all = s.carouselOrder.every(w => carDone(w) || (w !== 'me' && !s.bots[w]?.alive)) || !carLeft().length;
    if (all) { if (s.car.end == null) s.car.end = t + CAR_END; else if (t >= s.car.end) endCarousel(); }
  }
  function endCarousel() { // everybody who has not chosen gets something
    const s = S(); if (s.phase !== 'carousel') return;
    (s.carouselOrder || []).forEach(w => { if (w !== 'me' && !carDone(w)) botCarouselPick(s.bots[w]); }); if (s.augFlags?.noPick && !carDone('me') && s.hp > 0) { const k = carLeft(); if (k.length) takeCarousel(TL.pick(k), true); } s.car = null; bringHome(onStage()); nextRound();
  }
  function botCarouselChoice(b, left = carLeft(), units = S().carousel) {
    const s = S(); if (!b || !b.alive || !left.length) return null;
    const sc = Object.fromEntries(left.map(k => { const o = units[k]; return [k, (b.units && !b.mirror && TL.data.item(o.item) ? itemGain(b, o.item) : 0) + (b.units && !b.mirror ? Math.min(3, botWants(b, o.champ)) * .5 * (1 + (TL.data.champ(o.champ)?.cost || 1) * .15) : 0) + Math.random() * .6]; }));
    return left.sort((x, y) => sc[y] - sc[x])[0];
  }
  function botCarouselPick(b, k = botCarouselChoice(b)) { // one unit each
    const s = S(), o = s.carousel[k]; if (!b || !b.alive || !o || o.takenBy || carDone(s.bots.indexOf(b))) return; o.takenBy = '#' + s.bots.indexOf(b);
    if (b.units && !b.mirror) { b.units.push({ id: TL.uid('b'), champ: o.champ, star: 1, items: [] }); s.pool[o.champ] = Math.max(0, (s.pool[o.champ] || 0) - 1); b.items.push(o.item); botMerge(b); }
  }
  function takeCarousel(i, left) { // my tactician touched a unit
    const s = S(), o = s.carousel[i]; if (s.phase !== 'carousel' || !o || o.takenBy || carDone('me') || s.augFlags?.noPick && !left) return false;
    o.takenBy = 'me'; s.pool[o.champ] = Math.max(0, (s.pool[o.champ] || 0) - 1); s.carWon = { champ: o.champ, item: o.item }; s.history.push({ r: rid(), type: 'carousel' });
    if (TL.data.rules().carouselGivesXp && !(s.stage === 1 && s.round === 1)) addXp(TL.data.rules().passiveXpPerRound ?? 2);
    return true;
  }
  /* It stays at the tactician's side on the stage. Only when everybody leaves through the portals does it come down on the player's own bench, and its item goes to the inventory (footage of a Set 19 game). */
  function bringHome(onWay) { // onWay: the player is still on the stage and sees it once back at home
    const s = S(), o = s.carWon; if (!o) return; s.carWon = null;
    const u = seatUnit({ id: TL.uid('u'), champ: o.champ, star: 1, items: [] }); gain(o.item);
    log(`공동 선택: ${TL.data.name(TL.data.champ(o.champ))} + ${TL.data.itn(o.item)}`, 'item'); merge(); TL.ingame.receive(u.id, o.item, onWay ? 1000 : 0);
    if (s.enc) { s.enc.carousels = (s.enc.carousels || 0) + 1; const eff = effOf(); if (eff.type === 'after-carousels' && s.enc.carousels <= (eff.count || 2)) grantItems(eff.items, `조우자 ${TL.data.name(encOf())} (${s.enc.carousels}번째 공동 선택 후)${eff.note ? ' — ' + eff.note : ''}`); }
  }
  const sharedCar = () => mpOn() && !!S().car?.shared;
  let grabbed = 0;
  function touchCarousel(i) { // … in multiplayer the host decides who was first
    const s = S(); if (!sharedCar()) { if (takeCarousel(i)) { TL.save(); render(); } return; }
    if (s.augFlags?.noPick || carDone('me') || !s.carousel[i] || s.carousel[i].takenBy || Date.now() < grabbed) return; grabbed = Date.now() + 700; TL.mp.send('host', { k: 'grab', r: rid(), i, seat: s.mp.seat });
  }
  function pickCarousel(i) { if (sharedCar()) { S().car.quick = true; return touchCarousel(i); } if (takeCarousel(i)) endCarousel(); } // choose and be done with the round at once
  /* ---------- opponents: live tier decks, boards, matchmaking ---------- */
  const decks = () => (TL.data.tierDecks() || { decks: [] }).decks;
  /* ---------- bots = 7 players that actually play the game ----------
     Every bot has its own gold / level / XP / streak, rolls a real 5-slot shop from the SHARED pool with the real
     odds for its level, buys, 2★/3★ merges, gets PvE loot and carousel picks, crafts items and fields `level` units.
     Early (stage 1-2) it plays flexibly (pairs / shared traits / upgrades) like a person would; from 3-2 it commits to
     the live tier deck that best matches what it already holds (units + item components), then levels and rolls on
     that deck's real Blitz level timings (levelTiming) and roll rounds (rollRounds). Decision weights = training model. */
  /* bot difficulty (training handicap — NOT in the real game, shown on screen): extra gold per round from stage 2, the share of
     looted components that are ones the bot's comp needs (like picking the right item anvil / orb), free shop rolls per round from stage 2 */
  const BOT_DIFF = { normal: { ko: '보통 (보정 없음)', gold: 0, comp: 0, rolls: 0, xp: 0 }, hard: { ko: '강함', gold: 1, comp: 0.5, rolls: 1, xp: 0 }, max: { ko: '매우 강함', gold: 2, comp: 0.9, rolls: 2, xp: 2 } };
  const diffOf = () => BOT_DIFF[(S() && S().botDiff) || 'normal'] || BOT_DIFF.normal;
  function botComp(b, comps) { // one looted component: with the difficulty's chance a component of an item the bot's units use
    const df = diffOf(); if (!(df.comp > 0) || Math.random() >= df.comp) return TL.pick(comps).id;
    const d = deckOf(b); const us = d ? d.units.map(u => u.champ) : (b.board || []).map(u => u.champ); const carries = d ? d.carries : us.slice(0, 2);
    const want = []; us.forEach(cid => { const top = d ? ((parseD(d.unitStats)[cid] || {}).top || []).map(t => t.item) : []; const fin = d ? ((d.final || []).find(u => u.champ === cid)?.items || []) : []; fin.concat(top.slice(0, 3)).forEach(it => { const r = TL.data.item(it)?.recipe; if (r) for (let k = 0; k < (carries.includes(cid) ? 3 : 1); k++) want.push(...r); }); });
    const ok = want.filter(c => comps.some(x => x.id === c)); return ok.length ? TL.pick(ok) : TL.pick(comps).id;
  }
  const STD_LV = { 2: '1.3', 3: '1.4', 4: '2.1', 5: '2.5', 6: '3.2', 7: '4.1', 8: '4.2', 9: '5.2', 10: '6.2' }; // fallback curve
  const rnum = r => { const [a, b] = String(r).split(/[.-]/).map(Number); return a * 10 + (b || 0); };
  function assignDecks() { // (re)initialise bots — keeps old saves working
    const s = S();
    s.bots.forEach(b => {
      if (b.gold == null) {
        Object.assign(b, { gold: 0, level: 1, xp: 0, streak: 0, lastResult: null, units: [], items: [], deck: null, board: [], instruments: [], malzDmg: 0, style: TL.pick(['econ', 'econ', 'tempo', 'flex']) });
        b.units.push({ id: TL.uid('b'), champ: botDraw(b, 1, 1), star: 1, items: [] });
      }
      b.units = (b.units || []).filter(u => u.champ);
      b.unlocked = b.unlocked || {};
      b.guaranteed = Array.isArray(b.guaranteed) ? b.guaranteed : [];
      b.rakanWinStreak = Number(b.rakanWinStreak) || 0;
      b.rakanLossStreak = Number(b.rakanLossStreak) || 0;
      b.rakanWinDone = !!b.rakanWinDone;
      b.rakanLossDone = !!b.rakanLossDone;
      b.sonaInsp = Number(b.sonaInsp) || 0;
      b.instruments = Array.isArray(b.instruments) ? b.instruments : [];
      b.malzDmg = Number(b.malzDmg) || 0;
    });
    const baseSkill = ({ normal: 0.82, hard: 0.88, max: 0.93 }[s.botDiff] ?? 0.82);
    s.bots.forEach(b => { if (!Number.isFinite(b.skill)) b.skill = baseSkill + (Math.random() - 0.5) * 0.08; if (typeof b.rankedBot !== 'boolean') b.rankedBot = false; });
    if (!s.lastOpps) s.lastOpps = [];
  }
  const deckOf = b => (b && b.deck ? decks().find(d => d.id === b.deck) || null : null);
  const deckName = d => (d ? (TL.views.meta?.deckTitle ? TL.views.meta.deckTitle(d) : d.id) : '덱 미정 (유동 운영)');
  function botChampCandidates(b, cost, allowUnlocked = true, excludeCounts = {}, includeSeven = true) {
    const s = S(), plan = deckOf(b);
    const planUnlock = new Set(plan && s.stage >= 4 ? plan.units.map(u => u.champ) : []);
    return TL.data.champs().filter(c => {
      if (!(c.cost === cost || (includeSeven && cost === 5 && c.cost === 7)) || c.formOf) return false;
      if (c.unlock) {
        if (!allowUnlocked) return false;
        if (c.cost === 7 && !b.unlocked?.[c.id]) return false;
        if (c.cost !== 7 && !b.unlocked?.[c.id] && !planUnlock.has(c.id)) return false;
      }
      return Math.max(0, (s.pool[c.id] || 0) - (excludeCounts[c.id] || 0)) > 0;
    });
  }
  function botDraw(b, level, costOnly, allowUnlocked = true, excludeCounts = {}, includeSeven = true) {
    const odds = E.oddsRow(level);
    for (let t = 0; t < 12; t++) {
      const cost = costOnly || rollTier(odds);
      const list = botChampCandidates(b, cost, allowUnlocked, excludeCounts, includeSeven).filter(c => costOnly || !maxed(c.id, b.units));
      const weights = list.map(c => Math.max(0, (S().pool[c.id] || 0) - (excludeCounts[c.id] || 0)));
      const total = TL.sum(weights); if (!total) continue;
      let r = Math.random() * total;
      for (let i = 0; i < list.length; i++) { r -= weights[i]; if (r < 0) return list[i].id; }
    }
    return null;
  }
  function botRollShop(b) {
    const shown = {};
    const shop = Array.from({ length: 5 }, () => {
      const id = botDraw(b, b.level, null, true, shown);
      if (id) shown[id] = (shown[id] || 0) + 1;
      return id;
    });
    const guaranteed = (b.guaranteed || []).shift();
    let guaranteedSlot = -1;
    if (guaranteed && (S().pool[guaranteed] || 0) > 0 && !maxed(guaranteed, b.units)) { guaranteedSlot = TL.rand(shop.length); shop[guaranteedSlot] = guaranteed; }
    const composer = TRS(b.board || []).some(t => t.name === 'Composer' && t.active >= 0);
    if (composer) {
      const chance = Number(M19().composer?.shopChance ?? 0.1);
      const seen = new Set(b.instruments || []);
      shop.forEach((id, i) => {
        if (i === guaranteedSlot) return;
        if (id && typeof id === 'string' && !id.startsWith('inst:')) {
          const c = TL.data.champ(id), tier = c ? Math.min(5, c.cost) : 0;
          if (tier >= 1 && tier <= 5 && !seen.has(tier) && Math.random() < chance) { shop[i] = 'inst:' + tier; seen.add(tier); }
        }
      });
    }
    return shop;
  }
  function botLevel(b) { return b.level || 1; }
  function botXp(b, n) {
    const R = TL.data.rules(); b.xp += n;
    while (b.level < (R.maxLevelByXp || 10)) { const need = E.xpToNext(b.level); if (need == null || b.xp < need) break; b.xp -= need; b.level++; if (b.augTrig) { botFire(b, 'levelup'); botFire(b, 'level', { level: b.level }); } }
  }
  const botCopies = (b, cid) => TL.sum(b.units.filter(u => u.champ === cid).map(u => E.copies(u.star)));
  // Only units marked as 3-star targets by the actual deck data should keep a reroll bot at its roll level.
  function botRerollTargets(b, d = deckOf(b)) {
    if (!d || d.styleGroup !== 'reroll') return [];
    return (d.units || []).filter(u => d.carries.includes(u.champ) && Math.max(2, Math.min(3, Number(u.star) || 2)) >= 3).map(u => u.champ);
  }
  function botRerollComplete(b, d = deckOf(b)) {
    const targets = botRerollTargets(b, d);
    return targets.length > 0 && targets.every(cid => b.units.some(u => u.champ === cid && u.star >= 3));
  }
  // Lower priority for comps whose required copies are no longer available in the shared champion pool.
  function botDeckSupplyPenalty(b, d) {
    const s = S(); let penalty = 0;
    (d?.units || []).forEach(u => {
      const target = E.copies(Math.max(2, Math.min(3, Number(u.star) || 2)));
      const owned = botCopies(b, u.champ);
      const needed = Math.max(0, target - owned);
      if (!needed) return;
      const remaining = Math.max(0, Number(s.pool?.[u.champ]) || 0);
      const shortage = Math.max(0, needed - remaining) / needed;
      if (!shortage) return;
      const isCarry = (d.carries || []).includes(u.champ);
      penalty += shortage * (isCarry ? (target >= 9 ? 3.2 : 1.8) : 0.55);
    });
    return penalty;
  }
  function botMerge(b) {
    let ch = true;
    while (ch) { ch = false; for (const st of b.augFlags?.noThreeStar ? [1] : [1, 2]) { const g = {}; b.units.forEach(u => { if (u.star === st) (g[u.champ] = g[u.champ] || []).push(u); }); for (const arr of Object.values(g)) if (arr.length >= 3) { const [h, x, y] = arr; h.star = st + 1; if (st === 2 && (b.board || []).some(u => baseId(u.champ) === 'seraphine')) b.threeStars = (b.threeStars || 0) + 1; h.items = [...h.items, ...x.items, ...y.items].slice(0, 3); b.units = b.units.filter(u => u !== x && u !== y); if (x.perm || y.perm) { h.perm ||= {}; [x, y].forEach(u => { for (const k in u.perm || {}) h.perm[k] = Math.max(h.perm[k] || 0, u.perm[k]); }); } if (b.augs?.length) { botAugFire(b, 'star', h.champ, h.star); if (h.star === 3) botFire(b, 'threeStar', { champ: h.champ }); } ch = true; } } }
  }
  function botSell(b, u) { const s = S(); const c = TL.data.champ(u.champ); b.gold += E.sellValue(c.cost, u.star); s.pool[u.champ] = (s.pool[u.champ] || 0) + E.copies(u.star); b.items.push(...(u.items || [])); u.items = []; b.units = b.units.filter(x => x !== u); }
  function botActiveTraits(board) {
    return TRS(board || []).filter(t => t.active >= 0 && t.trait && t.trait.type !== 'unique');
  }
  function botActiveTraitCount(board) { return botActiveTraits(board).length; }
  function botBoardValue(board, b) {
    const list = TRS(board || []);
    const active = list.filter(t => t.active >= 0 && t.trait && t.trait.type !== 'unique');
    const estimate = power(board || [], list);
    const latent = TL.sum(list.filter(t => t.trait && t.trait.type !== 'unique' && t.active < 0 && t.next && t.count === t.next - 1)
      .map(t => 0.06 * Math.min(1, Math.max(0, Number(t.count) || 0) / Math.max(2, Number(t.next) || 2))));
    let value = estimate.p + estimate.base * latent + active.length * 0.05
      + TL.sum(active.map(t => Math.max(0, Number(t.active) || 0))) * 0.02;
    // Near-breakpoint traits receive only potential value; the actual active breakpoint is worth much more.
    if (b && b.level >= 9 && !b.unlocked?.smeech) {
      value += Math.min(9, active.length) * 0.04;
      if (active.length >= 9) value += 0.35;
    }
    return value;
  }
  function botFlexGain(b, cid) {
    const c = TL.data.champ(cid); if (!c) return -Infinity;
    const d = deckOf(b);
    // Rebuild from the current bench so a purchase earlier in this same shop immediately changes the next decision.
    const source = (b.units && b.units.length ? b.units : (b.board || []));
    const seen = new Set();
    const unique = source.filter(u => u && !seen.has(u.champ) && seen.add(u.champ));
    const current = botPickBoard(b, d, unique).slice(0, Math.max(1, b.level || 1))
      .map(u => ({ ...u, items: (u.items || []).slice() }));
    if (!current.length) return 0;
    const base = botBoardValue(current, b);
    const candidate = { champ: cid, star: 1, items: [] };
    const options = [];
    if (current.length < Math.max(1, b.level || 1)) options.push([...current, candidate]);
    else current.forEach(u => {
      if (d && d.carries.includes(u.champ)) return;
      options.push([...current.filter(x => x !== u), candidate]);
    });
    if (!options.length) return -1;
    return Math.max(...options.map(board => botBoardValue(board, b))) - base;
  }
  function botFlexWant(b, cid) {
    const c = TL.data.champ(cid); if (!c) return 0;
    const own = botCopies(b, cid);
    if (own >= 3) return 0;
    if (own > 0) return 2.1;
    if (b.units.length >= b.level + 7 && c.cost < 7) return 0;
    const gain = botFlexGain(b, cid);
    const skill = Number.isFinite(b.skill) ? b.skill : 0.75;
    const threshold = c.cost === 7 ? -0.10 + skill * 0.10
      : c.cost >= 4 ? 0.10 + skill * 0.12 : 0.22 + skill * 0.14;
    if (gain < threshold) return 0;
    return Math.max(1.0, Math.min(3.2, 1.0 + gain * 0.38 + (c.cost >= 5 ? 0.25 : 0)));
  }
  function botDeckEvidence(b, d) {
    if (!d) return 0;
    let score = 0;
    (d.units || []).forEach(u => {
      const copies = botCopies(b, u.champ);
      if (copies) score += (d.carries || []).includes(u.champ) ? 1.45 : 0.55;
      if ((b.board || []).some(x => x.champ === u.champ)) score += (d.carries || []).includes(u.champ) ? 0.55 : 0.2;
    });
    const recipes = (d.units || []).filter(u => (d.carries || []).includes(u.champ))
      .flatMap(u => u.items || []).flatMap(id => TL.data.item(id)?.recipe || []);
    (b.items || []).filter(id => TL.data.item(id)?.type === 'component')
      .forEach(id => { if (recipes.includes(id)) score += 0.45; });
    (b.items || []).filter(id => TL.data.item(id)?.type === 'completed').forEach(id => {
      const fit = Math.max(0, ...(d.units || []).map(u => itemFit(d, u.champ, id) * ((d.carries || []).includes(u.champ) ? 1.5 : 1)));
      if (fit >= 2.5) score += 0.55; else if (fit >= 1.4) score += 0.25;
    });
    return score;
  }
  function botWants(b, cid) {
    const s = S(); const c = TL.data.champ(cid); if (!c) return 0; const d = deckOf(b);
    const own = botCopies(b, cid);
    if (d) {
      const du = d.units.find(u => u.champ === cid);
      if (du) {
        const goal = E.copies(Math.max(2, Math.min(3, Number(du.star) || 2)));
        return own < goal ? (d.carries.includes(cid) ? 3 : 2) : 0;
      }
      const flex = botFlexWant(b, cid);
      if (flex > 0) return flex;
      const uniq0 = new Set(b.units.map(u => u.champ)).size;
      if (!own && uniq0 < b.level) return 1.5 + c.cost * 0.1;
      const fielded = (b.board || []).some(x => x.champ === cid);
      if (fielded && own < 3) return 2;
      return 0;
    }
    if (own > 0 && own < 3) return 2;
    const uniq = new Set(b.units.map(u => u.champ)).size;
    if (uniq < b.level) return 2;
    const room = s.stage <= 2 ? b.level + 3 : b.level + 2;
    const base = b.units.length < room
      ? 0.7 + (c.cost >= 2 ? 0.25 : 0) + (c.cost >= 3 && b.level >= 5 ? 0.3 : 0) + (s.stage <= 2 && c.cost === 1 ? 0.25 : 0)
      : 0;
    return Math.max(base, botFlexWant(b, cid));
  }
  // Which way an opening points: the early champions, then the components (the owner's video on openings, statistics of 19.2b)
  const OPENINGS = [[['gnar', 'olaf'], ['recurve-bow'], 'trickshot-vayne'], [['gnar', 'olaf'], ['needlessly-large-rod', 'sparring-gloves'], 'jazz-kayle'], [['kennen', 'lillia', 'qiyana'], ['tear-of-the-goddess', 'b-f-sword'], 'qiyana-evelynn-reroll'], [['kennen', 'lillia', 'jax'], ['tear-of-the-goddess', 'b-f-sword'], 'bodyguard-jax'],
    [['ziggs', 'kobuko'], ['b-f-sword'], 'ashe-lulu-reroll'], [['katarina', 'renata-glasc', 'nasus'], ['b-f-sword', 'sparring-gloves'], 'classical-jazz'], [['yunara', 'elise', 'annie'], ['guinsoos-rageblade', 'recurve-bow'], 'ionic-spark-jinx'], [['yunara', 'elise'], ['guinsoos-rageblade', 'recurve-bow'], 'jazz-jinx'],
    [['kayn', 'viego'], ['b-f-sword', 'sparring-gloves'], 'slayer-viego'], [['zoe', 'karthus', 'ziggs', 'yunara'], ['spear-of-shojin', 'tear-of-the-goddess'], 'ahri-yuumi-jazz']];
  function openingFit(b, id) {
    const all = b.items.concat(b.units.flatMap(u => u.items || [])), parts = all.concat(all.flatMap(i => isComp(i) ? [] : TL.data.item(i)?.recipe || []));
    return Math.max(0, ...OPENINGS.filter(o => o[2] === id).map(([champs, need]) => { const c = champs.filter(x => botCopies(b, x)).length / champs.length, n = Math.min(2, parts.filter(i => need.includes(i)).length) / 2; return c >= .5 && n ? (id === 'ionic-spark-jinx' && botCopies(b, 'annie') < 3 ? .3 : 1) * (c + n) * .9 : 0; }));
  }
  // How many others are after the same carries: decides between an economy and a combat augment, and how early to roll
  const rivals = b => { const d = deckOf(b); return d ? S().bots.filter(x => x !== b && x.alive).filter(x => d.carries.some(c => (x.units || []).some(u => u.champ === c) && (deckOf(x)?.carries.includes(c) || (x.units || []).filter(u => u.champ === c).length > 1))).length : 0; };
  // How the decks did when the AI players played them against each other here (36 games, 252 places, after the item stats of 19.2): [times played, average place]
  const SELF_PLAY = { 'slayer-viego': [24, 2.88], 'bodyguard-jax': [32, 3.32], 'alune-ap-flex': [2, 3.50], 'qiyana-evelynn-reroll': [30, 3.60], 'classical-jazz': [13, 3.77], 'ashe-lulu-reroll': [20, 3.97], 'kaisa-draven-reroll': [32, 4.38], 'pentakill-mordekaiser': [16, 4.40], 'ahri-yuumi-jazz': [21, 4.46], 'jazz-jinx': [15, 4.49], 'jazz-kayle': [24, 4.80], 'ionic-spark-jinx': [3, 5.33], 'trickshot-vayne': [5, 5.42], 'zeri-fast9': [1, 6.00], 'aurora-locke': [1, 6.00] };
  const selfPlay = id => { const r = SELF_PLAY[id]; return r ? TL.clamp((4.1 - r[1]) * 1.6 * r[0] / (r[0] + 10), -1.6, 1.8) : 0; };
  function botChooseDeck(b, allowPivot = false, forceCommit = false, list = false) {
    const s = S(); const D = decks(); if (!D.length) return;
    const current = deckOf(b);
    const taken = {}; s.bots.forEach(x => { if (x !== b && x.alive && x.deck) taken[x.deck] = (taken[x.deck] || 0) + 1; });
    const comps = b.items.filter(i => TL.data.item(i)?.type === 'component');
    const styles = { reroll: 0 }, carriesTaken = {};
    s.bots.forEach(x => {
      const dx = x !== b && x.alive && deckOf(x); if (!dx) return;
      if (dx.styleGroup === 'reroll') styles.reroll++;
      dx.carries.forEach(c => { carriesTaken[c] = (carriesTaken[c] || 0) + 1; });
    });
    const score = d => {
      let sc = 0;
      d.units.forEach(u => {
        const c = TL.data.champ(u.champ); const n = botCopies(b, u.champ);
        if (n) sc += n * (d.carries.includes(u.champ) ? 2.2 : 1) * (c?.cost || 1) * 0.5;
        if ((b.board || []).some(x => x.champ === u.champ)) sc += d.carries.includes(u.champ) ? 1.8 : 0.65;
      });
      const want = d.units.filter(u => d.carries.includes(u.champ)).flatMap(u => u.items || []).flatMap(i => TL.data.item(i)?.recipe || []);
      // the components are spent once: whole recipes of the deck first, then single parts of one
      const parts = comps.slice(), take = id => { const at = parts.indexOf(id); if (at < 0) return false; parts.splice(at, 1); return true; };
      d.units.slice().sort((x, y) => d.carries.includes(y.champ) - d.carries.includes(x.champ)).forEach(u => (u.items || []).forEach(id => { const r = TL.data.item(id)?.recipe || []; if (r.length === 2 && take(r[0])) { if (take(r[1])) sc += d.carries.includes(u.champ) ? 3.4 : 2; else parts.push(r[0]); } }));
      parts.forEach(cmp => { if (want.includes(cmp)) sc += .8; });
      // emblems and augments already held, and what the others have taken of its carries
      const has = n => (d.traits || []).some(t => t.name === n);
      b.items.concat(b.units.flatMap(u => u.items || [])).forEach(id => { const t = TL.data.item(id)?.grantsTrait; if (t) sc += has(t) ? 2 : -.4; });
      (b.augs || []).forEach(a => { const A = TL.data.aug(a.id); if (A?.kind === 'trait' && (A.relatedTraits || []).length) sc += A.relatedTraits.some(has) ? 2 : -.6; });
      d.carries.forEach(c => { const cost = TL.data.champ(c)?.cost || 1, all = ({ 1: 30, 2: 25, 3: 18, 4: 10, 5: 9 })[cost] || 9, gone = s.bots.filter(x => x !== b && x.alive).concat({ units: [...(s.board || []), ...(s.bench || [])].filter(Boolean) }).reduce((n, x) => n + (x.units || []).reduce((k, u) => k + (u.champ === c ? E.copies(u.star || 1) : 0), 0), 0); sc -= Math.min(1, gone / all) * 4; });
      const doneIt = b.items.concat(b.units.flatMap(u => u.items || [])).filter(i => TL.data.item(i)?.type === 'completed');
      doneIt.forEach(it => {
        const fit = Math.max(0, ...d.units.map(u => itemFit(d, u.champ, it) * (d.carries.includes(u.champ) ? 1.5 : 1)));
        sc += fit >= 3 ? 2.5 : fit >= 1.4 ? 1.5 : 0;
      });
      // Current 19.2b data: use actual average placement / top-4 / win / pick signals, not just a static tier label.
      if (Number.isFinite(d.avgPlace)) sc += Math.max(-1.5, Math.min(1.0, (4.5 - d.avgPlace) * 1.35));
      if (Number.isFinite(d.top4)) sc += Math.max(-1.0, Math.min(1.0, (d.top4 - 0.5) * 5));
      if (Number.isFinite(d.win)) sc += Math.max(-0.7, Math.min(0.7, (d.win - 0.1) * 2));
      sc += selfPlay(d.id) + (s.stage < 4 ? openingFit(b, d.id) : 0);
      const mt = d.metaTier || d.tier;
      sc += ({ S: 0.9, A: 0.45, B: 0, C: -0.3, D: -0.6 }[mt] ?? 0);
      const coverage = new Set(d.sourceCoverage || []);
      if (coverage.has('OP.GG') && coverage.has('MetaTFT')) sc += 0.25;
      if (coverage.has('LoLCHESS.GG')) sc += 0.15;
      sc += Math.log10(Math.max(1, (d.pick || 0) * 1000));
      sc -= (taken[d.id] || 0) * 2.5;
      sc += Math.random() * 0.45 + (Number.isFinite(b.skill) ? (Math.random() - 0.5) * (1 - b.skill) * 6 : 0); // rank-scaled decision noise
      if (d.styleGroup === 'reroll' && b.hp < 50) sc += 1;
      if (d.styleGroup === 'reroll') sc -= Math.max(0, styles.reroll - 1) * 2.5;
      sc -= d.carries.reduce((sum, c) => sum + (carriesTaken[c] || 0) * 1.5, 0);
      sc += botDeckEvidence(b, d) * 0.28;
      sc -= botDeckSupplyPenalty(b, d); // avoid committing to a reroll/carry line whose target copies are already exhausted
      return sc;
    };
    const ranked = D.map(d => [d, score(d)]).sort((x, y) => y[1] - x[1]);
    if (list) return ranked; const best = ranked[0]; if (!best) return;
    if (!current && !forceCommit && S().stage < 4) {
      const evidence = botDeckEvidence(b, best[0]);
      const skill = Number.isFinite(b.skill) ? b.skill : 0.75;
      if (evidence < 1.6 + skill * 0.8) return; // no convincing opener: keep playing flex
    }
    if (current && best[0].id !== current.id) {
      if (!allowPivot) return;
      const currentScore = score(current);
      const skill = Number.isFinite(b.skill) ? b.skill : 0.75;
      const minGain = (b.hp < 35 ? 0.95 : 1.8) + (1 - skill) * 0.85;
      if (best[1] < currentScore + minGain) return;
    }
    b.deck = best[0].id;
    b.deckSelectedAt = rid();
  }
  function botTargetLevel(b) {
    // deck's real Blitz level timings first; levels the deck data does not list (e.g. 9 for "fast_9", 8 for reroll comps
    // after they hit) follow the standard curve, never earlier than 3 rounds after the deck's last listed level.
    const s = S(); const d = deckOf(b); const now = s.stage * 10 + s.round; const lt = d?.levelTiming || STD_LV; let lv = 1;
    Object.entries(lt).forEach(([L, r]) => { if (rnum(r) <= now) lv = Math.max(lv, +L); });
    const listed = Object.keys(lt).map(Number); const lastL = listed.length ? Math.max(...listed) : 1; const lastT = rnum(lt[lastL] || '1.1');
    const m = /^(fast|roll)_(\d+)/.exec(d?.style || ''); const reroll = m && m[1] === 'roll';
    const hit = reroll ? botRerollComplete(b, d) : true;
    const cap = !d ? 9 : m ? (reroll ? (hit || s.stage >= 5 ? 8 : +m[2] + 1) : +m[2]) : 9;
    for (let L = lastL + 1; L <= cap; L++) { const tStd = rnum(STD_LV[L] || '6.2'); const tAfter = lastT + 3 * (L - lastL); const at = Math.max(tStd, tAfter % 10 > E.roundsInStage(Math.floor(tAfter / 10)) ? (Math.floor(tAfter / 10) + 1) * 10 + 1 : tAfter); if (at <= now) lv = Math.max(lv, L); }
    if (b.style === 'tempo' && s.stage >= 3 && !reroll) lv = Math.max(lv, Math.min(cap, lv + (s.round >= 3 ? 1 : 0)));
    if (reroll && !hit && s.stage <= 4) lv = Math.min(lv, +m[2]); // still rolling for 3★ carries at the deck's roll level
    const delayChance = Number.isFinite(b.skill) ? (1 - b.skill) * 0.22 : 0;
    if (s.stage >= 3 && Math.random() < delayChance) lv = Math.max(1, lv - 1); // lower-rank agents occasionally miss a level timing
    return Math.min(10, lv);
  }
  // Whom to sell for a better unit: off the board, not half of a pair the deck needs, the lowest use for the deck first
  function botSpare(b, than = 9) {
    const on = new Set((b.board || []).map(x => x.id)), d = deckOf(b), late = S().stage >= 4, use = u => { const own = botCopies(b, u.champ), inDeck = d?.units.some(x => x.champ === u.champ), w = inDeck ? (d.carries.includes(u.champ) ? 3 : 2) : Math.min(late ? .8 : 1.4, botFlexWant(b, u.champ) || 0); return w + (inDeck ? Math.min(2, own - 1) * .6 : u.star > 1 ? .5 : own === 2 && !late ? .4 : 0); };
    return b.units.filter(u => !on.has(u.id)).map(u => ({ u, w: use(u) })).filter(x => x.w < than).sort((x, y) => x.w - y.w || TL.data.champ(x.u.champ).cost - TL.data.champ(y.u.champ).cost)[0]?.u;
  }
  function botShopBuy(b, shop, budgetFloor, saving) {
    shop.forEach((cid, i) => {
      if (!cid) return;
      if (typeof cid === 'string' && cid.startsWith('inst:')) {
        const tier = Number(cid.slice(5));
        if (Number.isInteger(tier) && tier >= 1 && tier <= 5 && !(b.instruments || []).includes(tier)) b.instruments.push(tier);
        shop[i] = null;
        botUnlockCheck(b);
        return;
      }
      const c = TL.data.champ(cid); if (!c) return; const w = botWants(b, cid);
      const fl = saving ? (w >= 3 ? Math.max(0, budgetFloor - 10) : budgetFloor) : w >= 1.5 ? Math.max(0, budgetFloor - 10) : budgetFloor; /* saving for a level: only carries may dip into it */ if (w <= 0.9 || b.gold - c.cost < fl) return;
      if (b.units.length >= b.level + 9) { // a full bench: the third copy fits all the same, for anything else the least useful unit goes
        const merges = b.units.filter(u => u.champ === cid && u.star === 1).length >= 2; if (!merges) { const out = botSpare(b, w + (botCopies(b, cid) ? .6 : 0)); if (!out) return; botSell(b, out); } }
      b.gold -= c.cost; if (b.st) b.st.buy += c.cost; S().pool[cid]--; const u = { id: TL.uid('b'), champ: cid, star: 1, items: [] }; b.units.push(u); shop[i] = null; botAugFire(b, 'buy', u, c.cost); botMerge(b);
    });
  }
  // item fit from real data: Blitz per-deck unitStats (each unit's most-used completed items, pick rate) + the deck's final-board
  // items (exact BiS). Across all decks for bots that have not committed yet. Cached per bundle.
  let itemFitCache = null;
  const parseD = x => (typeof x === 'string' ? JSON.parse(x.replace(/'/g, '"').replace(/True/g, 'true').replace(/False/g, 'false').replace(/None/g, 'null')) : x || {});
  function itemFitAll() {
    if (itemFitCache) return itemFitCache; const m = {};
    decks().forEach(d => { const us = parseD(d.unitStats); Object.entries(us).forEach(([cid, st]) => { (st.top || []).forEach(t => { const k = cid + '|' + t.item; m[k] = (m[k] || 0) + (t.pick || 0.05) * (d.pick || 0.01); }); }); });
    const best = {}; Object.entries(m).forEach(([k, v]) => { const cid = k.split('|')[0]; best[cid] = Math.max(best[cid] || 0, v); });
    itemFitCache = {}; Object.entries(m).forEach(([k, v]) => { itemFitCache[k] = v / best[k.split('|')[0]]; }); // 0..1 per champion
    return itemFitCache;
  }
  function itemFit(d, cid, it) { // 0..3: deck BiS 3, deck unitStats top list by rank 2.2→1.4, any-deck usage up to 1
    if (d) { const fin = (d.final || []).concat(d.units || []).find(u => u.champ === cid); if (fin && (fin.items || []).includes(it)) return 3;
      const top = ((parseD(d.unitStats)[cid] || {}).top || []).map(t => t.item); const k = top.indexOf(it); if (k >= 0) return 2.2 - Math.min(4, k) * 0.2; }
    return itemFitAll()[cid + '|' + it] || 0;
  }
  // What an item does for a champion: the deck's own build first, then the client's recommendations for its role, then its stats
  const roleFitMemo = {};
  // Tier list of the finished items in patch 19.2 and what a radiant version adds (the owner's videos, December 2026); the numbers are only weights
  const tiers = l => Object.fromEntries(l.flatMap(([w, s]) => s.split(' ').map(i => [i, w])));
  const ITEM_TIER = tiers([[1.2, 'spear-of-shojin infinity-edge spirit-visage morellonomicon titans-resolve blue-buff strikers-flail gargoyle-stoneplate last-whisper crownguard jeweled-gauntlet'], [1.08, 'warmogs-armor guinsoos-rageblade deathblade sunfire-cape bloodthirster ionic-spark void-staff red-buff'],
    [.95, 'protectors-vow steraks-gage archangels-staff bramble-vest hand-of-justice rabadons-deathcap evenshroud nashors-tooth steadfast-heart'], [.8, 'hextech-gunblade giant-slayer edge-of-night thiefs-gloves krakens-fury adaptive-helm'], [.65, 'quicksilver dragons-claw']]);
  const RADIANT_TIER = tiers([[.9, 'hand-of-justice infinity-edge guinsoos-rageblade spear-of-shojin blue-buff giant-slayer'], [.6, 'steraks-gage jeweled-gauntlet strikers-flail titans-resolve edge-of-night spirit-visage bloodthirster gargoyle-stoneplate hextech-gunblade krakens-fury dragons-claw archangels-staff adaptive-helm warmogs-armor'], [.4, 'rabadons-deathcap deathblade nashors-tooth']]);
  const radiantPlus = it => /^(radiant|prismatic)-/.test(it) ? RADIANT_TIER[it.replace(/^radiant-/, '')] || .2 : 0;
  function roleFit(cid, it) { // about 1.7 for the role's first recommendation … 0 for a defence item on a carry or an attack item on a tank
    const k = cid + '|' + it; if (roleFitMemo[k] != null) return roleFitMemo[k];
    const c = TL.data.champ(cid), I = TL.data.item(it), plain = it.replace(/^(radiant|prismatic)-/, ''), at = (TL.hud?.best?.(c?.role) || []).indexOf(plain); let v = 0;
    if (at >= 0) v = 1.7 - at * .1;
    else if (c && I) {
      const st = I.stats || '', tank = / Tank$/.test(c.role), body = /체력 \+|방어력 \+|저항력 \+/.test(st), ad = /공격력 \+/.test(st), ap = /주문력 \+/.test(st), hit = /공격 속도|치명타|증폭/.test(st), mine = /^Attack/.test(c.role) ? ad : /^Magic/.test(c.role) ? ap : ad || ap;
      v = tank ? (body ? (ad || ap || hit ? .5 : .95) : 0) : mine ? .8 : ad || ap ? .1 : hit ? .6 : body ? (/ Fighter$/.test(c.role) ? .45 : .08) : .4;
    }
    return roleFitMemo[k] = v * (ITEM_TIER[plain] || 1) + (v ? radiantPlus(it) : 0);
  }
  const wears = (u, tr) => !!TL.data.champ(u.champ)?.traits.includes(tr) || (u.items || []).some(i => TL.data.item(i)?.grantsTrait === tr);
  function itemOn(b, d, u, it) { // the use of one more item on this unit, with what it already wears
    const I = TL.data.item(it), carry = !!d?.carries.includes(u.champ), cost = TL.data.champ(u.champ)?.cost || 1;
    const du = d?.units.find(x => x.champ === u.champ), w = (carry ? 1.7 + Math.min(3, du?.avgItems ?? 3) * .3 : 1) * (1 + .3 * (u.star - 1)) * (.85 + cost * .06) * (du ? 1.2 : 1);
    if (I?.grantsTrait) return wears(u, I.grantsTrait) ? -1 : (d?.traits || []).some(t => t.name === I.grantsTrait) ? (carry ? 1.6 : 2.2) : .4;
    let f = Math.max(roleFit(u.champ, it), itemFit(d, u.champ, it.replace(/^(radiant|prismatic)-/, '')) + radiantPlus(it));
    const same = u.items.filter(x => x === it).length, built = (d?.final || []).find(x => x.champ === u.champ)?.items || [];
    if (same && built.filter(x => x === it).length <= same) f *= .3; // a second one of the same only where the build has two
    return f * w * (1 + .25 * u.items.length); // three on one holder before one on three
  }
  function botSeat(b, units, pool) { // every item to where it does the most; what fits nobody stays on the bench
    const d = deckOf(b); let left = pool.slice(); units.forEach(u => { u.items = []; });
    while (left.length) {
      let best = null;
      left.forEach((it, i) => units.forEach(u => { if (u.items.length >= 3) return; const v = itemOn(b, d, u, it); if (!best || v > best.v) best = { i, u, v }; }));
      if (!best || best.v <= .12) break;
      best.u.items.push(left[best.i]); left.splice(best.i, 1);
    }
    // two items change places when both are better off
    for (let round = 0; round < 3; round++) { let moved = false;
      units.forEach(a => units.forEach(c => { if (a === c) return; a.items.forEach((x, i) => c.items.forEach((y, k) => { if (a.items[i] !== x || c.items[k] !== y) return;
        const val = (u, l) => { const t = { ...u, items: [] }; return l.reduce((n, it) => { const v = itemOn(b, d, t, it); t.items.push(it); return n + v; }, 0); };
        const A = a.items.slice(), C = c.items.slice(); A[i] = y; C[k] = x; if (val(a, A) + val(c, C) > val(a, a.items) + val(c, c.items) + .05) { a.items = A; c.items = C; moved = true; } })); }));
      if (!moved) break; }
    return left;
  }
  const deckParts = d => (d?.units || []).filter(u => d.carries.includes(u.champ)).flatMap(u => u.items || []).flatMap(i => TL.data.item(i)?.recipe || []);
  const itemGain = (b, id) => botItems(b, id, true) - botItems(b, null, true);
  const bestItem = (b, list) => list.map(id => [id, itemGain(b, id)]).sort((x, y) => y[1] - x[1])[0]?.[0];
  const isComp = i => TL.data.item(i)?.type === 'component';
  function botItems(b, more, ask) { // ask: only the worth of the plan with `more` in hand (what to take from a carousel or an anvil)
    const s = S(), d = deckOf(b), carries = d ? d.carries : [];
    const brd = new Set((b.board || []).map(x => x.champ)), seen = new Set();
    const field = b.units.slice().sort((x, y) => (carries.includes(y.champ) - carries.includes(x.champ)) || (brd.has(y.champ) - brd.has(x.champ)) || (y.star * 10 + TL.data.champ(y.champ).cost) - (x.star * 10 + TL.data.champ(x.champ).cost)).filter(u => !seen.has(u.champ) && seen.add(u.champ)).slice(0, Math.max(b.level, 1));
    const done = [...b.items.filter(i => !isComp(i)), ...b.units.flatMap(u => u.items || [])], bare = u => ({ champ: u.champ, star: u.star || 1, items: [] });
    // the worth of a finished item: on the board now, or on the deck's carry that is still to come
    const later = d ? d.units.filter(u => carries.includes(u.champ) && !field.some(f => f.champ === u.champ)).map(u => bare(u)) : [];
    const have = {}; done.forEach(i => { have[i] = (have[i] || 0) + 1; });
    const noise = {}, worth = id => { const now = Math.max(0, ...field.map(u => itemOn(b, d, bare(u), id))), then = Math.max(0, ...later.map(u => itemOn(b, d, u, id))) * (s.stage < 3 ? .35 : .65); noise[id] ??= Number.isFinite(b.skill) ? (Math.random() - .5) * (1 - b.skill) * .7 : 0; return Math.max(now, then) * (have[id] ? .6 : 1) + noise[id]; };
    // all the components at once: the set of recipes with the greatest total, not one good item that spoils the next
    const comps = (more ? b.items.concat(more) : b.items).filter(isComp).slice(0, 10), memo = {}, late = s.stage >= 4 || b.hp < 45, floor = late || comps.length >= 5 ? .2 : .5; // only a recipe nobody can use waits for a better component
    const plan = mask => {
      if (memo[mask]) return memo[mask]; let i = 0; while (i < comps.length && mask & (1 << i)) i++; if (i >= comps.length) return { v: 0, l: [] };
      const skip = plan(mask | (1 << i)); let best = { v: skip.v, l: skip.l };
      for (let j = i + 1; j < comps.length; j++) { if (mask & (1 << j)) continue; const r = TL.data.combine(comps[i], comps[j]), t = r && TL.data.item(r.id)?.type; if (!r || r.id === TL.THIEF || !(t === 'completed' || t === 'emblem')) continue; const w = worth(r.id); if (w < (t === 'emblem' ? 1.5 : floor)) continue; const rest = plan(mask | (1 << i) | (1 << j)); const got = rest.l.some(x => x.id === r.id) ? w * .3 : w; /* a second of the same is worth little */ if (got + rest.v > best.v) best = { v: got + rest.v, l: [{ a: comps[i], b: comps[j], id: r.id }, ...rest.l] }; }
      return memo[mask] = best;
    };
    if (ask) return more && !isComp(more) ? worth(more) + plan(0).v : plan(0).v + (more && deckParts(d).includes(more) ? .4 : 0);
    plan(0).l.forEach(r => { b.items.splice(b.items.indexOf(r.a), 1); b.items.splice(b.items.indexOf(r.b), 1); b.items.push(r.id); });
    const pool = b.items.filter(i => !isComp(i)); b.items = b.items.filter(isComp); b.units.forEach(u => { pool.push(...(u.items || [])); u.items = []; });
    b.items.push(...botSeat(b, field, pool));
  }
  function botPickBoard(b, d, cand) { // fill the board greedily by real board power incl. active traits (people field synergies, not just their best singles)
    const n = Math.min(b.level, cand.length); if (cand.length <= n) return cand;
    const inDeck = u => d && d.units.some(x => x.champ === u.champ);
    const keep = d && S().stage >= 4 ? cand.filter(u => d.carries.includes(u.champ)).slice(0, n) : []; /* carries always play; other comp units only when they are actually stronger than what they replace (people keep 2★ placeholders) */ const out = keep.slice(); const rest = cand.filter(u => !out.includes(u));
    while (out.length < n && rest.length) {
      let bi = 0, bv = -1;
      rest.forEach((u, i) => { const brd = [...out, u].map(x => ({ champ: x.champ, star: x.star, items: x.items || [] })); const v = botBoardValue(brd, b) + (inDeck(u) ? 0.5 : 0) + (u.items || []).length * 1.5; /* evaluate active traits as well as raw power */ if (v > bv) { bv = v; bi = i; } });
      out.push(rest.splice(bi, 1)[0]);
    }
    return out;
  }
  function botBoardBuild(b) {
    b.units = (b.units || []).filter(u => u && u.champ && TL.data.champ(u.champ)); b.items ||= [];
    const d = deckOf(b);
    const seen = new Set();
    const pick0 = b.units.slice().sort((x, y) => { const dx = d && d.units.some(u => u.champ === x.champ), dy = d && d.units.some(u => u.champ === y.champ); return (dy - dx) || (y.star * 3 + TL.data.champ(y.champ).cost + y.items.length) - (x.star * 3 + TL.data.champ(x.champ).cost + x.items.length); })
      .filter(u => { if (seen.has(u.champ)) return false; seen.add(u.champ); return true; });
    const pick = botPickBoard(b, d, pick0);
    if (b.flip == null || Math.random() < .15) b.flip = Math.random() < .5; // both corners are used alike; now and then a player changes sides
    const at = TL.place.board(pick.map(u => u.champ), { flip: b.flip }), used = new Set(Object.values(at));
    const out = pick.map(u => { let p = at[u.champ]; if (p == null) { p = [...Array(28).keys()].find(x => !used.has(x)); used.add(p); } return { u, p }; });
    // items belong on fielded units: bench holders hand theirs over (real players sell or use a remover) — carries first, then the strongest
    const loose = b.items.filter(i => !isComp(i)); b.units.forEach(u => { loose.push(...(u.items || [])); u.items = []; });
    b.items = b.items.filter(isComp).concat(botSeat(b, pick, loose));
    b.board = out.map(o => ({ champ: o.u.champ, star: o.u.star, items: o.u.items.slice(0, 3), pos: o.p }));
    b.boardRound = rid();
  }
  function botUnlockCheck(b, fought) {
    if (!b || b.mirror) return [];
    // Migrate older saved games lazily; assignDecks is not rerun when a live save is restored.
    b.unlocked = b.unlocked || {};
    b.guaranteed = Array.isArray(b.guaranteed) ? b.guaranteed : [];
    b.units = (b.units || []).filter(u => u && u.champ && TL.data.champ(u.champ));
    b.instruments = Array.isArray(b.instruments) ? b.instruments : [];
    b.malzDmg = Number(b.malzDmg) || 0;
    b.sonaInsp = Number(b.sonaInsp) || 0;
    b.rakanWinStreak = Number(b.rakanWinStreak) || 0;
    b.rakanLossStreak = Number(b.rakanLossStreak) || 0;
    b.rakanWinDone = !!b.rakanWinDone;
    b.rakanLossDone = !!b.rakanLossDone;
    const gained = [];
    const unlock = id => { if (b.unlocked[id]) return; b.unlocked[id] = true; b.guaranteed.push(id); gained.push(id); };
    const active = botActiveTraitCount(b.board || []);
    if (fought && b.level >= 9 && active >= 9) unlock('smeech');
    if (b.level >= 8 && b.rakanWinDone && b.rakanLossDone) unlock('rakan');
    if (b.level >= 10 && b.sonaInsp >= 20) unlock('sona');
    if ((b.instruments || []).length >= 5 && b.malzDmg >= 60000) unlock('baron-nashor');
    return gained;
  }
  function botCombatProgress(b, T, x) { // T: battleTrack of its side
    if (!b || b.mirror || !T) return;
    T.units.forEach(y => { const u = y.hats && b.units.filter(v => v.champ === y.champ).sort((v, w) => w.star - v.star)[0]; if (u) u.hats = hatsAfter(u.hats, y.hats); });
    T.units.forEach(y => { const u = y.gain && b.units.filter(v => v.champ === y.champ).sort((v, w) => w.star - v.star)[0]; if (u) { u.perm ||= {}; for (const k in y.gain) u.perm[k] = (u.perm[k] || 0) + y.gain[k]; } });
    if (T.augGold) b.gold += T.augGold; if (T.mgrGold) b.gold += T.mgrGold;
    botAugFire(b, 'combat', { ...x, pvp: true, T, hit: x.win ? E.stageDamage(S().stage) + Math.max(1, x.hit) : 0 });
    if (b.level >= 10) b.sonaInsp = (Number(b.sonaInsp) || 0) + Math.max(0, Number(T.inspire) || 0);
    if (TRS(b.board || []).some(t => t.name === 'Composer' && t.active >= 0)) {
      const malz = T.units.filter(u => u.champ === 'malzahar').sort((x, y) => (y.dealt || 0) - (x.dealt || 0))[0];
      if (malz) b.malzDmg = (Number(b.malzDmg) || 0) + Math.max(0, Number(malz.dealt) || 0);
    }
    botUnlockCheck(b);
  }
  function botAugment(b) { // choose an augment that supports the current comp, item plan and economy
    const s = S(); const r = rid(); let tier = (s.augPlan || [])[(TL.data.rules().augmentRounds || []).indexOf(r)] || weighted([['Silver', 1], ['Gold', 1.2], ['Prismatic', 0.6]], x => x[1])[0]; // the whole lobby is offered the same tier
    if (b.augFlags?.nextAugTierDown) { tier = { Prismatic: 'Gold', Gold: 'Silver' }[tier] || 'Silver'; b.augFlags.nextAugTierDown = false; }
    const own = new Set((b.augs || []).map(a => a.id));
    const l = TL.data.augs().filter(a => a.tier === tier && a.status !== 'disabled' && (a.rounds || []).includes(r) && !own.has(a.id) && TL.augRules.solo(a) && TL.augRules.bots(a)); if (!l.length) return;
    const d = deckOf(b);
    const champNames = new Set((d?.units || []).map(u => TL.data.champ(u.champ)).filter(Boolean).flatMap(c => [c.name, c.nameKo].filter(Boolean).map(x => String(x).toLowerCase())));
    const traits = new Set((d?.units || []).flatMap(u => TL.data.champ(u.champ)?.traits || []).map(x => String(x).toLowerCase()));
    const desiredItems = new Set((d?.units || []).flatMap(u => u.items || []).map(id => {
      const it = TL.data.item(id); return [it?.name, it?.nameKo].filter(Boolean).map(x => String(x).toLowerCase());
    }).flat());
    const apart = !rivals(b), augScore = a => {
      const text = [a.name, a.nameKo, a.description, a.descriptionKo].filter(Boolean).join(' ').toLowerCase();
      const cats = new Set((a.categories || []).map(x => String(x).toLowerCase()));
      let v = 0;
      (a.relatedTraits || []).forEach(t => { if (traits.has(String(t).toLowerCase())) v += 2.2; });
      champNames.forEach(n => { if (n.length > 2 && text.includes(n)) v += 1.3; });
      desiredItems.forEach(n => { if (n.length > 2 && text.includes(n)) v += 1.1; });
      if (d?.styleGroup === 'reroll' && /(reroll|refresh|three star|3-star|3 star)/.test(text)) v += 1.5;
      if (d?.styleGroup === 'fast' && /(level|experience|xp|shop odds|level up)/.test(text)) v += 0.9;
      if (cats.has('econ') && b.gold < 35) v += 0.8;
      if (d && cats.has('econ')) v += apart ? -.4 : 1.2; if (d && apart && (cats.has('combat') || /(damage|health|shield|attack speed|ability power)/.test(text))) v += .9; // contested: gold; alone on the deck: strength
      if (cats.has('items') && d) v += 0.5;
      if (b.hp < 35 && /(combat|damage|health|shield|heal|armor)/.test(text)) v += 0.8;
      if (a.kind === 'trait' && (a.relatedTraits || []).some(t => traits.has(String(t).toLowerCase()))) v += 1.0;
      return v + (Number.isFinite(b.skill) ? (Math.random() - 0.5) * (1 - b.skill) * 3.4 : 0);
    };
    const ranked = l.map(a => ({ a, score: augScore(a) })).sort((x, y) => y.score - x.score);
    const shortlist = ranked.slice(0, Math.min(8, ranked.length));
    const a = weighted(shortlist, x => 1 + x.score).a;
    b.augs = [...(b.augs || []), { id: a.id, at: r }];
    const P = TL.augRules.parse(a); b.lastChamp = null; b.augFlags = { ...(b.augFlags || {}), ...(P.flags || {}) }; botGrants(b, P.grants, { id: a.id }); TL.augRules.fire('take', holder(b), b.augs.slice(-1));
    // ongoing effects (same parsed triggers the player gets): every round / stage / PvP / win / loss / level
    (P.triggers || []).forEach(t => { if (['round', 'rounds', 'stage', 'pvpRound', 'win', 'loss', 'pcombat', 'level', 'levelup', 'atRound', 'elim', 'hpBelow', 'carousel', 'threeStar'].includes(t.on)) (b.augTrig = b.augTrig || []).push({ ...t, aid: a.id, champ: b.lastChamp, cnt: 0, fired: 0, from: r }); });
    if (P.flags && P.flags.xpBonus) b.xpBonus = (b.xpBonus || 0) + P.flags.xpBonus;
    botMerge(b);
  }
  function botGrants(b, grants, why = {}, depth = 0) {
    const s = S(), comps = itemPool('component'), carries = () => { const d = deckOf(b); return b.units.slice().sort((x, y) => ((d?.carries || []).includes(y.champ) - (d?.carries || []).includes(x.champ)) || y.star * TL.data.champ(y.champ).cost - x.star * TL.data.champ(x.champ).cost); };
    const add = (id, star = 1) => { if (!id || b.units.length >= 24 || (s.pool[baseId(id)] || 0) < E.copies(star)) return; s.pool[baseId(id)] -= E.copies(star); b.units.push({ id: TL.uid('b'), champ: id, star, items: [] }); b.lastChamp ||= id; why.last = id; }, best = () => bestItem(b, itemPool('completed').map(i => i.id)) || TL.pick(itemPool('completed')).id;
    (grants || []).forEach(g => { const n = g.n || 1, times = f => { for (let i = 0; i < n; i++) f(i); };
      if (g.k === 'gold') b.gold = Math.max(0, b.gold + n); else if (g.k === 'dieGold') b.gold += 1 + TL.rand(Math.max(2, g.sides || 6)); else if (g.k === 'xp') botXp(b, n); else if (g.k === 'hp') b.hp += n; else if (g.k === 'reroll') b.freeRolls = (b.freeRolls || 0) + (g.perLevel ? b.level + 1 : n);
      else if (g.k === 'item') times(() => b.items.push(g.id)); else if (g.k === 'randComp') times(() => b.items.push(botComp(b, comps))); else if (g.k === 'randItem') times(() => b.items.push(TL.pick(itemPool(g.pool)).id));
      else if (g.k === 'randDone' || g.k === 'randEmblem') times(() => b.items.push(TL.pick(itemPool(g.k === 'randDone' ? 'completed' : 'emblem', g)).id));
      else if (g.k === 'emblemOfLast') { const l = itemPool('emblem').filter(i => TL.data.champ(why.last)?.traits.includes(i.grantsTrait)); b.items.push((l.length ? TL.pick(l) : TL.pick(itemPool('emblem'))).id); }
      else if (g.k === 'choice') b.items.push(g.pool === 'completed' ? best() : g.pool === 'component' ? bestItem(b, comps.map(i => i.id)) || botComp(b, comps) : TL.pick(itemPool(g.pool, g)).id);
      else if (g.k === 'champ') times(() => add(g.id, g.star || 1));
      else if (g.k === 'randChamp') { const f = c => !g.tank || (g.tank === 'tank') === /Tank/.test(c.role || ''), one = g.same && randChamp(g.cost, f)?.id; times(() => add(one || (g.tank ? randChamp(g.cost, f)?.id : botDraw(b, 9, g.cost, true, {}, false)), g.star || 1)); }
      else if (g.k === 'sameChamp') times(() => add(why.champ)); else if (g.k === 'copyChamp') add(why.champ, g.star || 2); else if (g.k === 'cloneRandomBoard') { const u = (b.board || []).length && TL.pick(b.board); if (u) add(baseId(u.champ)); }
      else if (g.k === 'traitChamps') TL.shuffle(TL.data.champs().filter(c => !c.formOf && !c.unlock && c.cost <= 4 && c.traits.includes(g.trait) && (s.pool[c.id] || 0) > 0)).slice(0, n).forEach(c => add(c.id)); else if (g.k === 'eachCost') TL.data.champs().filter(c => c.cost === g.cost && !c.formOf && !c.unlock).forEach(c => add(c.id));
      else if (g.k === 'goldChamps') { let left = n, k = 20; while (left > 0 && k-- > 0) { const c = randChamp(1 + TL.rand(Math.min(5, left))); if (c) { add(c.id); left -= c.cost; } } }
      else if (g.k === 'sliceChampion') { const c = randChamp(TL.clamp(s.stage, 1, 5)); if (c) add(c.id); } else if (g.k === 'mushrooms') mushrooms(g.n || 1).forEach(([kind, x]) => [() => { b.freeRolls = (b.freeRolls || 0) + x; }, () => botXp(b, 2 * x), () => { b.hp = Math.min(100, b.hp + 3 * x); }][kind]());
      else if (g.k === 'coin') { const l = Math.random() < .5 ? g.heads : g.tails; if (l?.length) botGrants(b, l, why, depth + 1); }
      else if (g.k === 'randAug' && !depth) { const l = TL.data.augs().filter(a => a.tier === g.tier && a.status !== 'disabled' && (a.rounds || []).includes(rid()) && !b.augs.some(x => x.id === a.id) && TL.augRules.solo(a) && TL.augRules.bots(a)); if (l.length) { const a = TL.pick(l), own = { id: a.id, at: rid() }; b.augs.push(own); botGrants(b, TL.augRules.parse(a).grants, { id: a.id }, 1); TL.augRules.fire('take', holder(b), [own]); } }
      else if (g.k === 'cons') times(() => { // used at once, on the champion that needs it most
        if (g.type === 'compAnvil') b.items.push(bestItem(b, comps.map(i => i.id)) || botComp(b, comps)); else if (g.type === 'doneAnvil' || g.type === 'lucky' || g.type === 'luckyChest') b.items.push(best()); else if (g.type === 'artAnvil') b.items.push(TL.pick(itemPool('artifact')).id);
        else if (g.type === 'radiantChest' || g.type === 'luckyRadiant') b.items.push(radiantOf(best()) || best()); else if (g.type === 'grayOrb') b.gold += 1;
        else if (g.type === 'masterwork') { const u = carries().find(x => x.items.some(radiantOf)), k = u ? u.items.findIndex(radiantOf) : -1; if (k >= 0) u.items[k] = radiantOf(u.items[k]); }
        else if (['dup', 'lesser', 'tiny'].includes(g.type)) { const max = { dup: 5, lesser: 3, tiny: 1 }[g.type], u = carries().find(x => x.star < 3 && TL.data.champ(x.champ).cost <= max); if (u) add(baseId(u.champ)); } });
    });
    botMerge(b);
  }
  function botFire(b, on, ctx = {}) { // bot version of fireAug
    (b.augTrig || []).forEach(t => {
      if (t.on !== on || t.done) return;
      if (t.from === rid() && ['round', 'stage', 'rounds', 'pvpRound'].includes(on)) return;
      let go = false;
      if (on === 'pcombat' || on === 'rounds') { t.cnt++; go = t.every ? t.cnt % t.n === 0 : t.cnt === t.n; if (t.once && go) t.done = true; }
      else if (on === 'level') { go = ctx.level === t.n; if (go) t.done = true; }
      else if (on === 'atRound') { go = rid() === t.r; if (go) t.done = true; }
      else if (on === 'elim') { go = S().bots.filter(x => !x.alive).length >= t.n; if (go) t.done = true; }
      else if (on === 'hpBelow') { go = b.hp < t.n; if (go) t.done = true; }
      else go = true;
      if (!go) return; t.fired++; if (t.times && t.fired >= t.times) t.done = true;
      botGrants(b, t.grants, { id: t.aid, champ: t.contextChamp ? ctx.champ : t.champ });
    });
  }
  function botTurn(b) { // one planning phase for one bot
    const s = S(); const R = TL.data.rules();
    if (b.guest && rid10() >= 46) { const { stand, ...u } = b.guest; b.guest = null; b.units.push(u); botMerge(b); }
    botUnlockCheck(b);
    // income (same formula as the player)
    b.st = b.st || { inc: 0, xp: 0, roll: 0, buy: 0, sell: 0 }; const g0 = b.gold;
    if (!(s.stage === 1 && s.round < 2)) { const n = b.augFlags?.noInterest ? 0 : interestOf(b.gold, b.augFlags); b.gold += n + E.passiveIncome(s.stage, s.round) + E.streakGold(b.streak); botAugFire(b, 'income', n); }
    if (!(s.stage === 1 && s.round <= 2)) { botFire(b, 'round'); botFire(b, 'rounds'); if (s.round === 1) botFire(b, 'stage'); if (E.roundType(s.stage, s.round) === 'pvp') botFire(b, 'pvpRound'); botFire(b, 'atRound'); botFire(b, 'elim'); botFire(b, 'hpBelow'); botAugFire(b, 'round'); if (s.round === 1) botAugFire(b, 'stage'); }
    if (s.stage >= 2) { b.gold += diffOf().gold; if (diffOf().xp) botXp(b, diffOf().xp); } if (s.stage >= 2 && diffOf().rolls) b.freeRolls = (b.freeRolls || 0) + diffOf().rolls; // difficulty handicap
    b.st.inc += b.gold - g0; b.lastResult = null;
    const now = s.stage * 10 + s.round;
    // Re-select from current meta if a saved game still has a retired 19.1 deck id.
    if (b.deck && !deckOf(b)) b.deck = null;
    // Commit to a likely 19.2b line before the 3-2 augment so its trait/item synergies can be evaluated.
    if (b.plan && b.plan.until >= now && decks().some(d => d.id === b.plan.deck)) b.deck = b.plan.deck; // decided from outside (a language model)
    else if (!b.deck && now >= 27) botChooseDeck(b, false, now >= 41);
    else if (b.deck && (now === 32 || now === 37 || now === 41)) botChooseDeck(b, true, true);
    if (E.isAugmentRound(s.stage, s.round) && !(b.augs || []).some(a => a.at === rid())) botAugment(b);
    const d = deckOf(b);
    // level up to the deck's real timing (Blitz levelTiming) — buy XP 4g/4xp
    const tgt = botTargetLevel(b); let g = 0; const lv0 = b.level;
    // bench cleanup once committed (people sell what their comp does not use — gold for levels/rolls)
    if (d && s.stage >= 3) { const onB = new Set((b.board || []).map(x => x.champ)); b.units.filter(u => botWants(b, u.champ) <= 0 && !d.units.some(x => x.champ === u.champ) && !(onB.has(u.champ) && b.units.filter(v => d.units.some(x => x.champ === v.champ)).length < b.level)).forEach(u => { if (new Set(b.units.map(v => v.champ)).size <= b.level + 1 && b.units.filter(v => v.champ === u.champ).length === 1) return; const gb = b.gold; botSell(b, u); b.st.sell += b.gold - gb; }); }
    // econ: below the deck's power-spike level people level without breaking their interest bracket (unless HP is low or
    // the bot plays tempo); at the spike (e.g. 8 at 4-2 for fast-8 decks) they spend freely and then roll down
    const md = /^(fast|roll)_(\d+)/.exec(d?.style || ''); const spikeLv = md ? (md[1] === 'roll' ? +md[2] : Math.min(8, +md[2])) : 8;
    const lvT = (d?.levelTiming || STD_LV); const onCurve = L => lvT[L] && rnum(lvT[L]) <= now && rnum(lvT[L]) >= now - 1; // the deck's real level-up round (people level on curve there)
    const xpFloor = () => (b.level + 1 >= spikeLv || onCurve(b.level + 1) || b.hp < 50 || b.style === 'tempo' || s.stage <= 2) ? 0 : Math.min(50, Math.floor(b.gold / 10) * 10);
    let xf = xpFloor();
    // level on the deck's real curve: buy the whole level when it is affordable (people save for it — no XP dribbling
    // that breaks interest without levelling); tempo / low HP / at the spike may also buy partial XP
    const xpPer = (R.xpPerBuy || 4) + (b.xpBonus || 0), xpCost = R.xpBuyCost || 4;
    const costToNext = () => { const need = E.xpToNext(b.level); return need == null ? Infinity : Math.ceil(Math.max(0, need - b.xp) / xpPer) * xpCost; };
    while (b.level < tgt && g++ < 30) { const c = costToNext(); if (c <= b.gold) { while (costToNext() > 0 && b.gold >= xpCost && b.level < tgt) { const L0 = b.level; b.gold -= xpCost; b.st.xp += xpCost; botXp(b, xpPer); if (b.level > L0) break; } continue; }
      if (b.gold >= xpCost && ((xf === 0 && (b.hp < 50 || b.style === 'tempo')) || (s.stage >= 4 && b.gold - xpCost >= 10))) { b.gold -= xpCost; b.st.xp += xpCost; botXp(b, xpPer); continue; } break; } // late and behind the curve: level whenever gold allows (keep 10)
    // gold reserved for the next level on the curve (within this stage's next 3 rounds): shop / rolls must leave it
    const nextL = b.level + 1, nextAt = lvT[nextL] ? rnum(lvT[nextL]) : null;
    const behindCurve = b.level < tgt; // missed the deck's level timing → save the whole level (real players stop buying extras)
    const reserve = behindCurve ? Math.min(60, costToNext()) : nextAt && nextAt > now && nextAt - now <= 3 ? Math.max(0, costToNext() - (R.passiveXpPerRound ?? 2) * (nextAt - now) / xpPer * xpCost) : 0;
    const hitCarry = !!d && d.styleGroup === 'reroll' && botRerollComplete(b, d);
    const reroll = /^roll_/.test(d?.style || '') && !hitCarry; // above 50g, fast/standard players (and rerollers who hit) spend the excess on XP
    while (!reroll && now >= 27 && b.level < 9 && b.gold - (R.xpBuyCost || 4) >= 50 && g++ < 40) { b.gold -= R.xpBuyCost || 4; b.st.xp += R.xpBuyCost || 4; botXp(b, R.xpPerBuy || 4); }
    // roll-down decision: deck roll rounds / reroll deck at its level / low HP
    const roundKey = `${s.stage}.${s.round}`; const m = /^roll_(\d+)/.exec(d?.style || '');
    const mainLv = m ? +m[1] : /^fast_(\d+)/.test(d?.style || '') ? Math.min(8, +/^fast_(\d+)/.exec(d.style)[1]) : 8;
    const spike = !m && d && b.level >= mainLv && lv0 < mainLv && s.stage >= 4; // classic: level to 8, then roll down for the board
    const twoStars = b.units.filter(u => u.star >= 2).length;
    const pairs = new Set(b.units.filter(u => u.star === 1 && b.units.filter(v => v.champ === u.champ && v.star === 1).length === 2).map(u => u.champ)).size;
    // weak board at Lv6 → roll for upgrades (common Plat+ play at 3-2); with several pairs at 2-1 / 2-5 people roll a little for tempo
    const stabilize = !m && ((roundKey === '3.2' && twoStars < b.level - 2 && b.gold >= 30 && b.hp < 70) || ((roundKey === '2.1' || roundKey === '2.5') && pairs >= 2 && b.gold >= 16));
    const typ = typicalOpp(s.stage, s.round); const myP = power(b.board || [], TRS(b.board || [])).p;
    const behind = s.stage >= 4 && b.hp < 55 && myP < typ.p * 0.85 && b.gold >= 20; // hurt and behind → stabilize; healthy players econ for the next level instead // board clearly weaker than this stage's standard → spend (people roll to stabilize)
    const rd4 = !m && !b.rd4 && s.stage === 4 && s.round <= 2 && b.level >= 7 && (b.level >= 8 || s.round === 2 || b.hp < 60); // standard Lv8 (or Lv7 when hurt) roll-down
    if (rd4) b.rd4 = 1;
    const rerollHard = !!m && !hitCarry && (b.hp < 45 || s.stage >= 5);
    const rerollSlow = !!m && !hitCarry && !rerollHard && b.level >= +m[1] && s.stage >= 3 && b.gold > 50;
    const settle = !m && b.level >= 8 && s.stage >= 4 && (b.board || []).filter(x => x.star >= 2).length < 6 && b.gold >= 14; // at level 8 every round's gold goes into the board until it stands
    const plan = b.plan?.until >= now ? b.plan.play : ''; const plannedRollNow = plan === 'roll' ? b.gold >= 12 : plan === 'save' ? b.hp < 25 : settle || stabilize || rd4 || behind || (d && (d.rollRounds || []).includes(roundKey)) || rerollSlow || rerollHard || (b.hp < 40 && s.stage >= 3) || spike || (!m && d && b.level >= mainLv && s.stage >= 4 && b.gold > 55);
    const skill = Number.isFinite(b.skill) ? b.skill : 1; const rollError = (1 - skill) * 0.12;
    const rollNow = plannedRollNow ? Math.random() >= rollError : (s.stage >= 3 && b.gold >= 30 && Math.random() < rollError * 0.25);
    const keepInt = Math.min(50, Math.floor(b.gold / 10) * 10); // don't break an interest bracket for a non-essential buy
    const floor = stabilize && !(d && (d.rollRounds || []).includes(roundKey)) ? (s.stage === 2 ? Math.max(10, b.gold - 8) : b.hp < 60 ? 10 : 20) : rerollSlow ? 50 : rollNow ? (b.hp < 25 ? 0 : rd4 ? (b.hp < 50 ? 0 : 10) : behind && !rd4 ? Math.max(10, Math.min(30, b.gold - 24)) : 10) : (s.stage <= 2 ? (b.style === 'tempo' ? Math.min(10, keepInt) : keepInt) : keepInt);
    const floorBuy = rollNow ? floor : Math.max(floor, Math.min(60, Math.ceil(reserve)));
    const shop = botRollShop(b); botShopBuy(b, shop, floorBuy, !rollNow && reserve > 0);
    while ((b.freeRolls || 0) > 0) { b.freeRolls--; const sh = botRollShop(b); botShopBuy(b, sh, floor); }
    let rolls = 0; while (rollNow && b.gold - (R.rerollCost || 2) >= floor && rolls++ < 40) { b.gold -= R.rerollCost || 2; b.st.roll += R.rerollCost || 2; const sh = botRollShop(b); botShopBuy(b, sh, floor); }
    // trim bench: sell non-plan singles when bench overflows
    while (b.units.length > b.level + 9) { const j = b.units.slice().sort((x, y) => botWants(b, x.champ) - botWants(b, y.champ))[0]; botSell(b, j); }
    botItems(b); botBoardBuild(b); botUnlockCheck(b);
  }
  function botsFastForward(st, rd, hp) { // scenario start: let the bots play every round up to the start point
    const s = S(); const keep = [s.stage, s.round]; const R = TL.data.rules();
    for (let a = 1; a <= st; a++) for (let r = 1; r <= E.roundsInStage(a); r++) {
      if (a === st && r >= rd) break; s.stage = a; s.round = r; const type = E.roundType(a, r);
      if (type === 'carousel') botsCarouselQuick(); else if (type !== 'encounter') { botsTurn(); if (type === 'pve') botsLoot(); }
      s.bots.forEach(b => { if (b.alive) { botXp(b, R.passiveXpPerRound ?? 2); if (type === 'pvp' && Math.random() < 0.5) { botResult(b, false); b.hp = Math.max(5, b.hp - (E.stageDamage(a) + 2 + TL.rand(4))); } else if (type === 'pvp') botResult(b, true); } });
    }
    s.stage = keep[0]; s.round = keep[1]; s.bots.forEach(b => { b.hp = Math.max(5, Math.round(b.hp * 0.5 + hp * 0.5)); });
  }
  function botsCarouselQuick() { const s = S(); const comps = TL.data.items().filter(i => i.type === 'component' && !['spatula', 'frying-pan'].includes(i.id)); s.bots.forEach(b => { if (!b.alive || b.mirror) return; const id = botDraw(b, Math.min(b.level || 3, 7), null, true, {}, false); if (id) { s.pool[id]--; b.units.push({ id: TL.uid('b'), champ: id, star: 1, items: [] }); botMerge(b); } b.items.push(botComp(b, comps)); }); }
  function botsTurn() { const s = S(); (s.bots || []).forEach(b => { if (b.alive && !b.mirror) botTurn(b); }); TL.advisor?.ask(s, b => botChooseDeck(b, true, true, true) || []); }
  function botsLoot() { // the same orbs as the player, opened at once; what is inside is drawn for each of them
    const s = S(), comps = itemPool('component'), list = [...roundOrbs(), ...(effOf().type === 'pve-bonus' ? ['c'] : [])];
    s.bots.forEach(b => { if (!b.alive || b.mirror) return; list.forEach(() => botAugFire(b, 'orb')); list.forEach(k => TL.orbs.inside(k, s.stage).forEach(([kind, a, n = 1]) => {
      if (kind === 'gold') b.gold += a; else if (kind === 'component' || kind === 'anvil' && a === 'component') for (let i = 0; i < n; i++) b.items.push(botComp(b, comps));
      else if (kind === 'item') { if (TL.data.item(a) && a !== TL.THIEF) b.items.push(a); } else if (kind === 'radiant' || kind === 'anvil') for (let i = 0; i < n; i++) { const l = itemPool(kind === 'radiant' ? 'radiant' : a); b.items.push(bestItem(b, TL.shuffle(l).slice(0, 5).map(i => i.id)) || TL.pick(l).id); }
      else if (kind === 'unit') for (let i = 0; i < n; i++) { const c = randChamp(a); if (c) { s.pool[c.id]--; b.units.push({ id: TL.uid('b'), champ: c.id, star: 1, items: [] }); botMerge(b); } }
    })); });
  }
  // Bots keep base ids for shopping; the board they show and fight with has Seraphine's stage and the band that suits it best for Sona.
  function botForms(b, board) {
    if (!board.some(u => u.champ === 'sona' || u.champ === 'seraphine')) return board;
    const have = Object.fromEntries(TRS(board).map(t => [t.name, t.count])), band = BANDS.slice().sort((x, y) => (have[y[1]] || 0) - (have[x[1]] || 0))[0][0];
    return board.map(u => u.champ === 'sona' ? { ...u, champ: band } : u.champ === 'seraphine' ? { ...u, champ: seraphineForm(b.threeStars || 0) } : u);
  }
  function botBoard(b) { if (b.mirror) return (b.live?.board || b.board || []).filter(x => x && TL.data.champ(x.champ)).map(x => ({ ...x, items: (x.items || []).slice() })); if (!Array.isArray(b.board) || b.board.some(x => !x || !TL.data.champ(x.champ)) || b.board.length < Math.min(b.level, new Set((b.units || []).map(u => u.champ)).size)) botBoardBuild(b); /* leveled after placing → fill the new slot */ return augBoard(b, b.augs, botForms(b, (b.board || []).filter(x => x && TL.data.champ(x.champ)).map(x => { const w = (b.units || []).filter(u => u.champ === x.champ && (u.perm || u.hats)).sort((u, v) => v.star - u.star)[0]; return { ...x, items: (x.items || []).slice(), ...(w ? { fx: { ...x.fx, ...(w.perm ? { perm: { ...w.perm } } : {}), ...(w.hats ? { hats: w.hats } : {}) } } : {}) }; }))); }
  function pvpAheadThisStage() {
    const s = S();
    for (let r = s.round; r <= E.roundsInStage(s.stage); r++) if (E.roundType(s.stage, r) === 'pvp') return true;
    return false;
  }
  /* Who meets whom. In a recorded Set 19 game with all eight alive (2-2 to 5-5, 18 fights) nobody came back before three others had been fought, also across two stages. With three left the one
     with the most Health always gets a copy of a board and the other two fight each other (LoL Wiki). How the three shrink as people drop out is not published: the app takes 2 with six or seven, 1 with four or five (model).
     met: id → the last opponents, the latest at the end → [[a, b, b is a copy]] */
  const banned = n => n >= 8 ? 3 : n >= 6 ? 2 : n >= 4 ? 1 : 0;
  function pairUp(ids, met, hp) {
    const ban = banned(ids.length), late = (a, b) => { const l = (met[a] || []).slice(-ban || 99), i = ban ? l.lastIndexOf(b) : -1; return i < 0 ? 0 : 10 ** (i + 3 - l.length); }, top = ids.length === 3 ? ids.slice().sort((a, b) => hp(b) - hp(a))[0] : null;
    let best = null, low = Infinity;
    for (let k = 0; k < 400 && low; k++) { let o = TL.shuffle(ids); if (top != null) o = [...o.filter(x => x !== top), top]; let sum = 0; const l = []; for (let i = 0; i + 1 < o.length; i += 2) { l.push([o[i], o[i + 1], false]); sum += late(o[i], o[i + 1]) + late(o[i + 1], o[i]); }
      if (o.length % 2 && o.length > 1) { const a = o[o.length - 1], b = TL.shuffle(o.slice(0, -1)).sort((x, y) => late(a, x) - late(a, y))[0]; l.push([a, b, true]); sum += late(a, b); }
      if (sum < low) { low = sum; best = l; } }
    return best || [];
  }
  const meet = (met, l) => { l.forEach(([a, b, copy]) => { met[a] = [...(met[a] || []), b].slice(-4); if (!copy) met[b] = [...(met[b] || []), a].slice(-4); }); return met; };
  const metNow = () => { const s = S(); return s.met ||= { me: (s.lastOpps || []).slice(-3) }; };
  function possibleOpponents() {
    const s = S(); if (!s || !s.bots || s.phase === 'combat' || s.phase === 'over' || !pvpAheadThisStage()) return [];
    if (s.augFlags?.seeNext && s.bots[s.nextOpp]?.alive) return [s.nextOpp]; // Know Your Enemy
    const alive = s.bots.map((b, i) => i).filter(i => s.bots[i].alive), n = banned(alive.length + 1), last = n ? (metNow().me || []).slice(-n) : [], free = alive.filter(i => !last.includes(i)); return free.length ? free : alive;
  }
  function pickOpp() { // the whole lobby is paired at once → the player's opponent
    const s = S(), ids = ['me', ...s.bots.map((b, i) => i).filter(i => s.bots[i].alive)]; if (ids.length < 2) return null; const l = pairUp(ids, metNow(), i => i === 'me' ? s.hp : s.bots[i].hp), mine = l.find(p => p[0] === 'me' || p[1] === 'me' && !p[2]);
    // the copy of the player's own board is not kept anywhere else: the odd one meets another player's
    l.forEach(p => { if (p[2] && p[1] === 'me') p[1] = TL.pick(ids.filter(i => i !== 'me' && i !== p[0])) ?? 'me'; });
    s.duo = { r: rid(), l }; return mine[0] === 'me' ? mine[1] : mine[0];
  }
  const ghostNow = () => { const s = S(), p = s.duo?.r === rid() && s.duo.l.find(x => x[0] === 'me'); return !!(p && p[2]); };
  const others = () => { const s = S(); if (s.duo?.r !== rid()) return null; const l = s.duo.l.filter(p => p[0] !== 'me' && (p[1] !== 'me' || p[2])), alive = s.bots.filter((b, i) => b.alive).length - (ghostNow() ? 0 : 1), ids = l.flatMap(p => p[2] ? [p[0]] : [p[0], p[1]]); // the pairs without the player
    return ids.length === alive && ids.every(i => s.bots[i]?.alive) ? { idx: [...l.filter(p => !p[2]).flatMap(p => [p[0], p[1]]), ...l.filter(p => p[2]).map(p => p[0])], ghost: l.find(p => p[2])?.[1] } : null; };
  function pveBoard() {
    const s = S(); const st = s.stage; const scuttle = effOf().type === 'pve-bonus' && /scuttle/i.test(encOf()?.id || '');
    const n = st === 1 ? s.round : 3 + Math.min(2, Math.floor(st / 3));
    const k = st === 1 ? 1 : Math.pow(st, 1.55);
    if (!scuttle) { // who stands where in Set 19, read off recorded games: [name, row from the back, column, share of the round's strength, range]
      const M = '미니언', C = '마법사 미니언', K = '돌거북', W = '어스름 늑대', R = '칼날부리';
      const line = st === 1 ? [[M, 2, 2, 1, 1], [M, 2, 4, 1, 1], [C, 1, 1, 1, 3], [C, 1, 4, 1, 3]].slice(0, n) : st === 2 ? [[K, 3, 0], [K, 1, 1], [K, 3, 5]] : st === 3 ? [[W, 0, 1], [W, 0, 2], [W, 0, 4], [W, 0, 5], [W, 2, 3]]
        : st === 4 ? [['큰 칼날부리', 0, 3, 2], [R, 1, 1], [R, 1, 4], [R, 2, 1], [R, 2, 5]] : [[st === 5 ? '드래곤' : st === 6 ? '장로 드래곤' : '협곡의 전령', 2, 3]];
      const sum = line.reduce((a, x) => a + (x[3] || 1), 0), total = st === 1 ? sum : n;
      return line.map(([name, r, c, w = 1, range = 1]) => { const f = w / sum * total; return { pos: (3 - r) * 7 + 6 - c, monster: { name, hp: Math.round((st === 1 ? 260 : 330) * k * f), ad: Math.round((st === 1 ? 22 : 30) * k * Math.pow(f, 0.8)), as: 0.7, armor: 20 + st * 5, mr: 20 + st * 5, range } }; });
    }
    const name = '바위 게', pos = [2, 4, 3, 1, 5, 9, 11];
    return Array.from({ length: n }, (_, i) => ({ pos: pos[i], monster: { name, hp: Math.round((st === 1 ? 260 : 330) * k), ad: Math.round((st === 1 ? 22 : 30) * k), as: 0.7, armor: 20 + st * 5, mr: 20 + st * 5, range: i % 2 && st === 1 ? 3 : 1 } }));
  }
  function filling() { // real TFT: at combat start, bench units fill empty board slots up to the level cap. → [[slot of the bench, unit, place]]
    const s = S(), used = new Set(s.board.map(u => u.pos)), most = maxTeamSlots(), out = []; let n = usedTeamSlots(s.board); const order = [3, 2, 4, 1, 5, 0, 6, 10, 9, 11, 8, 12, 7, 13, 24, 23, 25, 22, 26, 21, 27, 17, 16, 18, 15, 19, 14, 20];
    for (let i = 0; i < s.bench.length && n < most; i++) { const u = s.bench[i]; if (!u) continue; if (waits(u)) continue; if (n + slotCost(u) > most) continue; const pos = order.find(p => !used.has(p)); if (pos == null) break; used.add(pos); n += slotCost(u); out.push([i, u, pos]); }
    return out;
  }
  function autoFill() {
    const s = S(); filling().forEach(([i, u, pos]) => { s.bench[i] = null; u.pos = pos; s.board.push(u); if (u.champ === 'sona') s.bandPick = u.id; log(`자동 배치: ${TL.data.name(TL.data.champ(u.champ))} (전투 시작 시 빈 자리 채움 · ${slotCost(u)} 슬롯)`, 'sys'); }); seatExtra();
  }
  /* The running fight can be played out again with an item put on in the middle: same boards, same seed */
  let bout = null;
  function playOut(mine, theirs, opts) {
    bout = { r: rid(), mine: TL.clone(mine), theirs: TL.clone(theirs), opts, seed: TL.rand(2 ** 31), equips: [] }; const g = guess; guess = null;
    if (!g?.res || g.run !== TL.battle.run || g.sig !== JSON.stringify([mine, theirs, opts])) return replay(); bout.seed = g.seed; return g.res;
  }
  /* The player's next fight is worked out on a second thread (js/ahead.js) whenever the boards have stood still for a moment. It counts only if nothing changed until the fight begins */
  let guess = null, guessing = 0;
  function guessFight() {
    clearTimeout(guessing); guessing = setTimeout(() => {
      const s = S(), ob = s?.bots?.[s.nextOpp], type = s && E.roundType(s.stage, s.round); if (!s || s.phase !== 'planning' || s.combatMode !== 'battle' || !(type === 'pve' || type === 'pvp' && !mpOn() && ob?.alive) || !TL.ahead?.on) return;
      const seed = crypto.getRandomValues(new Uint32Array(1))[0] >>> 1; let a; const was = s.board, pick = s.bandPick; try { const add = filling(); if (add.length) { s.board = [...was, ...add.map(([, u, pos]) => ({ ...u, pos }))]; if (add.some(x => x[1].champ === 'sona')) s.bandPick = add.find(x => x[1].champ === 'sona')[1].id; } if (!s.board.length) return; a = TL.battle.seeded(seed, () => type === 'pve' ? [battleBoard(s.board), pveBoard(), { pBuffs: augBuffs(s.augments), pLevel: s.level, ...myBattleOpts() }] : [battleBoard(s.board), botBoard(ob), { pBuffs: augBuffs(s.augments), pLevel: s.level, eBuffs: augBuffs(ob.augs), eLevel: ob.level, ...myBattleOpts() }]); } catch (e) { return; } finally { s.board = was; s.bandPick = pick; }
      const sig = JSON.stringify(a); if (guess?.sig === sig) return; const g = guess = { sig, seed, run: TL.battle.run }; TL.ahead.ask(seed, ...a).then(res => { g.res = res; });
    }, 350);
  }
  const replay = () => TL.battle.seeded(bout.seed, () => TL.battle.run(TL.clone(bout.mine), TL.clone(bout.theirs), { ...bout.opts, equips: bout.equips }));
  /* → true when the fight on screen goes on with the item (or fx: a Record Contract). In multiplayer the host has the last word: it is told, works the fight out again and tells everybody (refit) */
  TL.itemGold = id => { const s = S(); return s ? (s.trk?.itemGold?.[id] || 0) + (s.pendingBattle?.got?.[id] || 0) : null; }; // the number in the item's own text
  function wearNow(u, was, fx) {
    const s = S(), pb = s.pendingBattle; if (s.phase !== 'combat' || !pb || !liveRes || !livePlayer || livePlayer.over()) return false; const p = pb.mp ? myPair() : null; if (pb.mp ? !p : !bout || bout.r !== rid()) return false;
    const f = liveRes.units.find(x => x.side === 'P' && x.startPos === u.pos && x.champ && !x.clone); if (!f || livePlayer.nodes[f.id]?.classList.contains('dead')) return false;
    const q = { t: +(livePlayer.time() + 0.05).toFixed(2), pos: u.pos, was, items: (u.items || []).slice(), ...(fx ? { fx } : {}) };
    if (p) { p.equips = [...(p.equips || []), { ...q, side: p.a === s.mp.seat ? 'P' : 'E' }]; TL.mp.send('host', { k: 'wear', r: rid(), seat: s.mp.seat, q }); return refit(p); }
    bout.equips.push(q); const res = replay(); fitted(res);
    if (pb.kind === 'pvp') Object.assign(pb, { mySurv: res.survivors.P, foeTrk: battleTrack(res, 'E') });
    Object.assign(pb, { winner: res.winner, surv: res.survivors.E, time: res.time });
    if (s.timer && s.timer.key === phaseDur()?.key) { const sec = phaseDur().sec; s.timer.at += (sec - s.timer.sec) * 1000; s.timer.sec = sec; }
    tellBout(); return true;
  }
  function fitted(res) { // the same fight with another ending takes over on the screen
    const from = livePlayer?.at() || 0; res.shown = true; liveRes = res; S().pendingBattle.trk = battleTrack(res, 'P');
    if (livePlayer && !livePlayer.swap(res)) { livePlayer.stop(); livePlayer = null; if (scoutTarget == null) playFight(from); else render(); } // it brings units that were not there: build the stage again at this moment
  }
  const myPair = () => { const s = S(); return duels?.r === rid() && duels.pairs.find(q => q.a === s.mp.seat || q.b === s.mp.seat && !q.ghost); };
  const pairRun = (p, rec) => { const at = x => duels.seats.find(y => y.seat === x), A = at(p.a), B = at(p.b); return [p.seed, A.board, B.board, { ...mpOpts(A, B), stage: duels.stage || S().stage, equips: p.equips || [], ...(rec ? {} : { record: false }) }]; };
  function refit(p) { p.seen = JSON.stringify(p.equips || []); /* what the fight on the screen counts in */ const s = S(), [seed, a, b, o] = pairRun(p, true), res = TL.battle.seeded(seed, () => TL.battle.run(TL.clone(a), TL.clone(b), TL.clone(o))); fitted(p.a === s.mp.seat ? res : TL.battle.flip(res)); return true; }
  /* Host: somebody has put something on. The pair's fight is worked out again from the same seed, and what it did to the two is done over */
  async function mpOnWear(m, from) {
    const s = S(), x = s.mp.seats.find(y => y.seat === m.seat), q = m.q; if (!x || x.pid !== from || !duels || duels.r !== m.r || !q || !Number.isFinite(q.t) || !Array.isArray(q.items) || !Array.isArray(q.was)) return;
    const D = duels, p = D.pairs.find(y => y.a === m.seat || y.b === m.seat && !y.ghost); if (!p || q.t >= p.time) return; const side = p.a === m.seat ? 'P' : 'E', mine = JSON.stringify({ ...q, side });
    const l = p.told = [...(p.told || []), { ...q, side }].sort((a, b) => a.t - b.t); if (!(p.equips || []).some(e => JSON.stringify(e) === mine)) p.equips = l.slice(); // the host's own is in the list already
    const [seed, a, b, o] = pairRun(p, false), res = await mpFight(seed, a, b, { ...o, equips: l }); if (S() !== s || !mpOn() || duels !== D || p.told !== l) return; // one more came in meanwhile: that run counts both
    const base = E.stageDamage(D.stage || s.stage), seats = [], fix = (seat, win, left) => { const y = D.seats.find(z => z.seat === seat), hp = y.hp + (y.dmg || 0), dmg = win ? 0 : base + Math.max(1, left); seats.push({ seat, win, dmg, hp: hp - dmg, alive: hp - dmg > 0 }); };
    fix(p.a, res.winner === 'P', res.survivors.E); if (!p.ghost) fix(p.b, res.winner === 'E', res.survivors.P);
    const time = res.time, end = Math.max(...D.pairs.map(y => y === p ? time : y.time), 5), left = Math.round(D.go - Date.now() + (end * 1000 + 4000) * ((TL.data.rules().timers || {}).combatScale ?? 1)); if (hostSched?.r === m.r) hostSched.cap = Date.now() + left + 6000;
    TL.mp.send('all', { k: 'refit', r: m.r, a: p.a, b: p.b, equips: l, winner: res.winner, sP: res.survivors.P, sE: res.survivors.E, time, seats, cms: left });
  }
  function mpOnRefit(m) {
    const s = S(); if (!duels || duels.r !== m.r || !Array.isArray(m.equips)) return; const p = duels.pairs.find(y => y.a === m.a && y.b === m.b); if (!p) return;
    Object.assign(p, { equips: m.equips, winner: m.winner, sP: m.sP, sE: m.sE, time: m.time }); const fix = l => (m.seats || []).forEach(x => { const y = l?.find(z => z.seat === x.seat); if (y) Object.assign(y, x); }); fix(duels.seats); if (s.mp.lastRes?.r === m.r && s.mp.lastRes.seats !== duels.seats) fix(s.mp.lastRes.seats); if (later && later.seats !== duels.seats) fix(later.seats);
    const pb = s.pendingBattle; if (s.phase === 'combat' && pb?.mp && pb.r === m.r) s.mp.clock = { key: rid() + '|cmb|pvp', at: Date.now() + m.cms }; if (later) { clearTimeout(laterT); laterT = setTimeout(lateSeats, Math.max(0, m.cms - 1200)); }
    if (p === myPair() && s.phase === 'combat' && pb?.mp && pb.r === m.r) {
      const P = p.a === s.mp.seat, sw = w => P ? w : ({ P: 'E', E: 'P' }[w] || w); Object.assign(pb, { winner: sw(m.winner), surv: P ? m.sE : m.sP, mySurv: P ? m.sP : m.sE, time: m.time }); if (p.seen !== JSON.stringify(p.equips)) refit(p); TL.save();
    } else if (scoutTarget != null) redraw();
  }
  const hostOf = pb => pb && pb.kind !== 'pve' && pb.away ? S().bots[pb.oppIndex ?? S().bots.findIndex(b => b.name === pb.oppName)] : null; // on whose field the player fights, unless on their own
  function playFight(from = 0) {
    const pb = S().pendingBattle || {}; livePlayer = TL.battle.play(TL.$('#sArena'), liveRes, { from, look: lookOf(hostOf(pb)), hold: pb.go && { go: pb.go, kind: pb.kind === 'pve' ? 'pve' : pb.away ? 'away' : 'home' }, near: TL.ingame.isPortrait(), speed: TL.data.rules().timers?.combatSpeed || 1, onFrame: f => { dropOrbs(f); dropGold(f); lookFrame(f); }, onMeter: n => { meterNow = n; paintMeter(); },
      onEnd: skip => { meterNow = null; paintMeter(); TL.$('#sFightCard')?.remove(); if (!skip) { settle(); damage(); } } });
  }
  /* The fight is over: the winner's tactician and whoever still stands strike the loser's tactician; the Health on screen falls with every hit */
  /* How this fight ends is known while it is still shown: a finisher that will be needed is put together meanwhile */
  function foreFinisher() {
    const s = S(), pb = s?.pendingBattle; if (!pb || !liveRes || pb.foreseen || pb.kind === 'pve' || !['P', 'E'].includes(pb.winner)) return; pb.foreseen = true; const won = pb.winner === 'P', opp = s.bots[pb.oppIndex ?? pb.opp]; if (!opp || won && pb.ghost) return;
    if (won ? opp.hp <= E.stageDamage(s.stage) + Math.max(1, pb.mySurv || 1) : s.hp <= pvpLossDamage(Math.max(1, pb.surv))) TL.finisher?.load(won ? TL.tactician.mine() : opp.tac);
  }
  /* The last fighter has fallen: gold and streak of the result are there at that very moment, some eight seconds before the round changes (the player's own Set 19 game, 410 s; BV1jEC7zKEqk 31.0 s), and a second later the tactician draws in all the gold that still lies about */
  function settle() {
    const s = S(), pb = s?.pendingBattle; if (!pb || pb.paid || s.phase !== 'combat') return; pb.paid = true; const own = () => scoutTarget == null && TL.$('.ig:not(.ig-scout)');
    if (pb.kind === 'pvp') { score(pb.winner === 'P'); if (pb.winner === 'P' && own()) TL.ingame.goldUp(); }
    TL.save(); setTimeout(render); setTimeout(() => { if (S() === s && s.pendingBattle === pb) { if (own()) TL.ingame.sweep(); takeCoins(own() && (o => pb.away && o.f !== pb.r)); } }, 1000); // what lies on a field that is not looked at comes in unseen
  }
  function showCut() { // the Health that the blows have left; again after every redraw, for it is only settled when the round changes
    const pb = S().pendingBattle; if (!pb?.cut || S().phase !== 'combat') return; const [i, v] = pb.cut, own = scoutTarget == null; paintHp(i == null ? '[data-scout-self]' : `[data-scout="${i}"]`, own ? i == null ? 'me' : 'op' : '-', v);
    const g = own && pb.fell && TL.$('.ig'); if (g) { g.classList.add('fallen'); if (pb.fell === 2 && !g.querySelector('.el')) g.insertAdjacentHTML('beforeend', TL.hud.elimination(0)); }
  }
  function takeCoins(which) { (S().orbs || []).filter(o => o.k === 'coin' && (!which || which(o))).forEach(o => openOrb(o.id)); }
  function score(win) {
    const s = S(), step = TL.augRules.streakStep(s.augments); // Quick Streaks: twice as much progress
    if (win) { s.streak = s.streak > 0 ? s.streak + step : step; s.lastResult = 'win'; s.stats.wins++; const g = TL.data.rules().pvpWinGold ?? 1; s.gold += g; s.stats.winGold += g; log(`전투 승리 +${g}G`, 'gold'); }
    else { s.streak = s.streak < 0 ? s.streak - step : -step; s.lastResult = 'loss'; s.stats.losses++; }
  }
  function damage() {
    const s = S(), pb = s.pendingBattle; if (!pb || !liveRes || pb.boomed || pb.winner === 'P' && pb.kind === 'pve' || !['P', 'E'].includes(pb.winner)) return; pb.boomed = true;
    const won = pb.winner === 'P', last = liveRes.frames[liveRes.frames.length - 1], U = Object.fromEntries(liveRes.units.map(u => [u.id, u])), at = last.u.filter(u => u[6] && U[u[0]]?.side === pb.winner).map(u => homeView().centre(u[1], u[2]));
    if (scoutTarget != null && !won) { scoutTarget = null; render(); } /* the player is called home for the blow */ const all = won ? E.stageDamage(s.stage) + Math.max(1, pb.mySurv || 1) : pb.kind === 'pve' ? E.stageDamage(s.stage) + pb.surv : pvpLossDamage(Math.max(1, pb.surv)), n = Math.min(at.length, Math.max(0, all - 1)), opp = pb.oppIndex ?? pb.opp, hp = won ? pb.ghost ? Infinity /* a copy loses nothing */ : s.bots[opp]?.hp : s.hp; pb.last = hp <= all; if (pb.last && s.timer) s.timer.at = Math.max(s.timer.at, Date.now() + (TL.finisher?.has(TL.ingame.TAC[won ? 'me' : 'op']?.tac) ? 12500 : 5200)); // the last hits, the fall, the grey field
    { const own = TL.tactician.lasts(TL.ingame.TAC[won ? 'me' : 'op']?.boom); if (own && s.timer) s.timer.at = Math.max(s.timer.at, Date.now() + own * 1000 + 2600); } // a boom of its own is seen to its end
   
    if (scoutTarget != null) return;
    TL.ingame.boom(won, at.slice(0, n), all - n, got => { const v = Math.max(0, hp - got); if (!Number.isFinite(v)) return; pb.cut = [won ? opp : null, v]; showCut(); if (!won && v === 0) { pb.fell = true; const g = TL.$('.ig'); if (g && !g.classList.contains('fallen')) { g.classList.add('fallen'); setTimeout(() => { if (S().phase === 'combat' && S().pendingBattle === pb) { pb.fell = 2; showCut(); } }, 1900); } } /* out: the field loses its colour, the shop is gone */ }, pb.last ? Math.max(1, hp) : 0);
  }
  /* ---------- loot orbs (tables and pictures: js/orbs.js) ---------- */
  function planDrops(res) { // which monster holds which orb; what a lost round left behind comes along (LoL Wiki)
    const s = S(), foes = res.units.filter(u => u.side === 'E'), T = trk(); if (!foes.length) return [];
    const list = roundOrbs().map(k => ({ k })); if (s.stage >= 5) list.forEach((d, i) => { d.at = TL.orbs.DRAGON[i][1]; });
    const extra = [...(T.orbsLeft || []), ...(effOf().type === 'pve-bonus' ? ['c'] : [])].map(k => ({ k })); T.orbsLeft = [];
    const order = TL.shuffle(foes); return [...list, ...extra].map((d, i) => ({ ...d, u: order[i % order.length].id }));
  }
  function roundOrbs() { const s = S(), k = rid(); if (s.orbRound?.r !== k) { s.orbPlan ||= {}; s.orbRound = { r: k, list: TL.orbs.round(s.stage, s.round, s.orbPlan) }; } return s.orbRound.list; } // the same for everyone
  function dropOrbs(f, last) {
    const pb = S().pendingBattle; if (!pb?.drops?.some(d => !d.done) || !liveRes) return; const U = Object.fromEntries(liveRes.units.map(u => [u.id, u]));
    pb.drops.forEach(d => { if (d.done) return; const x = f.u.find(y => y[0] === d.u); if (!x || (d.at ? x[3] / U[d.u].maxHp * 100 > d.at : x[6])) return; d.done = true; layOrbs([d.k], homeView().centre(x[1], x[2]), last); });
  }
  const homeView = () => TL.arena.view(false);
  /* Whose arena a field shows. An arena changes for good in the planning phase in which its owner has reached level 7 */
  const lookOf = b => { const s = S(), x = b || s; if (!x.dusk && (x.level || 1) >= 7 && s.phase === 'planning') x.dusk = true; return (b ? (b.arena ||= TL.arena.deal(b.seat + b.name)) : TL.arena.worn) + (x.dusk ? ':n' : ''); };
  /* Gold of an item or an ability: a coin jumps out of the champion the moment it is made and lies there until the tactician takes it. pb.laid: how much of the fight's gold has dropped */
  function dropGold(f) {
    const s = S(), pb = s.pendingBattle; if (!pb || !liveRes) return;
    f.e.forEach(e => { if (e[0] !== 'g' || liveRes.units.find(u => u.id === e[1])?.side !== 'P') return; const k = [f.t, e[1], f.e.indexOf(e)].join('|'); pb.coins ||= []; if (pb.coins.includes(k)) return; pb.coins.push(k); pb.laid = (pb.laid || 0) + e[2]; if (e[3]) (pb.got ||= {})[e[3]] = (pb.got[e[3]] || 0) + e[2];
      const x = f.u.find(y => y[0] === e[1]); s.orbs ||= []; layCoins(e[2], x ? homeView().centre(x[1], x[2]) : [2000, 2150], true); TL.save(); });
  }
  function layOrbs(kinds, from = [2000, 2150], still, wide) {
    const s = S(); s.orbs ||= []; kinds.forEach(k => { // they jump a little way off and do not lie on top of each other
      let at, n = 0; do { const a = Math.random() * 2 * Math.PI, r = wide ? 120 + Math.random() * 480 : 110 + Math.random() * 150 + n * 14, c = wide ? [1900, 1850] : from; at = [TL.clamp(c[0] + Math.cos(a) * r, 1220, 2780), TL.clamp(c[1] + Math.sin(a) * r, 1260, 2760)].map(Math.round); } while (++n < 20 && s.orbs.some(o => Math.hypot(o.at[0] - at[0], o.at[1] - at[1]) < 150));
      const o = { id: TL.uid('o'), ...(k.k ? k : { k }), at, stage: s.stage }; s.orbs.push(o); if (!still) TL.ingame.orbDrop(o, from);
    }); if (!still) TL.save();
  }
  const layLoot = (list, from) => layOrbs(list.map(x => ({ k: 't', in: [x] })), from, false, 1); // the orbs of a cashout
  function layCoins(gold, from, fight, most = 10) { // gold out of an orb: at most ten coins, a little way off towards the middle. They lie there, round after round, until the tactician walks over them
    const s = S(), n = Math.min(most, gold), dir = Math.atan2(2150 - from[1], 2000 - from[0]) + (Math.random() - .5) * (fight ? 3.6 : 1), off = fight ? 420 + Math.random() * 380 : n > 1 ? 330 : 190, mid = [from[0] + Math.cos(dir) * off, from[1] + Math.sin(dir) * off], far = n > 1 ? 70 + n * 8 : 0; if (most > 10) mid.splice(0, 2, 1950, 1900);
    for (let i = 0; i < n; i++) { const a = most > 10 ? i * 2.4 : i / n * 2 * Math.PI + dir, r = most > 10 ? 90 + 520 * Math.sqrt(i / n) : far * (i % 2 ? 1 : .55), o = { id: TL.uid('o'), k: 'coin', ...(s.phase === 'combat' ? { f: rid() } : {}) /* seen on the other's field, too */, g: Math.floor(gold / n) + (i < gold % n ? 1 : 0), at: [TL.clamp(mid[0] + Math.cos(a) * r, 1220, 2780), TL.clamp(mid[1] + Math.sin(a) * r, 1260, 2760)].map(Math.round) }; s.orbs.push(o); TL.ingame.orbDrop(o, from, fight && 1100); }
  }
  // Money Hungry: "picking up gold makes your Tactician larger" (client: ScalePerGoldFast .015 up to MaxScaleAddendFast .75, then ScalePerGoldSlow .01 up to MaxScaleAddendSlow 2)
  const hungry = () => S().augments.some(a => /^money-hungry/.test(a.id)), tacSize = () => { const g = hungry() && S().eaten || 0; return 1 + Math.min(.75, g * .015) + Math.min(1.25, Math.max(0, g - 50) * .01); };
  function openOrb(id) { // the tactician has reached it → true when it is gone
    const s = S(), o = (s.orbs || []).find(x => x.id === id); if (!o || s.phase === 'over') return false; const got = [], show = [];
    if (o.k === 'coin') { s.gold += o.g; if (hungry()) s.eaten = (s.eaten || 0) + o.g; s.orbs.splice(s.orbs.indexOf(o), 1); TL.save(); setTimeout(render); return [['gold', o.g]]; }
    o.in ||= TL.orbs.inside(o.k, o.stage); const left = [];
    o.in.forEach(([kind, a, n = 1]) => {
      if (kind === 'gold') { got.push(a + 'G'); layCoins(a, o.at); }
      else if (kind === 'component' || kind === 'item' || kind === 'radiant') { const it = kind === 'item' ? a : TL.pick(itemPool(kind)).id; if (s.augFlags?.buffet && TL.data.item(it)?.type === 'component') { got.push(gain(it)); return; } s.items.push(it); got.push(TL.data.itn(it)); show.push(['item', it]); }
      else if (kind === 'cons') { const k = a === 'remover' && s.cons.golden ? 'reforger' : a, had = s.cons[k] > 0; got.push(addCons(a, n)); show.push(['cons', k, had]); }
      else if (kind === 'anvil') for (let i = 0; i < n; i++) { if (benchFree() < 0) { left.push([kind, a, n - i]); break; } got.push(addAnvil(a)); show.push(['unit', addAnvil.last.id]); }
      else for (let i = 0; i < n; i++) { const c = benchFree() >= 0 && (kind === 'champ' ? TL.data.champ(a) : randChamp(a)), u = c && grantChamp(c.id); if (u) { got.push(TL.data.name(c)); show.push(['unit', u.id]); } else { left.push([kind, a, n - i]); break; } }
    });
    const c = TL.orbs.colour(o.k); if (got.length) log(`전리품 구슬(${{ silver: '은색', blue: '파란색', gold: '금색', prismatic: '프리즘', td: 'True Damage' }[c]}): ${got.join(', ')}`, 'item');
    if (left.length) { o.in = left; TL.toast('대기석이 가득 차서 구슬 속 보상을 받을 수 없어.'); } else { s.orbs.splice(s.orbs.indexOf(o), 1); augFire('orb'); }
    merge(); TL.save(); setTimeout(render); return left.length ? false : show;
  }
  function startBattle() {
    const s = S(); const type = E.roundType(s.stage, s.round);
    if (type === 'pve') {
      const res = playOut(battleBoard(s.board), pveBoard(), { pBuffs: augBuffs(s.augments), pLevel: s.level, ...myBattleOpts() });
      liveRes = res; livePlayer = null;
      s.pendingBattle = { kind: 'pve', r: rid(), winner: res.winner, surv: res.survivors.E, time: res.time, oppName: res.units.find(u => u.side === 'E')?.name || 'PvE', trk: battleTrack(res, 'P'), drops: planDrops(res) };
    } else {
      const away = goesAway();
      if (s.nextOpp == null || !s.bots[s.nextOpp]?.alive) s.nextOpp = pickOpp();
      const oi = s.nextOpp; const ob = s.bots[oi]; const eb = botBoard(ob);
      const res = playOut(battleBoard(s.board), eb, { pBuffs: augBuffs(s.augments), pLevel: s.level, eBuffs: augBuffs(ob.augs), eLevel: ob.level, ...myBattleOpts() });
      liveRes = res; livePlayer = null;
      const me = power(s.board, TRS(s.board)), op = power(eb, TRS(eb));
      s.pendingBattle = { kind: 'pvp', away, r: rid(), winner: res.winner, surv: res.survivors.E, mySurv: res.survivors.P, time: res.time, ghost: ghostNow(), opp: oi, oppName: ob.name + (ghostNow() ? ' (유령 보드)' : ''), deck: `Lv${ob.level} · ${(ob.board || []).length}명`, me: me.p, op: op.p, trk: battleTrack(res, 'P'), foeTrk: battleTrack(res, 'E') };
    }
    s.pendingBattle.go = Date.now() + TL.data.shift * 1000; s.phase = 'combat'; if (type === 'pve') tellBout(); TL.tour.fielded(s); TL.save(); render();
  }
  // One of the two players of a fight goes to the other's field; which one is a coin toss, known before planning ends
  const goesAway = () => { const s = S(), r = rid(); if (ghostNow()) return false; /* a copy comes to the player */ if (s.awayRoll?.r !== r) s.awayRoll = { r, v: Math.random() < .5 }; return s.awayRoll.v; };
  function finishBattle() {
    const s = S(); const pb = s.pendingBattle; if (!pb || s.phase !== 'combat') return;
    if (pb.drops) { if (liveRes) dropOrbs(liveRes.frames[liveRes.frames.length - 1], true); const rest = pb.drops.filter(d => !d.done).map(d => d.k); if (pb.winner === 'P') layOrbs(rest, undefined, true); else trk().orbsLeft = rest; }
    takeCoins(); if (pb.away) wasStage = true; // back home through the portal
    if (liveRes) TL.tour.note(liveRes.units); lastFight = liveRes && { res: liveRes, pb }; meterOpen = !!TL.state.settings.recapAfter; meterNow = null; // planning starts with the list of players
    s.pendingBattle = null; s.phase = 'planning'; liveRes = null; bout = null; if (livePlayer) { livePlayer.stop(); livePlayer = null; }
    if (pb.trk) pb.trk.laid = pb.laid; applyTrack(pb, pb.winner === 'P', pb.kind !== 'pve');
    if (pb.kind === 'pve') {
      lootPvE(); s.history.push({ r: pb.r, type: 'pve', result: pb.winner === 'P' ? 'pve' : 'pve-loss' });
      if (pb.winner !== 'P') { const dmg = E.stageDamage(s.stage) + pb.surv; s.hp -= dmg; s.stats.damage += dmg; log(`PvE 패배 −${dmg} (몬스터 ${pb.surv}마리 생존 · PvE 패배 피해는 훈련 모델)`, 'loss'); }
      else log(`PvE 승리 (${pb.time}s)`, 'sys');
      combatTick(); return endRound();
    }
    const win = pb.winner === 'P';
    if (pb.mp && s.mp && s.mp.lastRes) { mpApplySeats(s.mp.lastRes); s.mp.lastRes = null; }
    const opponentBot = s.bots[pb.opp];
    if (opponentBot && !pb.ghost) botCombatProgress(opponentBot, pb.foeTrk, { win: pb.winner === 'E', foe: 'me', hit: Math.max(1, pb.surv) });
    if (!pb.mp) meet(metNow(), s.duo?.r === rid() ? s.duo.l : [['me', pb.opp, false]]);
    resolvePvp(win, win ? 0 : Math.max(1, pb.surv), { me: pb.me, opp: pb.op, pWin: 1 / (1 + Math.exp(-(pb.me / Math.max(0.1, pb.op) - 1) * 6)), oppIdx: pb.opp, oppName: pb.oppName, mySurv: pb.mySurv, draw: pb.winner === 'draw', battle: true, paid: pb.paid, mp: !!pb.mp, ghost: !!pb.ghost }); if (S() === s && s.duo?.r === pb.r) s.duo = null;
  }
  function lootPvE() { // the orbs lie on the field; the remover comes with every PvE round (Riot, patch 14.23)
    const C = TL.data.rules().consumables || {}; if (C.pveRemover) log(`PvE 보상: ${addCons('remover', C.pveRemover)}`, 'item');
    botsLoot();
  }
  function power(board, traitsList) {
    let p = 0; board.forEach(u => { const c = TL.data.champ(u.champ); if (!c) return; const done = (u.items || []).filter(i => TL.data.item(i)?.type !== 'component').length, cmp = (u.items || []).length - done; p += (COSTW[c.cost] || 1) * (STARW[u.star] || 1) * (1 + 0.12 * done + 0.04 * cmp); });
    const tb = TL.sum(traitsList.filter(t => t.active >= 0).map(t => t.trait?.type === 'unique' ? 0.04 : Math.min(0.24, 0.06 * (t.active + 1))));
    return { p: p * (1 + tb), base: p, tb };
  }
  function typicalOpp(stage, round) {
    const st = Math.min(stage, 7), k = `${stage}-${round}`;
    const lv = stage <= 1 ? 2 : stage === 2 ? (round >= 5 ? 5 : 4) : stage === 3 ? (round >= 5 ? 7 : round >= 2 ? 6 : 5) : stage === 4 ? (round >= 2 ? 8 : 7) : stage === 5 ? (round >= 5 ? 9 : 8) : 9;
    const cost = { 1: 1, 2: 1.5, 3: 2.1, 4: 2.8, 5: 3.3, 6: 3.7, 7: 4 }[st], star = { 1: 1, 2: 1.25, 3: 1.5, 4: 1.7, 5: 1.9, 6: 2.0, 7: 2.2 }[st], items = { 1: 0, 2: 0.3, 3: 0.6, 4: 0.9, 5: 1.1, 6: 1.3, 7: 1.4 }[st];
    const cw = COSTW[Math.floor(cost)] + (COSTW[Math.ceil(cost)] - COSTW[Math.floor(cost)]) * (cost - Math.floor(cost));
    const sw = STARW[Math.floor(star)] + ((STARW[Math.ceil(star)] || 3.2) - STARW[Math.floor(star)]) * (star - Math.floor(star));
    return { p: lv * cw * sw * (1 + 0.12 * items) * (1 + 0.2 + 0.03 * st), units: lv, key: k };
  }
  function fight() {
    const s = S(); if (s.phase !== 'planning') return;
    const type = E.roundType(s.stage, s.round);
    if (usedTeamSlots(s.board) > maxTeamSlots()) return TL.toast('팀 슬롯 초과 상태로는 전투를 시작할 수 없어.', 'err');
    if (mpOn() && type === 'pvp') { autoFill(); if (usedTeamSlots(s.board) > maxTeamSlots()) return; return mpReady(); }
    if (s.combatMode === 'battle' && (type === 'pve' || type === 'pvp') && window.TL.battle) { autoFill(); return startBattle(); }
    if (type === 'pve') { layOrbs([...roundOrbs(), ...(trk().orbsLeft || []), ...(effOf().type === 'pve-bonus' ? ['c'] : [])], undefined, true); trk().orbsLeft = []; lootPvE(); s.history.push({ r: rid(), type: 'pve', result: 'pve' }); log('PvE 라운드 승리 처리(연속 기록 유지)', 'sys'); combatTick(); return endRound(); }
    if (type === 'pvp') {
      const tr = TRS(s.board); const me = power(s.board, tr); const typ = typicalOpp(s.stage, s.round);
      const mult = TL.clamp(1 + (Math.random() + Math.random() + Math.random() - 1.5) * 0.25, 0.7, 1.35); const opp = typ.p * mult;
      const pWin = 1 / (1 + Math.exp(-(me.p / opp - 1) * 6));
      if (s.combatMode === 'manual') return manualResult(me, opp, pWin, typ.units);
      const win = Math.random() < pWin; const surv = win ? 0 : Math.max(1, Math.min(typ.units, Math.round(typ.units * TL.clamp(0.25 + 0.6 * (1 - me.p / opp) + Math.random() * 0.2, 0.1, 1))));
      resolvePvp(win, surv, { me: me.p, opp, pWin });
    }
  }
  function manualResult(me, opp, pWin, oppUnits) {
    TL.modal(`${rid()} 전투 결과 입력 (수동 모드)`, `<p class="small">실제 게임/스크림의 결과를 재현하거나, 모델 추정치를 참고해 직접 결정해.</p><div class="notice purple tiny">훈련용 추정: 내 전투력 ${me.p.toFixed(1)} vs 상대 ${opp.toFixed(1)} → 승리 확률 약 ${(pWin * 100).toFixed(0)}%</div>
      <div class="row" style="margin-top:8px"><label>패배 시 상대 생존 유닛 수</label><input type="number" id="mSurv" min="1" max="12" value="${Math.max(1, Math.round(oppUnits / 2))}" style="width:70px"/></div>`,
    { buttons: [{ label: '승리', cls: 'primary', onClick: () => resolvePvp(true, 0, { me: me.p, opp, pWin }) }, { label: '패배', cls: 'danger', onClick: () => resolvePvp(false, TL.clamp(+TL.$('#mSurv').value || 1, 1, 12), { me: me.p, opp, pWin }) }] });
  }
  function resolvePvp(win, surv, info) {
    const s = S();
    let dmg = 0; if (!info.paid) score(win); // paid the moment the fight is decided, so it already counts for interest
    if (win) { if (fielding('xayah')) trk().xayahPlayerDmg += E.stageDamage(s.stage) + Math.max(1, info.mySurv || 1); }
    else { dmg = pvpLossDamage(surv); s.hp -= dmg; s.stats.damage += dmg; }
    const oppIndex = Number.isInteger(info.oppIdx) ? info.oppIdx : Number.isInteger(s.nextOpp) ? s.nextOpp : null;
    const oppHpBefore = Number.isFinite(Number(info.oppHp)) ? Number(info.oppHp) : (oppIndex != null ? Number(s.bots[oppIndex]?.hp) : NaN);
    const oppName = info.oppName || (oppIndex != null ? s.bots[oppIndex]?.name : null);
    s.history.push({ r: rid(), type: 'pvp', result: win ? 'win' : 'loss', dmg, me: +(+info.me || 0).toFixed(1), opp: +(+info.opp || 0).toFixed(1), p: +(+info.pWin || 0).toFixed(2), gold: s.gold, level: s.level, hp: s.hp, vs: oppName || null, oppIndex, battle: !!info.battle });
    if (win || info.draw) s.stats.hit = (s.stats.hit || 0) + E.stageDamage(s.stage) + Math.max(1, info.mySurv || 1); // damage to players, for the match history
    const vs = info.oppName ? ` vs ${info.oppName}` : '';
    const crownDamageNote = !win && Number(s.augFlags?.playerDamageMult) > 1 ? ` · 저주받은 왕관 ×${s.augFlags.playerDamageMult}` : '';
    if (s.augFlags?.noScoutNoPivot) {
      s.board.forEach(u => { u.noScoutLocked = true; u.noScoutStacks = Math.max(0, Number(u.noScoutStacks) || 0) + 1; });
      log('NO SCOUT NO PIVOT: 전투 참가 챔피언 고정 · 영구 능력치 +1% (체력/공격력/주문력)', 'aug');
    }
    log(win ? `PvP 승리${vs}${info.battle ? '' : ` (추정 승률 ${(info.pWin * 100).toFixed(0)}%)`} · ${s.streak}연승` : `PvP ${info.draw ? '무승부(양측 패배)' : '패배'}${vs} −${dmg} (기본 ${E.stageDamage(s.stage)} + 생존 ${surv}${crownDamageNote}) · ${-s.streak}연패 · 체력 ${s.hp}`, win ? 'win' : 'loss');
    if (info.oppIdx != null && !info.mp && !info.ghost) { const ob = s.bots[info.oppIdx]; if (ob) { botResult(ob, !win && !info.draw); if (!win) ob.hit = (ob.hit || 0) + dmg; } if (ob && ob.alive && (win || info.draw)) { const d2 = E.stageDamage(s.stage) + Math.max(1, info.mySurv || 1); ob.hp -= d2; log(`${ob.name} −${d2}`, 'sys'); if (ob.hp <= 0) botOut(ob); } }
    fireAug('pcombat'); fireAug(win ? 'win' : 'loss', { oppHadMoreHealth: win && Number.isFinite(oppHpBefore) && oppHpBefore > s.hp });
    if (!info.mp) botsCombat(info.ghost ? null : info.oppIdx);
    beatDropCheck(); combatTick();
    endRound();
  }
  /* The other players' fights are worked out while the player plans, one at a time when the page has nothing to do; worked out all at once when the player's own fight ended,
     they held the picture up at that moment. Used only if nobody's board, level or augments changed since */
  let ahead = null;
  const duelOf = (a, b) => { const s = S(), A = botBoard(a), B = botBoard(b); const o = { stage: s.stage, collab: s.collab || [], record: false, pBuffs: augBuffs(a.augs), pLevel: a.level, eBuffs: augBuffs(b.augs), eLevel: b.level }; return { args: [A, B, o], sig: JSON.stringify([s.stage, s.round, s.collab || [], A, a.augs || [], a.level, B, b.augs || [], b.level]), run: () => TL.battle.run(A, B, o) }; };
  function foresee() {
    const s = S(), skip = ghostNow() ? null : s.nextOpp, set = others(); ahead = null; if (mpOn() || s.phase !== 'planning' || s.nextOpp == null || E.roundType(s.stage, s.round) !== 'pvp' || !window.TL.battle || !decks().length) return;
    const own = {}, me = ahead = { s, r: rid(), skip }, die = () => crypto.getRandomValues(new Uint32Array(1))[0] >>> 1; // its own dice: a seeded game is not disturbed
    if (set) Object.assign(me, set); else TL.battle.seeded(die(), () => { me.idx = TL.shuffle(s.bots.map((b, i) => i).filter(i => s.bots[i].alive && i !== skip)); const last = me.idx[me.idx.length - 1]; if (me.idx.length % 2) me.ghost = TL.pick(s.bots.map((x, i) => i).filter(i => i !== last && s.bots[i].alive)) ?? last; }); me.fights = {};
    // On the second thread at once, also while the player's own fight runs already. Waiting for an idle moment, a slow device never got to it and did all of them when the fight ended
    const calm = f => TL.ahead?.on ? setTimeout(f, 60) : window.requestIdleCallback ? requestIdleCallback(f, { timeout: 4000 }) : setTimeout(f, 200);
    const go = k => calm(() => { if (ahead !== me || S() !== s || rid() !== me.r || !(s.phase === 'planning' || s.phase === 'combat' && TL.ahead?.on) || k >= me.idx.length) return; const f = duelOf(s.bots[me.idx[k]], s.bots[me.idx[k + 1] ?? me.ghost]); const seed = die(), put = res => { me.fights[k] = { sig: f.sig, seed, res: res || TL.battle.seeded(seed, f.run) }; go(k + 2); }; if (TL.ahead?.on) TL.ahead.ask(seed, ...f.args).then(put); else put(); });
    setTimeout(() => go(0), 1500); // after the redraw of the new round
  }
  function botsCombat(skip) {
    const s = S(), set = others(), pre = ahead && ahead.s === s && ahead.r === rid() && ahead.skip === skip && ahead.idx.length === s.bots.filter((b, i) => b.alive && i !== skip).length && ahead.idx.every(i => s.bots[i].alive) ? ahead : null; ahead = null;
    const hurt = (b, n, by) => { const d = E.stageDamage(s.stage) + Math.max(1, n); botResult(b, false); b.hp -= d; if (by) by.hit = (by.hit || 0) + d; if (b.hp <= 0 && b.alive) botOut(b); };
    const idx = pre ? pre.idx : set ? set.idx : TL.shuffle(s.bots.map((b, i) => i).filter(i => s.bots[i].alive && i !== skip));
    if (!window.TL.battle || !decks().length) { idx.forEach(i => { if (Math.random() < 0.5) hurt(s.bots[i], 1 + TL.rand(Math.min(9, 2 + s.stage))); }); return; }
    for (let k = 0; k < idx.length; k += 2) {
      const a = s.bots[idx[k]], bi = idx[k + 1];
      const copy = (pre || set)?.ghost, b = bi != null ? s.bots[bi] : s.bots[copy]?.alive ? s.bots[copy] : s.bots[TL.pick(s.bots.map((x, i) => i).filter(i => i !== idx[k] && s.bots[i].alive)) ?? idx[k]]; // odd → ghost board
      const f = duelOf(a, b), was = pre?.fights[k], r = was?.sig === f.sig ? was.res : f.run();
      if (r.winner !== 'P') hurt(a, r.survivors.E, bi != null && b); else botResult(a, true);
      botCombatProgress(a, battleTrack(r, 'P'), { win: r.winner === 'P', foe: s.bots.indexOf(b), hit: r.survivors.P });
      if (bi != null) {
        if (r.winner !== 'E') hurt(b, r.survivors.P, a); else botResult(b, true);
        botCombatProgress(b, battleTrack(r, 'E'), { win: r.winner === 'E', foe: s.bots.indexOf(a), hit: r.survivors.E });
      }
    }
  }
  function botOut(b) { const s = S(); b.last = TL.clone(b.board || []); b.alive = false; b.hp = 0; b.out = rid(); b.units.forEach(u => { s.pool[u.champ] = (s.pool[u.champ] || 0) + E.copies(u.star); }); b.units = []; b.board = []; log(`${b.name} 탈락 (보유 챔피언 풀에 반환)`, 'sys'); }
  /* An opponent's record player: A-Side, how many its members took down is reckoned (3 in a won fight, 1 in a lost one). It cashes out when the next step is out of reach or its Health is low */
  function botBling(b, win) {
    const t = b.units && TRS(botBoard(b)).find(x => x.name === 'True Damage' && x.active >= 0); if (!t) return; const i = Math.min(2, t.active);
    b.bling = (b.bling || 0) + [2, 4, 10][i] * (win ? 3 : 1) + (win ? [15, 20, 30][i] : 0); b.tdN = (b.tdN || 0) + 1; if (b.tdN % (tdRules().every || 4)) return;
    const next = tdRules().levels.find(x => x > b.bling); if (b.hp > 35 && S().stage < 6 && next && next - b.bling <= 4 * (b.streak > 0 ? [18, 28, 50][i] : 12)) return;
    const [gold, orbs] = tdLoot(b.bling); b.bling = 0; botGrants(b, [{ k: 'gold', n: gold }, ...orbs.map(([k, a, n = 1]) => k === 'item' ? { k, id: a } : k === 'champ' ? { k, id: a } : k === 'anvil' ? { k: 'choice', pool: a, n } : { k, type: a, n })]);
  }
  function botResult(b, win) {
    if (!b) return; if (!b.mirror && b.alive) botBling(b, win);
    const step = TL.augRules.streakStep(b.augs); b.streak = win ? (b.streak > 0 ? b.streak + step : step) : (b.streak < 0 ? b.streak - step : -step);
    b.lastResult = win ? 'win' : 'loss'; if (win) b.gold += TL.data.rules().pvpWinGold ?? 1;
    if (b.level >= 8) {
      if (win) { b.rakanLossStreak = 0; b.rakanWinStreak = (b.rakanWinStreak || 0) + 1; if (b.rakanWinStreak >= 4) b.rakanWinDone = true; }
      else { b.rakanWinStreak = 0; b.rakanLossStreak = (b.rakanLossStreak || 0) + 1; if (b.rakanLossStreak >= 3) b.rakanLossDone = true; }
    } else { b.rakanWinStreak = 0; b.rakanLossStreak = 0; }
    if (b.augTrig && !b.mirror) { botFire(b, 'pcombat'); botFire(b, win ? 'win' : 'loss'); }
    botUnlockCheck(b, true);
  }
  function releaseBot() { const s = S(); Object.keys(s.botsHeld || {}).forEach(id => { s.pool[id] = (s.pool[id] || 0) + s.botsHeld[id]; s.botsHeld[id] = 0; }); }
  function botsTick() {
    // contest scenario only: extra players stacking a chosen champion (other bots now play with the real shared pool)
    const s = S(); s.botsHeld = s.botsHeld || {}; const ct = s.contest;
    Object.keys(s.botsHeld).forEach(id => { if (id !== ct.champ) { s.pool[id] = (s.pool[id] || 0) + s.botsHeld[id]; delete s.botsHeld[id]; } });
    if (ct.champ && ct.players > 0) { const want = Math.min(ct.players * 3, (E.poolSize(TL.data.champ(ct.champ)?.cost) || 0) - 1); while ((s.botsHeld[ct.champ] || 0) < want && (s.pool[ct.champ] || 0) > 0) { s.pool[ct.champ]--; s.botsHeld[ct.champ] = (s.botsHeld[ct.champ] || 0) + 1; } }
  }
  function endRound() {
    const s = S(); const R = TL.data.rules(); const type = E.roundType(s.stage, s.round);
    if (s.hp <= 0) return gameOver();
    if (type === 'pvp' || type === 'pve') checkUnlocks(true);
    if (type !== 'carousel' || R.carouselGivesXp) { if (!(s.stage === 1 && s.round === 1)) { addXp(R.passiveXpPerRound ?? 2); s.bots.forEach(b => { if (b.alive && b.level != null && !b.mirror) botXp(b, R.passiveXpPerRound ?? 2); }); } }
    nextRound();
  }
  function nextRound() {
    const s = S(); const R = TL.data.rules();
    if (mpOn() && !mpAdvancing) { // lockstep: the round ends for everyone on the host's clock
      if (s.mp.awaitNext !== rid()) { s.mp.awaitNext = rid(); TL.mp.send('host', { k: 'done', r: rid(), seat: s.mp.seat }); }
      s.phase = 'mpnext'; sel = null; TL.save(); render(); return;
    }
    if (s.bots.every(b => !b.alive)) return gameOver();
    s.prevRid = rid(); s.round++; if (s.round > E.roundsInStage(s.stage)) { s.stage++; s.round = 1; }
    s.phase = 'planning'; merge(); // what was bought during the fight joins the copies on the field at once, also before a carousel
    botsTick(false);
    const type = E.roundType(s.stage, s.round);
    if (type === 'carousel') { if (R.carouselGivesIncome) income(); s.phase = 'carousel'; scoutTarget = null; away = null; /* everyone goes to the carousel */ genCarousel(); log(`${rid()} 공동 선택`, 'sys'); fireAug('carousel'); s.stats.goldStarts.push({ r: rid(), g: s.gold }); }
    else startPlanning(false);
    if (E.roundType(s.stage, s.round) === 'pvp') s.nextOpp = mpOn() ? null : pickOpp();
    if (mpOn() && s.mp.host) mpHostPhase();
    sel = null; TL.save(); render(); foresee();
  }
  function gameOver() {
    const s = S(); const alive = s.bots.filter(b => b.alive).length; s.placement = s.hp > 0 ? 1 : alive + 1; s.phase = 'over'; sel = null; s.hp = Math.max(0, s.hp);
    if (s.rankedSession && TL.views.ranked && TL.views.ranked.recordResult) TL.views.ranked.recordResult(s);
    if (s.online) TL.online?.done(s);
    TL.tour.finish(s); TL.history.note(s, standings());
    log(`게임 종료 — ${s.placement}위`, 'sys');
    const tr = TRS(s.board).filter(t => t.active >= 0).slice(0, 4).map(t => `${t.ko} ${t.count}`);
    TL.state.simHistory.unshift({ id: s.id, date: new Date().toISOString(), placement: s.placement, end: rid(), level: s.level, hp: s.hp, traits: tr, augments: s.augments.map(a => a.name), stats: s.stats, levelLog: s.levelLog, decisions: s.decisions, dataVersion: s.dataVersion, mode: s.combatMode });
    TL.state.simHistory = TL.state.simHistory.slice(0, 100);
    if (mpOn() && !s.mp.host) TL.mp.send('host', { k: 'out', seat: s.mp.seat, ...(s.mp.quit ? { quit: 1 } : {}) });
    if (s.trk?.beast?.ate) devour(() => { if (S() === s) render(); });
    TL.save(); render();
    if (mpOn() && s.mp.host && s.bots.some(b => b.alive && b.human && !s.mp.gone[b.seat])) { s.mp.spec = true; log('탈락했지만 호스트라서 관전하며 로비(AI·전투 계산)를 계속 진행해. 창을 닫지 마.', 'sys'); if (!hostSched) mpHostTick(); }
  }

  /* ---------- multiplayer (transport: js/mp.js · relay: server/relay.mjs) ----------
     Host-authoritative PvP: every human sends its board at fight time (ready barrier). When all connected humans are
     ready, the host pairs all alive seats (odd → ghost board, recent opponents avoided), runs every battle with a
     shared seed and broadcasts hp / boards / holdings. Each client replays its own battle with the same seed (same
     app version → same battle) and applies the host's numbers. AI seats are real bots that run only on the host;
     other clients see them (and remote humans) as mirror seats. PvE, carousel, augments, encounter and shop stay
     local; the shared pool subtracts every other seat's holdings. */
  let mpBuf = {};
  const mpOn = () => !!(S() && S().mp && !S().mp.ended);
  const holdOf = list => { const h = {}; (list || []).forEach(u => { if (u && u.champ) h[u.champ] = (h[u.champ] || 0) + E.copies(u.star); }); return h; };
  const cleanBoard = b => (b || []).map(u => ({ champ: u.champ, star: u.star, items: (u.items || []).slice(), pos: u.pos, ...(u.fx && Object.keys(u.fx).length ? { fx: u.fx } : {}) }));
  function mpHostStart(o = {}) {
    const M = TL.mp.state; if (!TL.mp.isHost()) return;
    const all = TL.data.encounters();
    const enc = (o.enc && o.enc !== 'random' && all.find(e => e.id === o.enc)) || (all.length ? weighted(all, e => e.odds) : null);
    const humans = M.members.slice(0, 8), tacs = TL.tactician.deal(8);
    const seats = Array.from({ length: 8 }, (_, i) => (i < humans.length ? { seat: i, kind: 'human', pid: humans[i].id, name: humans[i].name, tac: humans[i].tac, arena: humans[i].arena, boom: humans[i].boom, gate: humans[i].gate } : { seat: i, kind: 'ai', tac: tacs[i], ...TL.tactician.dealLook(), name: 'AI ' + BOT_NAMES[i - humans.length].slice(-1) }));
    TL.mp.lock();
    TL.mp.send('all', { k: 'start', seats, enc: enc?.id || 'random', augPlan: augPlan(enc), collab: pickCollab(), host: M.id, room: M.room });
  }
  function mpStart(m) {
    const M = TL.mp.state; const me = (m.seats || []).find(x => x.pid === M.id); if (!me) return;
    mpBuf = {}; clearLive();
    newGame({ combatMode: 'battle', encounter: m.enc, collab: Array.isArray(m.collab) ? m.collab : undefined });
    const s = S(); const host = M.id === m.host;
    if (Array.isArray(m.augPlan)) s.augPlan = m.augPlan.slice(); // the whole lobby shares the augment tier order
    const spare = s.bots.slice();
    s.bots = m.seats.filter(x => x.seat !== me.seat).map(x => {
      if (host && x.kind === 'ai') { const b = spare.shift(); b.name = x.name; b.tac = x.tac; b.seat = x.seat; delete b.arena; return b; }
      return { name: x.name, tac: x.tac, arena: TL.arena.ARENAS[x.arena] ? x.arena : undefined, boom: TL.tactician.BOOMID.test(x.boom) ? x.boom : undefined, gate: TL.tactician.gateOf(x.gate) || undefined, seat: x.seat, hp: 100, alive: true, mirror: true, human: x.kind === 'human', gold: 0, level: 1, xp: 0, streak: 0, lastResult: null, units: [], items: [], board: [], augs: [], deck: null };
    });
    spare.forEach(b => (b.units || []).forEach(u => { s.pool[u.champ] = (s.pool[u.champ] || 0) + E.copies(u.star); }));
    s.mp = { room: m.room, seat: me.seat, name: me.name, host, hostPid: m.host, seats: m.seats, held: {}, recent: {}, gone: {}, last: {}, wait: null };
    log(`멀티플레이 시작 — 방 ${m.room} · 사람 ${m.seats.filter(x => x.kind === 'human').length}명 + AI ${m.seats.filter(x => x.kind === 'ai').length}명${host ? ' · 내가 호스트(모든 PvP 전투 계산)' : ''}`, 'sys');
    TL.save();
    if (TL.go && !TL.$('#view-sim')?.offsetParent) TL.go('sim'); else render();
    if (host) mpHostPhase();
  }
  function mpHeld(seat, h) { // shared pool: other seats' holdings are not in my pool
    const s = S(); const old = s.mp.held[seat] || {};
    new Set([...Object.keys(old), ...Object.keys(h || {})]).forEach(c => { s.pool[c] = Math.max(0, (s.pool[c] || 0) + (old[c] || 0) - ((h || {})[c] || 0)); });
    s.mp.held[seat] = { ...(h || {}) };
  }
  function mpReady() {
    const s = S(); s.phase = 'mpwait';
    const ok = TL.mp.send('host', { k: 'ready', r: rid(), seat: s.mp.seat, board: cleanBoard(battleBoard(s.board)), level: s.level, augs: augIds(s.augments), hp: s.hp, held: holdOf(units()), tr: myTr() });
    if (!ok) TL.toast('서버 연결이 끊겼어 — 아래 버튼으로 로컬 AI 게임으로 계속할 수 있어.', 'err');
    TL.save(); render();
  }
  function mpOnReady(m, from) {
    const s = S(); const seat = s.mp.seats.find(x => x.seat === m.seat); if (!seat || seat.pid !== from) return;
    (mpBuf[m.r] = mpBuf[m.r] || {})[m.seat] = m; if (!mpFirstReady[m.r]) mpFirstReady[m.r] = Date.now(); s.mp.last[m.seat] = { board: m.board, level: m.level, augs: m.augs, held: m.held };
    mpTryResolve();
  }
  function mpSeatList(buf) {
    const s = S();
    return s.mp.seats.map(x => {
      if (x.seat === s.mp.seat) return { seat: x.seat, kind: x.kind, name: x.name, alive: s.hp > 0, hp: s.hp, board: buf[x.seat] ? buf[x.seat].board : cleanBoard(battleBoard(s.board)), level: s.level, augs: augIds(s.augments), held: holdOf(units()), tr: myTr() };
      const b = s.bots.find(y => y.seat === x.seat) || {};
      if (x.kind === 'ai' && !b.mirror) return { seat: x.seat, kind: x.kind, name: x.name, alive: !!b.alive, hp: b.hp, board: b.alive ? cleanBoard(botBoard(b)) : [], level: b.level, augs: augIds(b.augs), held: holdOf(b.units) };
      const l = b.live, p = buf[x.seat] || (l ? { ...s.mp.last[x.seat], board: cleanBoard(l.board), level: b.level, augs: b.augs } : s.mp.last[x.seat]) || {};
      return { seat: x.seat, kind: x.kind, name: x.name, alive: !!b.alive && (buf[x.seat] ? p.hp > 0 : true), hp: buf[x.seat] && p.hp != null ? p.hp : b.hp, board: p.board || b.board || [], level: p.level || b.level || 1, augs: p.augs || b.augs || [], held: p.held || s.mp.held[x.seat] || {}, tr: p.tr || null };
    });
  }
  /* The host works all fights of the lobby out on the second thread (js/ahead.js); on the page itself, one after the other, they held its picture up for a second or more, and with it everybody's messages.
     Whoever plays one of them has it played out again there, too, with the same seed */
  let resolving = null; const mpOpts = (A, B) => ({ pBuffs: augBuffs(A.augs), pLevel: A.level, eBuffs: augBuffs(B.augs), eLevel: B.level, stage: S().stage, ...trOpts(A.tr, B.tr) });
  const mpFight = async (seed, a, b, opts) => (TL.ahead?.on ? await TL.ahead.ask(seed, a, b, opts) : null) || TL.battle.seeded(seed, () => TL.battle.run(TL.clone(a), TL.clone(b), opts));
  async function mpTryResolve(force) {
    const s = S(); if (!mpOn() || !s.mp.host) return;
    const r = rid(); const buf = mpBuf[r] || {}; if (resolving === s.mp.room + r) return;
    if (!force && !s.mp.spec && (s.phase !== 'mpwait' || !buf[s.mp.seat])) return; // host itself not ready yet
    const roster = new Set(TL.mp.state.members.map(m => m.id).filter(id => !TL.mp.away(id)));
    const aliveSeat = x => (x.seat === s.mp.seat ? s.hp > 0 : !!s.bots.find(b => b.seat === x.seat)?.alive);
    const need = s.mp.seats.filter(x => x.kind === 'human' && roster.has(x.pid) && aliveSeat(x));
    const missing = need.filter(x => !buf[x.seat]);
    TL.mp.send('all', { k: 'wait', r, ready: Object.keys(buf).map(Number), need: need.map(x => x.seat) });
    if (missing.length && !force) return;
    const list = mpSeatList(buf); const al = list.filter(x => x.alive); if (al.length < 2) return;
    const bySeat = Object.fromEntries(al.map(x => [x.seat, x])), best = pairUp(al.map(x => x.seat), s.mp.recent, i => bySeat[i].hp);
    const out = Object.fromEntries(list.map(x => [x.seat, { ...x, win: null, opp: null }]));
    const base = E.stageDamage(s.stage); const pairs = [], draw = [];
    best.forEach(([a, b, ghost]) => draw.push({ a: bySeat[a], b: bySeat[b], ghost, seed: Math.floor(Math.random() * 4294967296) })); meet(s.mp.recent, best);
    const key = resolving = s.mp.room + r; let all; try { all = await Promise.all(draw.map(x => mpFight(x.seed, x.a.board, x.b.board, { ...mpOpts(x.a, x.b), record: false }))); } finally { if (resolving === key) resolving = null; }
    if (S() !== s || !mpOn() || rid() !== r || duels?.r === r) return; // the lobby is gone or has gone on meanwhile
    for (const [i, { a, b, ghost, seed }] of draw.entries()) {
      const res = all[i];
      pairs.push({ a: a.seat, b: b.seat, ghost, seed, winner: res.winner, sP: res.survivors.P, sE: res.survivors.E, time: res.time });
      const A = out[a.seat]; A.win = res.winner === 'P'; A.opp = b.seat; A.dmg = A.win ? 0 : base + Math.max(1, res.survivors.E);
      if (!ghost) { const B = out[b.seat]; B.win = res.winner === 'E'; B.opp = a.seat; B.dmg = B.win ? 0 : base + Math.max(1, res.survivors.P); }
    }
    Object.values(out).forEach(x => { if (x.win == null) return; x.hp -= x.dmg; if (x.hp <= 0) x.alive = false; });
    delete mpBuf[r];
    const cms = Math.round(TL.data.shift * 1000 + (Math.max(...pairs.map(q => q.time), 5) * 1000 + 4000) * ((TL.data.rules().timers || {}).combatScale ?? 1)); // combat lasts until the longest fight of the lobby ends
    if (hostSched && hostSched.r === r) { hostSched.resolved = true; hostSched.cap = Date.now() + cms + 6000; }
    const n = following(s); if (E.roundType(n.stage, n.round) === 'carousel') dealCarousel(true); // so that everybody's models of it are open in time
    TL.mp.send('all', { k: 'result', r, stage: s.stage, pairs, seats: Object.values(out), cms, ...(E.roundType(n.stage, n.round) === 'carousel' ? { deal: s.carDeal } : {}) });
  }
  function mpApplySeats(m) {
    const s = S();
    (m.seats || []).forEach(x => {
      if (x.seat === s.mp.seat) return; const b = s.bots.find(y => y.seat === x.seat); if (!b) return;
      if (!(s.mp.host && x.kind === 'ai' && !b.mirror)) { if (!x.alive) mpHeld(x.seat, {}); else if (!b.live) mpHeld(x.seat, x.held); b.board = x.board || []; if (!b.live) { b.level = x.level; b.augs = x.augs || []; } } // what came in since is newer
      if (x.win != null) botResult(b, x.win);
      b.hp = b.alive ? x.hp : 0; // gave up while the fights were on
      if (!x.alive && b.alive) { if (b.mirror) mirrorOut(b); else botOut(b); }
    });
  }
  function mirrorOut(b) { b.last = TL.clone(b.live?.board || b.board || []); b.live = null; b.alive = false; b.hp = 0; b.out = rid(); b.board = []; log(`${b.name} 탈락`, 'sys'); }
  async function mpOnResult(m) {
    const s = S(); if (m.r !== rid() && !s.mp.spec && s.phase !== 'over') return;
    if (m.deal && Array.isArray(m.deal.champs) && m.deal.champs.every(c => TL.data.champ(c))) s.carDeal = TL.clone(m.deal);
    duels = { r: m.r, stage: m.stage, go: Date.now() + TL.data.shift * 1000, pairs: m.pairs, seats: m.seats };
    if (s.mp.spec || s.phase === 'over' || s.hp <= 0) { lateSeats(); later = m; laterT = setTimeout(lateSeats, Math.max(0, (m.cms || 0) - 1200)); return render(); } // who only watches learns the outcome when the fights are over
    const seat = s.mp.seat; const p = m.pairs.find(q => q.a === seat || (q.b === seat && !q.ghost));
    if (!p) { mpApplySeats(m); return; }
    const side = p.a === seat ? 'P' : 'E'; const oppSeat = side === 'P' ? p.b : p.a;
    const A = m.seats.find(x => x.seat === p.a), B = m.seats.find(x => x.seat === p.b);
    const go = duels.go, end = Date.now() + (m.cms || 30000); let res, had; do { had = p.equips; res = await mpFight(p.seed, A.board, B.board, { ...mpOpts(A, B), equips: p.equips || [] }); if (S() !== s || !mpOn() || rid() !== m.r || /^(combat|over)$/.test(s.phase)) return; } while (had !== p.equips);
    if (side === 'E') res = TL.battle.flip(res);
    const sw = w => ({ P: 'E', E: 'P' }[w] || w); const winner = side === 'P' ? p.winner : sw(p.winner);
    if (res.winner !== winner) log('전투 재생이 호스트 계산과 달라 호스트 결과를 적용 (앱 버전이 서로 다를 수 있음)', 'sys');
    liveRes = res; livePlayer = null;
    const oi = s.bots.findIndex(b => b.seat === oppSeat); const ob = s.bots[oi] || { name: '?' }; const O = side === 'P' ? B : A;
    s.mp.lastRes = { r: m.r, seats: m.seats }; s.mp.clock = { key: rid() + '|cmb|pvp', at: end };
    s.pendingBattle = { kind: 'pvp', mp: true, ghost: !!p.ghost && side === 'P', away: side === 'E', go, r: rid(), winner, surv: side === 'P' ? p.sE : p.sP, mySurv: side === 'P' ? p.sP : p.sE, time: p.time, opp: oi, oppName: ob.name + (p.ghost && side === 'P' ? ' (유령 보드)' : ''), deck: `Lv${O.level} · ${(O.board || []).length}명${O.kind === 'human' ? ' · 사람' : ' · AI'}`, me: 0, op: 0, trk: battleTrack(res, 'P') };
    s.phase = 'combat'; TL.tour.fielded(s); TL.save(); render();
    (side === 'P' ? A : B).board.forEach(x => { const u = s.board.find(y => y.pos === x.pos && y.champ && liveRes.units.some(z => z.side === 'P' && z.startPos === y.pos)); if (u && String(u.items || []) !== String(x.items || [])) wearNow(u, x.items || []); else if (u?.contract && !x.fx?.contract) wearNow(u, x.items || [], { contract: true }); }); // put on after the board had gone to the host
  }
  function mpSpecStep() { // eliminated host keeps the lobby clock running: AI seats play the next round
    const s = S(); const R = TL.data.rules();
    s.round++; if (s.round > E.roundsInStage(s.stage)) { s.stage++; s.round = 1; }
    const type = E.roundType(s.stage, s.round);
    if (type === 'carousel') { if (hostCar?.r === rid()) s.carousel = hostCar.units.map(o => ({ champ: o.champ, item: o.item })); else botsCarouselQuick(); } else if (type !== 'encounter') { botsTurn(); if (type === 'pve') botsLoot(); }
    s.bots.forEach(b => { if (b.alive && !b.mirror) botXp(b, R.passiveXpPerRound ?? 2); });
    TL.save(); render(); mpHostPhase();
  }
  /* host clock: one schedule per round — plan phase (timer) → combat → advance. Nobody can skip; the round ends when every
     living player is done or the phase cap passes. */
  let hostSched = null, mpAdvancing = false;
  function phaseSec(st, rd) {
    const R = TL.data.rules(); const T = R.timers || {}; const r = `${st}-${rd}`; const type = E.roundType(st, rd);
    if (type === 'encounter') return T.encounter || 14;
    if (type === 'carousel') { const n = 1 + S().bots.filter(b => b.alive).length, g = T.carouselGroup || 1; return (T.carouselLead ?? 6) + (Math.ceil(n / g) - 1) * (T.carouselPick || 6) / 2 * g + (T.carouselPick || 6) + (T.carouselFinalBonus || 3); }
    const i = (R.augmentRounds || []).indexOf(r); return i >= 0 ? ((T.augmentRounds || [])[i] || 58) : (T.planning || 30);
  }
  function mpHostPhase() {
    const s = S(); if (!mpOn() || !s.mp.host) return;
    const r = rid(); const type = E.roundType(s.stage, s.round); const ms = phaseSec(s.stage, s.round) * 1000;
    hostSched = { r, type, planEnd: Date.now() + ms, cap: Date.now() + ms + (type === 'pvp' ? 20000 : type === 'pve' ? 65000 : 5000), done: new Set(), resolved: false };
    TL.mp.send('all', { k: 'phase', r, ms });
  }
  /* ---------- the carousel of the lobby ----------
     The host draws the units and the order once for everybody (sent along with the step into the round), lets the AI seats walk and decides who touched a unit first. */
  let carDeal = null, hostCar = null, hostDealing = false;
  function lobbyCar() { // for the round that follows
    const s = S(), n = following(s); if (E.roundType(n.stage, n.round) !== 'carousel') return null;
    const keep = Object.fromEntries(['stage', 'round', 'carousel', 'carouselLayout', 'carouselOrder', 'car'].map(k => [k, s[k]])); carDeal = null; Object.assign(s, n); let car = null;
    hostDealing = true; try { genCarousel(); car = { r: rid(), units: s.carousel.map(o => ({ champ: o.champ, item: o.item })), layout: s.carouselLayout, order: s.carouselOrder.map(w => w === 'me' ? (s.hp > 0 ? s.mp.seat : -1) : s.bots[w].seat).filter(x => x >= 0) }; } finally { hostDealing = false; Object.assign(s, keep); }
    return car;
  }
  function hostCarTick() {
    const s = S(), H = hostCar; if (!H) return; if (rid() !== H.r) { if (Date.now() - H.at > 5000) hostCar = null; return; }
    const t = (Date.now() - H.at) / 1000, left = () => H.units.map((o, k) => (o.by == null ? k : -1)).filter(k => k >= 0), has = seat => H.units.some(o => o.by === seat), T = TL.data.rules().timers || {}, step = (T.carouselPick || 6) / 2 * (T.carouselGroup || 1);
    const at = k => (T.carouselLead ?? 6) + Math.floor(k / (T.carouselGroup || 1)) * step, end = at(H.order.length - 1) + (T.carouselPick || 6) + (T.carouselFinalBonus || 3) - .6;
    H.order.forEach((seat, n) => {
      if (has(seat) || t < at(n) || !left().length) return; const bi = s.bots.findIndex(b => b.seat === seat), b = s.bots[bi], g = H.go[seat];
      if (t > end || b && !b.alive) { const cost = k => TL.data.champ(H.units[k].champ).cost, L = left(), top = Math.max(...L.map(cost)); return grant(seat, TL.pick(L.filter(k => cost(k) === top))); } // time is up: the dearest of what is left
      if (!b || b.mirror) return; // a person: takes with their own tactician
      if (!g || H.units[g.k].by != null) { const k = botCarouselChoice(b, left(), H.units); H.go[seat] = { k, at: t + Math.min(6, TL.concert.eta(bi, k)) + (g ? 0 : .1 + Math.random() * .7) }; TL.mp.send('all', { k: 'going', r: H.r, seat, i: k, at: H.go[seat].at }); }
      else if (t >= g.at) grant(seat, g.k);
    });
  }
  function grant(seat, i) { const H = hostCar; H.units[i].by = seat; TL.mp.send('all', { k: 'took', r: H.r, i, seat }); }
  function onGrab(m, from) { // who was first
    const s = S(), H = hostCar, x = s.mp.seats.find(y => y.seat === m.seat); if (!H || H.r !== m.r || !x || x.pid !== from || !H.units[m.i] || H.units[m.i].by != null || H.units.some(o => o.by === m.seat)) return;
    if (H.order.includes(m.seat)) grant(m.seat, m.i);
  }
  function onTook(m) {
    const s = S(), o = s.carousel?.[m.i]; if (rid() !== m.r || !o || o.takenBy) return;
    if (m.seat !== s.mp.seat) { const b = s.bots.find(x => x.seat === m.seat); if (b) { botCarouselPick(b, m.i); TL.save(); } return; }
    if (s.phase === 'carousel' && takeCarousel(m.i)) { TL.save(); if (s.car?.quick) endCarousel(); else render(); }
  }
  function mpHostTick() {
    const s = S(); if (!s || !mpOn() || !s.mp.host) return; hostCarTick(); if (!hostSched) return; const h = hostSched; const now = Date.now();
    if (h.type === 'pvp' && !h.resolved && now > h.planEnd + 1500) mpTryResolve(true);
    const roster = new Set(TL.mp.state.members.map(m => m.id).filter(id => !TL.mp.away(id)));
    const need = s.mp.seats.filter(x => x.kind === 'human' && roster.has(x.pid) && (x.seat === s.mp.seat ? s.hp > 0 && !s.mp.spec : !!s.bots.find(b => b.seat === x.seat)?.alive));
    const allDone = need.every(x => h.done.has(x.seat));
    if ((allDone && (h.type !== 'pvp' || h.resolved)) || now > h.cap) { hostSched = null; lateSeats(); const car = lobbyCar(); hostCar = car && { r: car.r, layout: car.layout, order: car.order, units: car.units.map(o => ({ ...o, by: null })), at: Date.now(), go: {} }; TL.mp.send('all', { k: 'adv', r: h.r, ...(car ? { car } : {}) }); }
  }
  const goodCar = c => c && Array.isArray(c.units) && Array.isArray(c.order) && c.units.length && c.units.every(o => o && TL.data.champ(o.champ) && TL.data.item(o.item));
  function mpOnAdv(m) {
    if (goodCar(m.car)) carDeal = m.car;
    lateSeats(); const s = S(); if (s.mp.spec) { if (rid() === m.r) mpSpecStep(); return; }
    if (s.phase === 'over' || s.hp <= 0 || rid() !== m.r) return;
    let g = 0; while (s.mp.awaitNext !== m.r && g++ < 6 && S().phase !== 'over') { try { timeUp(); } catch (e) { console.error(e); break; } } // straggler: finish the round now
    if (S().phase === 'over') return;
    s.mp.awaitNext = null; mpAdvancing = true; try { nextRound(); } finally { mpAdvancing = false; }
  }
  function mpGoLocal(reason) {
    const s = S(); if (!s || !s.mp || s.mp.ended) return;
    s.mp.ended = true; s.mp.spec = false; s.mp.clock = null; const left = s.mp.seats.find(x => x.pid === s.mp.hostPid && x.seat !== s.mp.seat), lb = left && s.bots.find(b => b.seat === left.seat); if (lb?.alive) { mirrorOut(lb); mpHeld(lb.seat, {}); } // who left is out
    s.bots.forEach(b => {
      if (!b.mirror) return;
      const u = (b.live ? [...b.live.board, ...b.live.bench.filter(Boolean), ...(b.live.extra || [])] : b.board || []).map(x => ({ id: TL.uid('b'), champ: x.champ, star: x.star, items: (x.items || []).slice() }));
      if (b.alive) mpHeld(b.seat, holdOf(u)); else mpHeld(b.seat, {});
      Object.assign(b, { mirror: false, units: u, items: (b.live?.items || []).slice(), gold: b.live ? b.gold : 10, live: null, xp: 0, deck: null, style: 'flex', name: b.name + (b.human ? ' (AI 대체)' : '') });
    });
    if (s.phase === 'mpwait') { s.phase = 'planning'; s.nextOpp = pickOpp(); s.timer = null; s.timer = { key: phaseDur().key, at: Date.now() + 3000, sec: 3 }; } // the fight that was waited for
    if (s.phase === 'mpnext') { s.phase = 'planning'; s.mp.awaitNext = null; setTimeout(() => { if (S() === s && s.phase === 'planning') nextRound(); }, 0); }
    log(`멀티플레이 종료 (${reason}) — 다른 자리는 AI가 이어서 플레이`, 'sys'); if (E.roundType(s.stage, s.round) === 'pvp' && s.nextOpp == null) s.nextOpp = pickOpp(); TL.save(); render();
  }
  function mpWaitHTML() {
    const s = S(); const w = s.mp.wait && s.mp.wait.r === rid() ? s.mp.wait : null;
    const name = seat => (seat === s.mp.seat ? TL.myName() : s.bots.find(b => b.seat === seat)?.name || '?');
    return `<div class="panel"><h3>${rid()} 전투 대기 <span class="tiny">방 ${TL.esc(s.mp.room)}</span></h3><div class="small">다른 플레이어가 전투를 시작할 때까지 기다리는 중… ${w ? `<b>${w.ready.filter(x => w.need.includes(x)).length}/${w.need.length}</b> 준비` : ''}</div>
      ${w ? `<div class="row" style="gap:4px;margin-top:6px;flex-wrap:wrap">${w.need.map(x => `<span class="chip ${w.ready.includes(x) ? 'green-t' : ''}">${w.ready.includes(x) ? '✓' : '…'} ${TL.esc(name(x))}</span>`).join('')}</div>` : ''}
      <div class="tiny" style="margin-top:6px">보드는 전투 시작 시점 그대로 제출됐어. 호스트가 8자리 모두의 대진을 짜고 같은 시드로 전투를 계산해.</div>
</div>`;
  }

  /* ---------- the others as they are at this moment (multiplayer) ----------
     live: what stands on a player's field, sent whenever it has changed; the host sends the AI seats'. tac: where a tactician is and where it walks to. bout: a PvE fight, to be played out
     again by whoever looks. None of it decides anything: fights and Health stay with the host. All of it is "vol": thrown away while a connection is down, sent whole after a rejoin. */
  let told = {}, tellT = 0, tacTold = '', tacs = {}, duels = null, solos = {}, later = null, laterT = 0, drawT = 0, drawAt = 0;
  function clearLive() { told = {}; tacTold = ''; tacs = {}; duels = null; solos = {}; later = null; clearTimeout(laterT); }
  const thin = u => u && u.champ ? { id: u.id, champ: u.champ, star: u.star || 1, items: (u.items || []).slice(), ...(u.pos == null ? {} : { pos: u.pos }), ...(u.bias ? { bias: true } : {}), ...(u.stand ? { stand: true } : {}) } : null;
  const nine = l => Array.from({ length: 9 }, (_, i) => thin(l[i]));
  const seatFacts = () => { const s = S(); return { seat: s.mp.seat, hp: Math.max(0, s.hp), level: s.level, gold: s.gold, streak: s.streak, augs: augIds(s.augments), board: s.board.map(thin).filter(Boolean), bench: nine(s.bench), extra: extra().map(thin), anvils: (s.anvils || []).filter(a => a.slot != null).map(a => ({ id: a.id, slot: a.slot, kind: a.kind })), objs: syncObjs().filter(o => o.pos != null), beast: beastPose(trk().beast, s.level), items: s.items.slice(), cons: Object.keys(CONS_KO).filter(k => s.cons[k] > 0), held: holdOf(units()) }; };
  const botFacts = b => { const board = botBoard(b); return { seat: b.seat, hp: b.hp, level: b.level, gold: b.gold, streak: b.streak, augs: augIds(b.augs), board: board.map(thin), bench: nine(scoutBench(b, board)), items: (b.items || []).slice(), held: holdOf(b.units), ...(b.guest ? { extra: [thin(b.guest)] } : {}) }; };
  function tell() { // after every redraw: whatever changed on a field was drawn
    if (!mpOn() || tellT) return; tellT = setTimeout(() => {
      tellT = 0; const s = S(); if (!mpOn() || !TL.mp.connected()) return;
      const list = [...(s.hp > 0 && s.phase !== 'over' ? [seatFacts()] : []), ...(s.mp.host ? s.bots.filter(b => !b.mirror && b.alive).map(botFacts) : [])].filter(x => { const j = JSON.stringify(x); if (told[x.seat] === j) return false; told[x.seat] = j; return true; });
      if (list.length) TL.mp.send('others', { k: 'live', vol: 1, seats: list }); tellTac();
    }, 120);
  }
  const ownerOf = (seat, from) => { const s = S(), x = s.mp.seats.find(y => y.seat === seat); return x && seat !== s.mp.seat && from === (x.kind === 'human' ? x.pid : s.mp.hostPid) ? s.bots.find(b => b.seat === seat) : null; };
  const redraw = (ms = 50) => { const at = performance.now() + ms; if (drawT && drawAt <= at) return; /* the sooner one stands */ clearTimeout(drawT); drawAt = at; drawT = setTimeout(() => { drawT = 0; if (!S() || TL.current !== 'sim') return; if (TL.ingame.dragging()) return redraw(); render(); }, 50); };
  function onLive(m, from) {
    const s = S(); let show = false, list = false;
    (m.seats || []).forEach(x => {
      const b = ownerOf(x.seat, from); if (!b?.mirror || !b.alive || !Array.isArray(x.board) || !Array.isArray(x.bench)) return; const was = [b.hp, b.level, b.streak].join();
      b.live = { board: x.board, bench: x.bench, extra: (x.extra || []).filter(u => u?.champ && (u.pos >= 0 || u.stand)), anvils: x.anvils || [], objs: x.objs || [], beast: x.beast || null, items: x.items || [], cons: x.cons || [] }; b.level = x.level; b.gold = x.gold; b.augs = x.augs || []; mpHeld(x.seat, x.held || {});
      if (!(s.phase === 'combat' && s.pendingBattle?.kind === 'pvp') && !later) { b.hp = x.hp; b.streak = x.streak; } // not before the fight is over here, too
      list ||= was !== [b.hp, b.level, b.streak].join(); show ||= s.bots[scoutTarget] === b || s.phase === 'combat' && s.bots[s.pendingBattle?.opp] === b;
    });
    if (show) redraw(); else if (list) redraw(400); // only the list of players: the seats' news of the next moments go into the same redraw
  }
  function lateSeats() { clearTimeout(laterT); const m = later; later = null; if (m && mpOn()) { mpApplySeats(m); TL.save(); redraw(); } }
  /* A PvE fight of one's own, for whoever comes to look */
  function tellBout() { const s = S(), pb = s.pendingBattle; if (mpOn() && bout && pb?.kind === 'pve') TL.mp.send('others', { k: 'bout', vol: 1, seat: s.mp.seat, r: rid(), seed: bout.seed, mine: bout.mine, theirs: bout.theirs, opts: { ...bout.opts, equips: bout.equips }, wait: pb.go - Date.now(), time: pb.time }); }
  /* Whose field is on the screen; flip: the owner on the far side. The field turned round is the same field seen from the other bench */
  function whereAmI() {
    const s = S(); if (s.hp <= 0 || stagePhase() && onStage()) return null; const b = s.bots[scoutTarget];
    if (b) { const w = boutOf(scoutTarget); return { f: w ? w.home : b.seat, flip: !w || w.home === b.seat }; }
    const pb = s.pendingBattle; return s.phase === 'combat' && pb?.mp && pb.away ? { f: s.bots[pb.opp]?.seat, flip: true } : { f: s.mp.seat, flip: false };
  }
  const whole = p => p && p.map(Math.round), turned = p => [4000 - p[0], 4000 - p[1]];
  function tellTac() {
    if (!mpOn() || !TL.mp.connected()) return; const t = TL.ingame.TAC.me, w = whereAmI(); if (w && TL.ingame.onTrip()) return;
    const x = w ? { f: w.f, flip: w.flip, at: whole(t.at), to: whole(t.to), sp: TL.ingame.pace() } : { f: -1 }, sig = [x.f, x.flip, x.to || x.at, x.to && x.sp].join('|'); if (sig === tacTold) return;
    tacTold = sig; TL.mp.send('others', { k: 'tac', vol: 1, seat: S().mp.seat, ...x });
  }
  TL.tacMoved = n => { if (!mpOn()) return; tellTac(); if (n) TL.mp.send('others', { k: 'emote', vol: 1, seat: S().mp.seat, n }); }; // told by js/ingame.js; n: an emote
  function tacPos(t, now) { // where it is by now; what the way of the message put it off is made good within a quarter of a second
    const dx = t.to ? t.to[0] - t.at[0] : 0, dz = t.to ? t.to[1] - t.at[1] : 0, far = Math.hypot(dx, dz), ms = now - t.t0, gone = Math.min(far, t.sp * ms / 1000), k = Math.max(0, 1 - ms / 250), q = far ? gone / far : 0;
    return { at: [t.at[0] + dx * q + t.off[0] * k, t.at[1] + dz * q + t.off[1] * k], angle: far > 1 ? Math.atan2(dx, -dz) : t.angle, run: gone < far, go: gone < far || k > 0 };
  }
  function onTac(m, from) {
    const b = ownerOf(m.seat, from), was = tacs[m.seat], now = performance.now(), ok = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite); if (!b || m.f !== -1 && !ok(m.at)) return;
    const t = tacs[m.seat] = { f: m.f, flip: !!m.flip, at: m.at, to: ok(m.to) ? m.to : null, sp: Math.min(2000, +m.sp || 360), t0: now, off: [0, 0] }, same = was && was.f === t.f && was.flip === t.flip && t.f !== -1;
    if (same) { const p = tacPos(was, now), d = [p.at[0] - t.at[0], p.at[1] - t.at[1]]; t.angle = p.angle; if (Math.hypot(...d) < 500) t.off = d; TL.ingame.wakeSteer(); }
    else { const here = whereAmI()?.f; if (here != null && (here === t.f || here === was?.f || s0(b))) redraw(); }
  }
  const s0 = b => S().bots[scoutTarget] === b;
  /* → a function for TL.ingame's steer(), or null when that player is not on field w */
  const feed = (seat, w) => { const t = tacs[seat]; if (!w || !t || t.f !== w.f) return null; return now => { const t = tacs[seat]; if (!t || t.f !== w.f) return null; const p = tacPos(t, now); return t.flip === w.flip ? p : { ...p, at: turned(p.at), angle: p.angle == null ? undefined : p.angle + Math.PI }; }; };

  /* ---------- watching the others fight ----------
     Every fight can be played out again from its boards and its seed. boutOf(i): the fight player i is in, if it is not one against the player */
  function boutOf(i) {
    const s = S(), b = s?.bots?.[i]; if (!b || !window.TL.battle || TL.state.settings.watchFights === false) return null; // settings: only their field then, with nobody fighting on it
    if (mpOn()) {
      const r = rid(), p = duels?.r === r && duels.pairs.find(q => q.a === b.seat || q.b === b.seat && !q.ghost);
      if (p) {
        if (!p.ghost && [p.a, p.b].includes(s.mp.seat) && s.hp > 0) return null; const at = x => duels.seats.find(y => y.seat === x), A = at(p.a), B = at(p.b), far = p.a === b.seat;
        return { key: r + ':' + p.a + '-' + p.b + '+' + (p.equips || []).length, seed: p.seed, args: () => [A.board, B.board, { equips: p.equips || [], pBuffs: augBuffs(A.augs), pLevel: A.level, eBuffs: augBuffs(B.augs), eLevel: B.level, stage: duels.stage || s.stage, ...trOpts(A.tr, B.tr) }], flip: far, home: p.a, foe: far ? p.b : p.a, ghost: p.ghost, won: p.winner, go: duels.go };
      }
      const o = solos[b.seat]; return o && o.r === r && Date.now() < o.go + (o.time + 3) * 1000 ? { key: r + ':' + b.seat + '+' + (o.opts.equips || []).length, seed: o.seed, args: () => [o.mine, o.theirs, o.opts], flip: true, home: b.seat, foe: null, go: o.go } : null;
    }
    const a = ahead, pb = s.pendingBattle; if (s.phase !== 'combat' || pb?.kind !== 'pvp' || !a || a.s !== s || a.r !== rid() || pb.opp === i && !pb.ghost) return null; const k = a.idx.indexOf(i) & ~1, f = a.idx.includes(i) && a.fights?.[k]; if (!f) return null;
    const x = a.idx[k], y = a.idx[k + 1] ?? a.ghost, d = duelOf(s.bots[x], s.bots[y]); if (d.sig !== f.sig) return null;
    return { key: a.r + ':' + x + '-' + y, seed: f.seed, args: () => [d.args[0], d.args[1], { ...d.args[2], record: true }], flip: x === i, home: 'b' + x, foe: 'b' + (x === i ? y : x), ghost: a.idx[k + 1] == null, go: pb.go };
  }
  const byKey = k => { const s = S(); return typeof k === 'string' ? +k.slice(1) : s.bots.findIndex(b => b.seat === k); };
  let W = null, played = { r: '', m: {} }; // W: the fight that is being watched { key, i, w, res, player }
  function shutWatch() { W?.player?.stop(); W = null; }
  function openWatch(i) {
    const w = i == null ? null : boutOf(i), key = w && w.key + '|' + i; if (W && W.key !== key) { if (looked?.id) looked = null; shutWatch(); } if (!w) return null;
    if (!W) {
      const me = W = { key, i, w }, r = rid(); if (played.r !== r) played = { r, m: {} }; const had = played.m[w.key], use = res => { res ||= TL.battle.seeded(w.seed, () => TL.battle.run(...TL.clone(w.args()))); if (played.r === r) played.m[w.key] = res; me.res = w.flip ? TL.battle.flip(res) : res; };
      if (had) use(had); else { const done = res => { if (W !== me) return; use(res); render(); }; TL.ahead?.on ? TL.ahead.ask(w.seed, ...w.args()).then(done) : setTimeout(done, 0); } // on the second thread: nothing stands still
    }
    return W.res ? W : null;
  }
  function playWatch() {
    const s = S(), { w, res } = W, speed = TL.data.rules().timers?.combatSpeed || 1, wait = w.go > Date.now(), from = wait ? 0 : Math.floor((Date.now() - w.go) / 100 * speed), me = W;
    W.player = TL.battle.play(TL.$('#wArena'), res, { from, look: lookOf(s.bots[byKey(w.home)]), hold: wait && { go: w.go, kind: w.foe == null ? 'pve' : w.flip ? 'guest' : 'home' }, near: TL.ingame.isPortrait(), speed, onFrame: f => { if (W === me) lookFrame(f); }, onEnd: () => { if (W === me && from < res.frames.length) watchBlow(); } });
  }
  function watchBlow() { // whoever won strikes the loser's tactician, as in the player's own fights
    const s = S(), { w, res, i } = W, win = res.winner; if (w.foe == null || !['P', 'E'].includes(win) || !TL.ingame.TAC['v' + w.foe]) return; const last = res.frames[res.frames.length - 1], U = Object.fromEntries(res.units.map(u => [u.id, u])), foe = byKey(w.foe), lost = win === 'P' ? i : foe, b = s.bots[lost]; if (!b) return;
    const at = last.u.filter(u => u[6] && U[u[0]]?.side === win).map(u => homeView().centre(u[1], u[2])), base = E.stageDamage(duels?.r === rid() && mpOn() ? duels.stage || s.stage : s.stage), all = base + Math.max(1, res.survivors[win]), n = Math.min(at.length, all - 1), hp = b.hp, unreal = w.ghost && lost === byKey(mpOn() ? duels.pairs.find(q => q.a === w.home)?.b : w.foe);
    TL.ingame.boom(win === 'P', at.slice(0, n), all - n, got => { if (!unreal) paintHp(`[data-scout="${lost}"]`, win === 'P' ? 'op' : 'v' + w.foe, Math.max(0, hp - got)); }, !unreal && hp <= all ? Math.max(1, hp) : 0, 'v' + w.foe);
  }
  function paintHp(row, tac, v) { row = TL.$(row); if (row) { row.style.setProperty('--hp', TL.clamp(v / 100, 0, 1)); row.querySelector('.hp-hp').textContent = v; } const bar = TL.$(`[data-tac="${tac}"] .ig-plate u`); if (bar) bar.style.width = TL.clamp(v, 0, 100) + '%'; }
  const inSight = () => scoutTarget != null ? (W?.res ? W : null) : liveRes ? { res: liveRes, player: livePlayer } : null; // the fight on the screen

  if (TL.mp) TL.mp.on((ev, d) => {
    const s = S();
    if (ev === 'msg') {
      const m = (d && d.data) || {};
      if (m.k === 'start') return mpStart(m);
      if (!mpOn()) return;
      if (m.k === 'ready' && s.mp.host) return mpOnReady(m, d.from);
      if (m.k === 'live') return onLive(m, d.from);
      if (m.k === 'tac') return onTac(m, d.from);
      if (m.k === 'emote') { const b = ownerOf(m.seat, d.from), w = whereAmI(); if (b && w && tacs[m.seat]?.f === w.f && typeof m.n === 'string') TL.ingame.act(s.bots[scoutTarget] === b || s.phase === 'combat' && scoutTarget == null && s.bots[s.pendingBattle?.opp] === b ? 'op' : 'v' + m.seat, m.n, { force: true }); return; }
      if (m.k === 'bout') { if (ownerOf(m.seat, d.from) && Array.isArray(m.mine) && Array.isArray(m.theirs)) { solos[m.seat] = { r: m.r, seed: m.seed, mine: m.mine, theirs: m.theirs, opts: m.opts || {}, go: Date.now() + (+m.wait || 0), time: +m.time || 0 }; if (s.bots[scoutTarget]?.seat === m.seat) redraw(); } return; }
      if (m.k === 'out' && s.mp.host) { const x = s.mp.seats.find(y => y.seat === m.seat && y.pid === d.from); const b = x && s.bots.find(y => y.seat === m.seat); if (b && b.alive) { mirrorOut(b); mpHeld(m.seat, {}); if (m.quit) TL.mp.send('all', { k: 'fell', seat: m.seat }); TL.save(); render(); mpTryResolve(); } return; }
      if (m.k === 'wait') { s.mp.wait = m; if (s.phase === 'mpwait') render(); return; }
      if (m.k === 'result') return mpOnResult(m);
      if (m.k === 'fell' && d.from === s.mp.hostPid) { const b = s.bots.find(y => y.seat === m.seat); if (b?.alive) { mirrorOut(b); mpHeld(m.seat, {}); TL.save(); render(); } return; } // gave up
      if (m.k === 'wear' && s.mp.host) return mpOnWear(m, d.from);
      if (m.k === 'refit') return mpOnRefit(m);
      if (m.k === 'phase') { if (s.phase === 'over' && !s.mp.spec && /^\d+-\d+$/.test(m.r) && m.r !== rid()) { lateSeats(); [s.stage, s.round] = m.r.split('-').map(Number); TL.save(); render(); } /* who is out goes on watching with the lobby */ if (m.r === rid() || s.mp.spec) { s.mp.clock = { key: m.r + '|plan', at: Date.now() + m.ms }; TL.save(); } return; }
      if (m.k === 'done' && s.mp.host) { const x = s.mp.seats.find(y => y.seat === m.seat && y.pid === d.from); if (x && hostSched && hostSched.r === m.r) hostSched.done.add(m.seat); return; }
      if (m.k === 'grab' && s.mp.host) return onGrab(m, d.from);
      if (m.k === 'car?' && s.mp.host) { const H = hostCar; if (H?.r === m.r) TL.mp.send(d.from, { k: 'car', car: { r: H.r, units: H.units.map(o => ({ champ: o.champ, item: o.item })), layout: H.layout, order: H.order }, took: H.units.map((o, i) => [i, o.by]).filter(x => x[1] != null), ago: Date.now() - H.at }); return; }
      if (m.k === 'car' && d.from === s.mp.hostPid) { if (s.phase === 'carousel' && !s.carousel.length && goodCar(m.car) && m.car.r === rid()) { carDeal = m.car; genCarousel(); s.car.at = Date.now() - (+m.ago || 0); (m.took || []).forEach(([i, seat]) => onTook({ r: rid(), i, seat })); TL.save(); render(); } return; }
      if (d.from === s.mp.hostPid && m.k === 'took') return onTook(m);
      if (d.from === s.mp.hostPid && m.k === 'going') { const i = s.bots.findIndex(b => b.seat === m.seat); if (i >= 0 && s.car?.shared && m.r === rid() && s.carousel[m.i]) s.car.go[i] = { k: m.i, at: +m.at || 0 }; return; }
      if (m.k === 'walk') { const b = ownerOf(m.seat, d.from), ok = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite); if (b && m.r === rid() && ok(m.at) && ok(m.to)) TL.concert.walk(s.bots.indexOf(b), m.at, m.to); return; }
      if (m.k === 'adv') return mpOnAdv(m);
      return;
    }
    if (ev === 'roster' && mpOn()) {
      const ids = new Set(TL.mp.state.members.map(m => m.id));
      if (!ids.has(s.mp.hostPid)) return mpGoLocal('호스트 연결 끊김');
      told = {}; tacTold = ''; tell(); // somebody came back: everything once more
      s.mp.seats.forEach(x => { if (x.kind === 'human' && !ids.has(x.pid) && !s.mp.gone[x.seat]) { s.mp.gone[x.seat] = true; log(`${x.name} 연결 끊김 — 마지막 보드로 계속 전투`, 'sys'); } });
      if (s.mp.host) mpTryResolve();
      return;
    }
    if (ev === 'closed' && mpOn()) return mpGoLocal('서버 연결 끊김');
    if (ev === 'status' && !s && TL.$('#mpPanel')) render();
  });

  /* ---------- round timer (always on) ----------
     Durations from data/game-rules.json → timers (LoL Wiki): planning 30 s, augment rounds 43 s / 58 s / 58 s for the
     whole round, carousel 6 s per pick pair + 3 s for the final pair. Time up = what the game does: a random augment,
     a random carousel pick, item choices auto-taken, excess units back to the bench, and combat starts. Combat moves on
     by itself when the fight ends. 1-1 encounter has no published length → no timer. */
  let mpFirstReady = {};
  const timerOn = () => { const s = S(); return !!(s && (mpOn() || !TL.still) && s.phase !== 'over'); }; // TL.still: the tests stop the clock
  function phaseDur() {
    const s = S(); const R = TL.data.rules(); const T = R.timers || {}; const ph = s.phase;
    if (ph === 'planning' || ph === 'augment') { const i = (R.augmentRounds || []).indexOf(rid()); return { key: rid() + '|plan', sec: i >= 0 ? ((T.augmentRounds || [])[i] || 58) : (T.planning || 30) }; }
    if (ph === 'carousel') { // counts down to the next release, as in the game; the last count ends the round
      if (s.car?.end != null) return { key: rid() + '|car|end', sec: CAR_END, at: s.car.at + s.car.end * 1000, last: true, leave: true }; // everybody has a unit: away through the portals
      const t = carClock(), C = carouselTimes(), next = [...new Set((s.carouselOrder || []).map(C.at))].sort((x, y) => x - y).find(x => x > t), to = next ?? C.end;
      return { key: rid() + '|car|' + to, sec: next == null ? C.end - C.last : C.step, at: s.car.at + to * 1000, last: next == null, leave: next == null };
    }
    if (ph === 'encounter') return { key: rid() + '|plan', sec: T.encounter || 14, leave: true };
    // combat plays at the speed of the game: fight length + return-to-board transition (model)
    if (ph === 'combat') { const pb = s.pendingBattle || {}; if (pb.go > Date.now()) return { key: rid() + '|shift', at: pb.go, sec: TL.data.shift, last: false }; return { key: rid() + '|cmb|' + (pb.kind || ''), sec: Math.max(1, Math.ceil(((pb.time || 10) / (T.combatSpeed ?? 1) + (T.combatTransition ?? 4)) * (T.combatScale ?? 1))) }; }
    return null;
  }
  function timeUp() {
    const s = S();
    if (s.phase === 'combat') return finishBattle();
    if (s.phase === 'encounter') { s.history.push({ r: rid(), type: 'encounter' }); log('1-1 종료 → 1-2', 'sys'); return nextRound(); }
    if (s.phase === 'carousel') { const l = carLeft(); if (!carDone('me') && l.length) { log('시간 초과 — 공동 선택 자동 선택', 'sys'); const cost = k => TL.data.champ(s.carousel[k].champ).cost, top = Math.max(...l.map(cost)); takeCarousel(TL.pick(l.filter(k => cost(k) === top))); } /* the dearest of what is left */ return endCarousel(); }
    if (s.phase === 'augment') { if (!s.augOffer.length) genAugOffer(); if (s.augOffer.length) { log('시간 초과 — 증강 무작위 선택', 'sys'); pickAug(TL.pick(s.augOffer), '시간 초과(자동 선택)'); } }
    if (S().phase !== 'planning') return;
    while (usedTeamSlots(s.board) > maxTeamSlots()) { const u = s.board[s.board.length - 1]; const f = benchFree(); if (f >= 0) { s.board.pop(); delete u.pos; s.bench[f] = u; log(`시간 초과 — 배치 초과 유닛 ${TL.data.name(TL.data.champ(u.champ))} 대기석으로`, 'sys'); } else { s.board.pop(); delete u.pos; seatUnit(u); } }
    s.pendingCheckpoint = null; log('시간 초과 — 전투 시작', 'sys'); fight();
  }
  /* Seconds and bars of the running phase. A bar shrinks on its own, frame by frame, until the clock ends; it is only set again when it is new or the clock moved. */
  function paintTimer(left) {
    const s = S(), el = document.getElementById('rTimer'); if (!el || !s.timer) return;
    el.textContent = Math.ceil(left); el.classList.toggle('red-t', left <= 5); el.parentNode.classList.toggle('low', left <= 5); TL.$$('.t-sec').forEach(x => x.textContent = Math.ceil(left));
    TL.$$('.t-bar, #rBar').forEach(x => {
      if (x._clock === s.timer.at) return; x._clock = s.timer.at; x._run?.cancel(); x.style.transform = 'scaleX(0)';
      if (left > 0) x._run = x.animate([{ transform: `scaleX(${Math.min(1, left / (s.timer.sec || 1))})` }, { transform: 'scaleX(0)' }], { duration: left * 1000 });
    });
  }
  function timerTick(drawing) { // drawing: called by render(), which must not end a phase itself
    if (!TL.state) return; const s = S(); const el = document.getElementById('rTimer');
    if (!drawing && s && mpOn() && s.mp.host) mpHostTick();
    if (!timerOn()) { if (el) el.textContent = ''; return; }
    const d = phaseDur();
    if (!d) { if (el) el.textContent = s.phase === 'mpwait' ? '전투 준비' : s.phase === 'mpnext' ? '다음 단계 대기' : '-'; return; }
    if (!s.timer || s.timer.key !== d.key) s.timer = { key: d.key, at: d.at || Date.now() + d.sec * 1000, sec: d.sec };
    if (mpOn() && s.mp.clock && s.mp.clock.key === d.key && s.timer.at !== s.mp.clock.at && !s.timer.fired) { s.timer.at = s.mp.clock.at; s.timer.sec = Math.round((s.mp.clock.at - Date.now()) / 1000); }
    const left = Math.max(0, (s.timer.at - Date.now()) / 1000);
    paintTimer(left); if (d.leave && left <= 1.5) { TL.concert.leave(); if (s.carWon && !drawing && !onStage()) { bringHome(); TL.save(); return render(); } }
    if (s.phase === 'planning' && left <= 3.7 && !mpOn() && scoutTarget == null && E.roundType(s.stage, s.round) === 'pvp') TL.ingame.omen(goesAway());
    { const pb = s.pendingBattle; if (!drawing && s.phase === 'combat' && pb && !pb.paid && Date.now() > pb.go + (pb.time || 0) * 1000 / (TL.data.rules().timers?.combatSpeed || 1) + (scoutTarget == null ? 2500 : 500)) settle(); } /* the player is looking at another field */
    if (s.phase === 'combat' && d.last !== false && left <= 1.5 && s.pendingBattle?.away && scoutTarget == null && livePlayer?.over() && s.hp > 0 && !(s.pendingBattle.last && s.pendingBattle.winner === 'E')) TL.ingame.goBack(left * 1000); if (drawing) return;
    if (left > 0 || s.timer.fired || d.last === false) return;
    s.timer.fired = true; try { timeUp(); } catch (e) { console.error(e); }
  }
  function roundTick() { if (TL.state) { carouselTick(); choiceTick(); if (mpOn()) tellTac(); if (W && scoutTarget != null && !boutOf(scoutTarget)) redraw(); } timerTick(); }
  if (TL.bgEvery) TL.bgEvery(roundTick, 250); else setInterval(roundTick, 250); // worker ticker: the host keeps the round clock running in a hidden tab

  /* ---------- augments ---------- */
  function genAugOffer(tier) {
    const s = S(), r = rid(), rounds = TL.data.rules().augmentRounds || [];
    const idx = rounds.indexOf(r);
    if (idx < 0) { s.augTier = null; s.augOffer = []; return; }
    let t = tier || (s.augPlan || [])[idx] || TL.pick(['Silver', 'Gold', 'Prismatic']);
    if (s.augFlags?.nextAugTierUp) { const order = ['Silver', 'Gold', 'Prismatic']; t = order[Math.min(order.length - 1, Math.max(0, order.indexOf(t)) + 1)]; s.augFlags.nextAugTierUp = false; log(`증강 강화: 다음 후보 등급 → ${TL.data.tierKo(t)}`, 'aug'); }
    if (s.augFlags?.nextAugTierDown) { t = { Prismatic: 'Gold', Gold: 'Silver' }[t] || 'Silver'; s.augFlags.nextAugTierDown = false; log(`대출: 다음 후보 등급 → ${TL.data.tierKo(t)}`, 'aug'); }
    const owned = new Set(s.augments.map(a => a.id));
    // Only offer live augments whose Riot RoundVariant includes this exact round.
    const pool = TL.data.augs().filter(a =>
      a.status !== 'disabled' && TL.augRules.solo(a) &&
      a.tier === t &&
      !owned.has(a.id) &&
      Array.isArray(a.rounds) &&
      a.rounds.includes(r)
    );
    s.augTier = t;
    s.augOffer = TL.shuffle(pool).slice(0, 3).map(a => a.id); s.augRr = [0, 0, 0]; s.augSeen = [...s.augOffer];
    if (s.augOffer.length !== 3) console.warn(`[TFT Lab] ${r} ${t}: expected 3 valid augments, found ${s.augOffer.length}`);
  }
  // The client gives every card its own reroll button
  const augRrLeft = i => { const s = S(); return Math.max(0, (s.augRerollsMax || 1) - ((s.augRr || [])[i] || 0)); };
  function rerollAug(i) {
    const s = S(), r = rid(); if (s.phase !== 'augment' || !s.augOffer[i] || !augRrLeft(i)) return;
    const no = new Set([...s.augments.map(a => a.id), ...s.augOffer, ...(s.augSeen || [])]), tier = TL.data.aug(s.augOffer[i])?.tier;
    const pool = TL.data.augs().filter(a => a.status !== 'disabled' && TL.augRules.solo(a) && a.tier === tier && !no.has(a.id) && a.rounds?.includes(r)); if (!pool.length) return;
    const id = TL.pick(pool).id; s.augRr = [0, 1, 2].map(k => ((s.augRr || [])[k] || 0) + (k === i ? 1 : 0));
    s.augOffer = s.augOffer.map((x, k) => k === i ? id : x); s.augSeen = [...(s.augSeen || []), id];
  }
  // "Choose One": laid out from Set 19 footage (title, tall framed cards, a reroll under each card, show/hide button below)
  const ICON_RE = '<svg viewBox="0 0 24 24"><path d="M18.5 8.5A7.5 7.5 0 1 0 19.5 13M19.5 4v5.5H14" fill="none" stroke="currentColor" stroke-width="3"/></svg>';
  const ICON_CARDS = '<svg viewBox="0 0 24 24"><path d="M4 7l8-3 3 12-8 3zM14 6l6 1-2 12-6-1" fill="currentColor"/></svg>';
  const pickOne = cards => `<div class="choose"><h2>하나 선택</h2><div class="ch-row">${cards.map((c, i) => `<div class="ch-col"><button class="ch-card ${c.cls || ''}" ${c.attr}>${c.art}<b>${c.name}</b><span>${c.text}</span></button>${c.reroll == null ? '' : `<button class="ch-re" data-augre="${i}" ${c.reroll ? '' : 'disabled'} title="새로고침 ${c.reroll}회 남음" aria-label="이 카드 새로고침">${ICON_RE}</button>`}</div>`).join('')}</div><button class="ch-hide" id="sChooseHide" title="선택 창 숨기기 · 보기" aria-label="선택 창 숨기기 · 보기">${ICON_CARDS}</button></div>`;
  function pickAug(id, reason) {
    const s = S(); const a = TL.data.aug(id); if (!a) return;
    if (a.status === 'disabled' || a.tier !== s.augTier || !Array.isArray(a.rounds) || !a.rounds.includes(rid())) {
      TL.toast('현재 라운드에서 선택할 수 없는 증강이야. 후보를 다시 불러올게.', 'err');
      genAugOffer(s.augTier || null); TL.save(); render(); return;
    }
    s.augments.push({ id, name: a.name, tier: a.tier, at: rid(), reason });
    TL.state.augLab.history.unshift({ id: TL.uid('a'), date: new Date().toISOString(), offers: s.augOffer.map(x => TL.data.aug(x)?.name), picked: a.name, pickedTier: a.tier, reason, ctx: { stage: rid(), hp: s.hp, gold: s.gold, level: s.level, streak: s.streak, source: 'sim' } });
    log(`증강 선택: ${TL.data.name(a)} (${TL.data.tierKo(a.tier)})`, 'aug'); s.augOffer = []; s.phase = 'planning';
    const pr = TL.augRules.parse(a); s._lastChamp = null; Object.assign(s.augFlags ||= {}, pr.flags || {}); applyGrants(pr.grants, { id }); registerAugmentEffects(a, pr); TL.augRules.fire('take', holder('me'), s.augments.slice(-1)); merge();
    TL.save(); render();
  }

  /* ---------- render ---------- */
  function render() {
    const el = TL.$('#view-sim');
    document.body.classList.toggle('sim-imm', !!S() && simImm() && TL.current === 'sim');
    if (!S()) { shutWatch(); TL.ingame.closeHome(); TL.preload.start(); return renderStart(el); }
    if (TL.finisher?.showing && S().phase === 'combat' && TL.current === 'sim' && el.contains(TL.$('.fin-show'))) { TL.finisher.after = () => { TL.finisher.after = null; if (TL.current === 'sim') render(); }; return; } // a finisher covers the field: drawn when it is over
    syncScroll(); TL.preload.start(); guessFight(); queueMicrotask(() => { const s = S(); if (s && s.stage >= 4) TL.finisher?.ready([TL.tactician.mine(), ...s.bots.filter(b => b.hp > 0).map(b => b.tac)]); /* somebody may soon be out */ foreFinisher(); if (s && TL.current === 'sim') TL.preload.near(s, s.phase === 'planning' && E.roundType(s.stage, s.round) === 'pve' ? pveBoard() : [], s.phase === 'planning' ? comingStage(s) : []); });
    const s = S(); const R = TL.data.rules();
    // Refresh stale saved offers after a data update; never show a disabled or wrong-round augment.
    if (s.phase === 'augment') {
      const offer = Array.isArray(s.augOffer) ? s.augOffer : [];
      const valid = offer.length === 3 && new Set(offer).size === 3 && offer.every(id => {
        const a = TL.data.aug(id);
        return a && a.status !== 'disabled' && a.tier === s.augTier && Array.isArray(a.rounds) && a.rounds.includes(rid());
      });
      if (!valid) genAugOffer(s.augTier || null);
    }
    if (s.bots && s.bots.some(b => b.gold == null)) assignDecks();
    if (!s.cons) s.cons = consInit(); if (!s.choices) s.choices = [];
    seatExtra(); syncSeraphine(); syncHorn(); checkUnlocks(); seatAnvils(); unlockHint(); benchReturns(); syncPersistentAugments(); syncHeartsteelBias(); sanitizeInstrumentShop();
    if (s.phase === 'combat' && !s.pendingBattle) s.phase = s.mp && !s.mp.ended && s.pendingBattle == null && E.roundType(s.stage, s.round) === 'pvp' ? 'mpwait' : 'planning';
    const need = xpNeed(s.level); const tr = TRS(s.board); const type = E.roundType(s.stage, s.round);
    if (scoutTarget != null && !s.bots?.[scoutTarget]) scoutTarget = null;
    if (s.phase === 'combat' && s.pendingBattle?.kind === 'pvp' && scoutTarget === s.pendingBattle.opp && !s.pendingBattle.ghost) scoutTarget = null; // the player fought right now stands in this very fight: that field is the one to see
    const scoutBot = scoutTarget == null ? null : s.bots[scoutTarget];
    const scoutBoard = scoutBot ? (scoutBot.alive ? botBoard(scoutBot) : (scoutBot.board || []).map(u => ({ ...u, items: (u.items || []).slice() }))) : s.board;
    const scoutBoardRound = scoutBot ? (scoutBot.boardRound || (scoutBot.mirror ? rid() : (E.roundType(s.stage, s.round) === 'carousel' ? (s.prevRid || rid()) : rid()))) : null;
    const viewedTraits = scoutBot ? TRS(scoutBoard) : tr;
    const nextInterest = interestOf(s.gold, s.augFlags); const toNextThreshold = s.gold >= 50 ? 0 : 10 - (s.gold % 10);
    const me = power(s.board, tr), typ = typicalOpp(s.stage, s.round);
    if (lastPhase !== s.phase && boardLocked()) { TL.ingame.letGo(); sel = null; } lastPhase = s.phase;
    // buying during combat re-renders the view: keep the running battle playback (same DOM node) instead of restarting it
    const oldCp = el.querySelector('.combat-panel'); const keepCombat = s.phase === 'combat' && oldCp && oldCp.dataset.r === rid() ? oldCp : null;
    const enc0 = encOf();
    const live = s.phase === 'combat' && !!liveRes, port = TL.ingame.portrait(), auto = mpOn() || timerOn();
    const oppName = s.phase === 'combat' && s.pendingBattle?.oppName, overlay = s.phase === 'combat' || scoutBot && ['mpwait', 'mpnext'].includes(s.phase) ? '' : phaseHTML();
    const watching = openWatch(scoutBot ? scoutTarget : null), foeBot = watching?.w.foe != null ? s.bots[byKey(watching.w.foe)] : null, rival = live && !scoutBot && s.pendingBattle.kind === 'pvp' ? s.bots[s.pendingBattle.opp] : null;
    TL.morph(el, `
    <div class="ig ${simImm() ? 'ig-full' : ''} ${port ? 'ig-port' : ''} ph-${s.phase} ${scoutBot ? 'ig-scout' : ''} ${live ? 'ig-live' : ''} ${watching ? 'ig-watch' : ''} ${onStage() ? 'ig-concert' : ''}">
    <div class="ig-stage ig-home"></div>${!scoutBot && s.phase !== 'over' && performance.now() > beastUntil && ['calm', 'near'].includes(beastPose(s.trk?.beast, s.level)) ? fireHTML : ''}
    ${s.phase === 'combat' ? combatHTML() : ''}
    ${watching ? `<div class="combat-panel" data-r="w:${watching.key}"><div id="wArena" class="ig-stage"></div></div>` : ''}
    <div class="gf-board ig-stage ${scoutBot ? 'is-scouting' : ''}"><div class="ig-golds"></div><div class="ig-count" hidden></div>${scoutBot ? theirAugs(foeBot?.augs, 'near') + theirAugs(scoutBot.augs, 'op') : augsHTML() + theirAugs(rival?.augs, 'op')}<div id="sBoard"></div><div id="sBench"></div><div class="ig-orbs"></div><div class="ig-tacs"></div></div>

    <header class="hud-top"><div class="ht-l"><i></i><b>${rid()}</b></div><div class="ht-m">${stageTrackHTML()}</div>
      <div class="ht-r"><i></i>${timerOn() ? '<b id="rTimer"></b>' : ''}</div>${timerOn() ? '<div class="ht-bar"><i id="rBar"></i></div>' : ''}</header>
    ${oppName && !scoutBot ? `<div class="ig-vs">vs <b>${TL.esc(oppName)}</b></div>` : ''}
    ${s.mp ? `<div class="ig-mp"><b>방 ${TL.esc(s.mp.room)}</b> · ${s.mp.ended ? '종료됨 — 다른 자리는 AI가 이어서 플레이' : TL.mp && TL.mp.connected() ? '연결됨' : TL.mp && TL.mp.reconnecting && TL.mp.reconnecting() ? '재연결 중…' : '<b class="red-t">연결 끊김</b> <button class="xs" id="mpLocal">로컬 AI로 계속</button>'}${s.mp.spec ? ' · 관전' : ''}</div>` : ''}

    <div class="hud-inv"><i></i><i></i><i></i><div class="hud-items">
        <div class="itembench" id="sItems">${scoutBot ? theirItems(scoutBot) : s.items.map((i, k) => { const it = TL.data.item(i); return `<span class="itm icon ${it?.type}" draggable="true" data-item="${i}" data-from="sim" data-idx="${k}">${TL.ui.item(i)}</span>`; }).join('')}</div>${scoutBot ? '' : consHTML()}
        ${'<span class="ig-slot"></span>'.repeat(Math.max(0, 10 - (scoutBot ? itemsOf(scoutBot).length : s.items.length + Object.keys(CONS_KO).filter(k => s.cons[k] > 0).length)))}</div></div>
    <div class="hud-traits">${hudTraitsHTML(viewedTraits, port)}<div class="ig-extra">${scoutBot ? '' : set19HTML(viewedTraits, true)}</div></div>
    ${lobbyHTML()}
    <div class="hud-tools">
      <button class="ht-b" id="sTarget" title="팀 구성" aria-label="팀 구성"><i></i>${targetParty().length ? `<b>${targetParty().length}</b>` : ''}</button>
      <button class="ht-b log" id="sToolsOpen" title="도구 · 기록 · 규칙" aria-label="도구 · 기록 · 규칙"><i></i></button>
      <button class="ht-b gear" id="sGear" title="설정" aria-label="설정"><i></i></button>
    </div>

    <div class="ig-overlay tft-center">
      ${overlay}
    </div>
    <div class="ig-sel" id="sSel"></div>
    ${s.phase === 'over' && s.overView === 'watch' ? '<button class="ig-go" id="sLeave">나가기</button>' : ''}
    ${scoutBot || s.phase === 'carousel' || stagePhase() && !onStage() ? `<button type="button" class="hb cc-shop ${!onStage() && (!scoutBot || s.phase === 'encounter') ? 'to-stage' : ''}" id="sGoField" aria-label="${!onStage() && (!scoutBot || s.phase === 'encounter') ? '무대로 돌아가기' : '내 전장으로 이동'}"></button>` : ''}
    ${shopOK() && !scoutBot ? `<div class="hud-dock">${shopHTML()}</div>` : ''}${s.phase === 'over' ? '' : choiceHTML() || bandHTML()}${hintHTML()}
    <details class="tft-tools" id="sTools" ${toolsOpen ? 'open' : ''}><summary>도구 · 기록 · 규칙 <span class="tiny">롤다운 계산 · 해금 · 증강 수동 보정 · 로그 · 단축키</span><b>닫기</b></summary>
      ${toolsOpen ? `<div class="tools-grid">
        <div class="panel"><h3>규칙 · 단축키</h3><div class="tiny">단축키: <span class="kbd">D</span> 새로고침 · <span class="kbd">F</span> XP 구매 · <span class="kbd">E</span> 가리킨 기물 판매 · <span class="kbd">W</span> 가리킨 기물 배치/회수 · 바닥 우클릭 = 전략가 이동 · 챔피언 우클릭 = 정보 · 아이템 우클릭 = 조합표 · 드래그로 배치 · 상점으로 드래그 = 판매</div>
          <div class="notice purple tiny"><b>실제 규칙 적용 (${TL.esc(TL.data.patchLabel(TL.data.rules().meta?.patch || ''))})</b>: 1-1 조우자·증강 등급 순서·스테이지 피해·XP 표·상점 확률·풀 크기(7코 포함)·공동 선택 크기·조우자 효과표(골드 구독·비트 발사) — Set 19 표·Riot 19.1 노트 / 수입·이자·연속 보너스·판매가 — Set 18 값 유지. ${s.combatMode === 'battle' ? '<b>실전 전투</b>: 헥스 전투 엔진(실제 스탯·스킬 수치·아이템·특성 수치, 이동/마나 규칙은 모델) · 상대 7명 = 라이브 티어덱(Blitz) 레벨별 실제 배치 · 봇끼리도 전투. ' : ''}<b>훈련용 모델</b>: ${s.combatMode === 'battle' ? '' : '전투 결과 추정, '}봇의 성장(별·아이템 속도), PvE 전리품, 공동 선택 챔피언 구성, 시작 챔피언 선정(무작위 1코스트, 추론), 다른 플레이어의 풀 사용량.</div>
          <div class="tiny" style="margin-top:6px">이번 라운드 종료 예상 수입(지출 없음 가정): 기본 ${E.passiveIncome(s.stage, s.round + 1 > E.roundsInStage(s.stage) ? 1 : s.round + 1)} + 이자 ${nextInterest} + 연속 ${E.streakGold(s.streak + (s.streak >= 0 ? 1 : -1))}(결과에 따라)</div>
          <div class="tiny" style="margin-top:4px">훈련용 전투력: 내 보드 <b>${me.p.toFixed(1)}</b> · 이 라운드 표준 상대 <b>${typ.p.toFixed(1)}</b> (Lv${typ.units} 기준)</div></div>
        <div class="panel"><h3>롤다운 확률 계산 <span class="pill st st-training-model">model</span></h3>${calcHTML()}</div>
        <div class="panel"><h3>해금 · 경쟁 설정</h3>
          <div class="tiny">해금 조건(게임 내 문구)을 자동으로 판정해. 보드 조건은 배치가 바뀔 때마다, 전투 조건(시전·처치·매혹 시간·응원·열광·블링 등)은 실전 전투 엔진 기록으로 누적돼. 해금되면 다음 상점에 1장 보장(Riot 공지). 자동 판정과 다르면 아래에서 직접 해금할 수 있어.</div>
          ${unlockHTML()}
          <select id="sUnlockSel" style="width:100%;margin-top:6px"><option value="">해금형 챔피언 선택…</option>${TL.data.champs().filter(c => c.unlock && !c.formOf).map(c => `<option value="${c.id}" ${s.unlocked[c.id] ? 'disabled' : ''}>${c.cost}코 ${TL.esc(TL.data.name(c))}${s.unlocked[c.id] ? ' (해금됨)' : ''}</option>`).join('')}</select>
          <div class="tiny" id="sUnlockCond" style="margin-top:4px"></div><div class="row" style="margin-top:4px"><button class="sm" id="sUnlock">해금 처리</button><button class="sm ghost" id="sUnlockPreview">카드 미리보기</button></div>
          <div class="tiny" style="margin-top:4px">7코스트: 해금 후 5코스트 칸에서 등장(19.1 노트: 전설 풀 9장) · 내셔 남작은 2칸 차지.</div>
          <div class="divider"></div>
          <div class="tiny">경쟁 시나리오: 다른 플레이어가 특정 챔피언을 모으는 상황</div>
          <div class="row" style="margin-top:4px"><select id="sContestC" style="flex:1"><option value="">없음</option>${TL.data.champs().filter(c => c.cost <= 5 && !c.formOf && !c.unlock).map(c => `<option value="${c.id}" ${s.contest.champ === c.id ? 'selected' : ''}>${c.cost}코 ${TL.esc(TL.data.name(c))}</option>`).join('')}</select><select id="sContestN">${[0, 1, 2, 3].map(n => `<option ${s.contest.players === n ? 'selected' : ''}>${n}</option>`).join('')}</select><span class="tiny">명</span></div>
        </div>
        ${s.pendingCheckpoint ? `<div class="panel"><h3>판단 포인트 ${s.pendingCheckpoint.r}</h3>${TL.esc(s.pendingCheckpoint.q)}<textarea id="sCpNote" rows="2" style="margin-top:6px" placeholder="내 계획과 이유 (복기 화면에 기록돼)"></textarea><div class="row" style="margin-top:4px"><button class="xs" id="sCpSave">기록</button><button class="xs ghost" id="sCpSkip">건너뛰기</button></div></div>` : ''}
        <div class="panel"><h3>특성 진행</h3>${set19HTML(viewedTraits) || '<div class="tiny">진행 중인 특성 없음</div>'}</div>
        <div class="panel"><h3>증강 (${s.augments.length})</h3>${s.augments.map(a => `<div class="tiny"><b class="tier-${a.tier}">${TL.esc(TL.data.augLabel(a.name))}</b> · ${a.at}${a.reason ? ' — ' + TL.esc(a.reason) : ''}</div>`).join('') || '<div class="tiny">아직 없음 (2-1 / 3-2 / 4-2)</div>'}
          <details><summary>수동 보정 (증강·특성 효과 반영)</summary><div class="tiny" style="margin:4px 0">증강/특성 효과(설명의 수치 참고)를 직접 반영. 모든 보정은 로그에 "수동"으로 기록돼.</div>
            <div class="row"><input type="number" id="adjG" placeholder="골드 ±" style="width:80px"/><button class="xs" id="adjGB">골드</button><input type="number" id="adjX" placeholder="XP +" style="width:70px"/><button class="xs" id="adjXB">XP</button><input type="number" id="adjH" placeholder="체력 ±" style="width:80px"/><button class="xs" id="adjHB">체력</button></div>
            <div class="row" style="margin-top:4px"><select id="adjI" style="flex:1">${TL.data.items().filter(i => i.type !== 'emblem' || true).map(i => `<option value="${i.id}">${TL.esc(TL.data.name(i) + ' (' + ({ component: '재료', completed: '완성', emblem: '상징', special: '특수', artifact: '유물', radiant: '찬란한', support: '지원' }[i.type] || i.type) + ')')}</option>`).join('')}</select><button class="xs" id="adjIB">아이템 추가</button></div></details>
        </div>
        ${enc0 ? encounterHTML() : ''}
        <div class="panel"><h3>로그 <button class="xs" id="sReview">복기 보기</button></h3><div class="log" id="sLog">${s.log.slice(0, 120).map(l => `<div><b>${l.r}</b><span class="${l.type === 'loss' ? 'red-t' : l.type === 'win' ? 'green-t' : l.type === 'star' ? 'gold-t' : ''}">${TL.esc(l.t)}</span></div>`).join('')}</div></div>
      </div>` : '<div class="tools-deferred tiny">도구 패널을 열면 세부 도구와 기록을 불러와.</div>'}</details>
    </div>`); if (el.contains(document.activeElement) && document.activeElement.tagName === 'BUTTON') document.activeElement.blur(); // the space bar is for the game, not for the button pressed last
    TL.ingame.attach(el.querySelector('.ig'), render);
    bind(!!keepCombat); tell(); choiceTick(); timerTick(true); showTop4();
  }
  /* Damage panel on the right edge: my column, or both side by side; three tabs below */
  let lastFight = null /* its numbers stay readable until the next one */, meterOpen = false, meterBoth = false, meterKind = 0, meterNow = null;
  function paintMeter() {
    const m = TL.$('#sMeter'); if (!m) return; const res = liveRes || lastFight?.res, on = meterOpen;  m.hidden = !on; m.parentElement.classList.toggle('metering', on); TL.$('#sRecap')?.classList.toggle('on', on); if (!on) return;
    const s = S(), pb = s.pendingBattle || lastFight?.pb || {}, b = s.bots && s.bots[pb.opp], pve = pb.kind === 'pve', both = meterBoth && !pve && !!res;
    const col = (side, name, hp, lv, pic) => `<div class="dm-col"><header><span class="dm-pic" style="background-image:url(${pic})"></span><b>${hp}</b><em>${lv}</em><p>${TL.esc(name)}<small>${TL.battle.METER[meterKind]}</small></p></header><div class="dm-list">${res ? TL.battle.meterHTML(res, meterNow, side, meterKind) : ''}</div></div>`;
    m.innerHTML = `${pve || !res ? '' : `<button type="button" class="hb dm-wide" aria-label="상대 피해량 ${both ? '닫기' : '보기'}">${both ? '›' : '‹'}</button>`}${both ? col('E', b?.name || '', b?.hp ?? 0, b?.level || '', avatar(b || {})) : ''}${col('P', TL.myName(), Math.max(0, s.hp), s.level, avatar())}<nav>${TL.battle.METER.map((t, i) => `<button type="button" class="hb k${i} ${i === meterKind ? 'on' : ''}" data-dm="${i}" title="${t}" aria-label="${t}"><i></i></button>`).join('')}</nav>`;
    m.classList.toggle('both', both); m.querySelectorAll('[data-dm]').forEach(x => x.onclick = () => { meterKind = +x.dataset.dm; paintMeter(); }); const w = m.querySelector('.dm-wide'); if (w) w.onclick = () => { meterBoth = !meterBoth; paintMeter(); };
  }
  // Whoever is looked at: their items lie where the player's own lie (the owner's video, 1:05:54)
  const itemsOf = b => (b.live ? [...b.live.items, ...b.live.cons.map(k => 'cons:' + k)] : b.items || []).slice(0, 10);
  const theirItems = b => itemsOf(b).map(i => i.startsWith('cons:') ? `<span class="itm icon" title="${TL.esc(CONS_KO[i.slice(5)] || '')}">${consIcon(i.slice(5))}</span>` : `<span class="itm icon ${TL.data.item(i)?.type}" data-item="${i}" data-from="seen">${TL.ui.item(i)}</span>`).join('');
  function combatHTML() {
    return `<div class="combat-panel" data-r="${rid()}">
      ${liveRes ? '<div id="sArena" class="ig-stage"></div>' : ''}
      ${liveRes ? `<div class="ig-fight" id="sFightCard" style="animation-delay:${Math.round((S().pendingBattle?.go || 0) - 3150 - Date.now())}ms"><i></i><b>전투</b></div>` : ''}</div>`;
  }
  // everyone's picture is the tactician they play
  const avatar = x => TL.tactician.face(TL.tactician.use(x && !x.me ? x.tac : TL.tactician.mine()));
  // What the others have just managed slides out beside their picture for three seconds: a champion's second or third star, a new level, five wins in a row and more (the owner's video, 3:34 and 12:07; the client's ScoreboardNotificationData). One's own is never told
  const NOTE = new WeakMap(); let noteN = 0;
  function noteHTML(b) {
    const n = NOTE.get(b)?.cur; if (!n) return ''; const c = n.champ && TL.data.champ(n.champ);
    return `<span class="hp-note ${n.id % 2 ? 'b' : ''} ${n.kind}"><small>${TL.esc(b.name)}</small>${c ? `<img src="${TL.img.champ(n.champ) || ''}" alt="" draggable="false"><b>${TL.esc(TL.data.name(c))}</b><em>${'<i></i>'.repeat(n.star)}</em>` : n.level ? `<u></u><b>${n.level}레벨!</b>` : `<u></u><b>연승</b><em>${n.wins}승!</em>`}</span>`;
  }
  function tellNotes(b) {
    const N = NOTE.get(b), put = () => { const i = S()?.bots?.indexOf(b), row = i >= 0 && TL.$(`.hc [data-scout="${i}"]`); if (!row) return; row.querySelector('.hp-note')?.remove(); row.insertAdjacentHTML('afterbegin', noteHTML(b)); };
    if (N.cur || N.wait) return; N.q = N.q.filter(n => Date.now() - n.at < 15000); if (!N.q.length) return;
    N.wait = setTimeout(() => { N.wait = 0; N.cur = b.alive ? N.q.shift() : null; if (!N.cur) return; put(); setTimeout(() => { N.cur = null; put(); tellNotes(b); }, 3700); }, 350);
  }
  function watchRivals(s) {
    s.bots.forEach(b => {
      const up = {}, l = b.live, own = l ? [...l.board, ...(l.bench || []), ...(l.extra || [])] : b.units?.length ? b.units : b.board || [];
      own.forEach(u => { if (u?.champ && u.star > 1) { const k = u.champ + '*' + u.star; up[k] = (up[k] || 0) + 1; } });
      let N = NOTE.get(b); if (!N) { NOTE.set(b, { q: [], up, level: b.level, streak: b.streak || 0 }); return; }
      const say = n => N.q.push({ ...n, id: ++noteN, at: Date.now() });
      if (b.alive) { for (const k in up) if (up[k] > (N.up[k] || 0)) { const [champ, star] = k.split('*'); say({ kind: 'star', champ, star: +star }); }
        if (b.level > N.level) say({ kind: 'level', level: b.level }); if (b.streak >= 5 && b.streak > N.streak) say({ kind: 'streak', wins: b.streak }); }
      N.up = up; N.level = b.level; N.streak = b.streak || 0; if (N.q.length) tellNotes(b);
    });
  }
  function lobbyHTML() {
    const s = S(); if (!s.bots) return ''; watchRivals(s);
    const candidates = new Set(possibleOpponents());
    const rows = [
      { me: true, name: TL.myName(), hp: Math.max(0, s.hp), alive: s.hp > 0, level: s.level },
      ...s.bots.map((b, i) => ({ ...b, i }))
    ].sort((a, b) => (b.alive - a.alive) || b.hp - a.hp);
    return `<div class="hud-score ${meterOpen ? 'metering' : ''}"><i></i><i></i><i></i><button type="button" class="hb hc-recap" id="sRecap" title="피해량" aria-label="피해량"></button><button type="button" class="hb hc-people" id="sPeople" title="플레이어" aria-label="플레이어"></button><div id="sMeter" ${meterOpen ? '' : 'hidden'}></div><div class="hc">${rows.map(r => {
      const possible = !r.me && r.alive && candidates.has(r.i), hp = r.alive ? r.hp : 0;
      const selected = r.me ? scoutTarget == null : scoutTarget === r.i;
      const label = r.me ? '내 전장으로 돌아가기' : (r.name + ' 정찰');
      return `<button type="button" class="hb hp ${r.me ? 'me' : ''} ${r.alive ? '' : 'out'} ${possible ? 'possible' : ''} ${selected ? 'scouted' : ''}" style="--hp:${TL.clamp(hp / 100, 0, 1)}" ${r.me ? 'data-scout-self' : 'data-scout="' + r.i + '"'} title="${TL.esc(label + (possible ? ' · 다음 전투 후보' : ''))}" aria-label="${TL.esc(label + ' · 체력 ' + hp)}">${r.me ? '' : noteHTML(s.bots[r.i])}<span class="hp-fr"></span><span class="hp-ic" style="background-image:url(${avatar(r)})"></span><span class="hp-ring"></span>${r.alive && (r.me ? s.streak : s.bots[r.i]?.streak) >= 5 ? '<span class="hp-fire"><i></i><i></i></span>' : ''}<span class="hp-nm">${TL.esc(r.name)}</span><b class="hp-hp">${hp}</b><span class="hp-lv">${r.level || ''}</span>${possible ? `<img class="hp-vs" src="${RICON}swordscurrent.png" alt="다음 상대 후보" draggable="false">` : ''}</button>`;
    }).join('')}</div></div>`;
  }
  let traitPage = 0;
  function hudTraitsHTML(list, all) {
    const PER = 9, pages = all ? 1 : Math.max(1, Math.ceil(list.length / PER)); traitPage %= pages;
    const shown = all ? list : list.slice(traitPage * PER, traitPage * PER + PER);
    return `<div class="htl">${shown.map(x => { const src = TL.img.traitByName(x.name);
      return `<div class="ht t-${x.style}" data-trait="${TL.esc(x.name)}" data-tcount="${x.count}" data-tact="${x.active}" data-tstyle="${x.style}" data-tmem="${TL.esc((x.members || []).join(','))}"><p>${TL.esc(x.ko)}<small>${x.active < 0 ? `${x.count} / ${x.tiers[0]}` : x.tiers.map((m, i) => i === x.active ? `<b>${m}</b>` : m).join(' › ')}</small>${/^illbeats$/i.test(x.name) && x.active >= 0 ? TL.mixer.nub() : ''}</p><i>${src ? `<img src="${src}" alt="" draggable="false">` : `<b>${TL.esc(x.ko.slice(0, 2))}</b>`}</i><u>${x.count}</u></div>`; }).join('')}</div>${TL.mixer.html(shown.findIndex(x => /^illbeats$/i.test(x.name)))}${pages > 1 ? `<button type="button" class="hb ht-more" id="sTraitMore" title="다른 특성 보기">${traitPage ? '‹' : (list.length - PER) + '+'}</button>` : ''}`;
  }

  function scoutBench(b, brd) {
    const fielded = new Map();
    (brd || []).forEach(u => {
      const key = baseId(u.champ) + '|' + u.star;
      fielded.set(key, (fielded.get(key) || 0) + 1);
    });
    return (b.units || []).filter(u => {
      const key = baseId(u.champ) + '|' + u.star, n = fielded.get(key) || 0;
      if (n > 0) { fielded.set(key, n - 1); return false; }
      return true;
    });
  }
  function scoutHTML(i) {
    const s = S(), b = s.bots[i];
    if (!b) return '<div class="notice red">플레이어 정보를 찾을 수 없어.</div>';
    const brd = b.alive ? botBoard(b) : (b.board || []).map(u => ({ ...u, items: (u.items || []).slice() }));
    const bench = scoutBench(b, brd).slice(0, 9);
    const traits = TRS(brd);
    const hp = Math.max(0, Math.min(100, b.hp || 0));
    const streak = b.streak > 0 ? b.streak + '연승' : b.streak < 0 ? (-b.streak) + '연패' : '연속 없음';
    const augments = (b.augs || []).map(x => {
      const a = TL.data.augs().find(v => v.id === x.id);
      const name = a ? TL.data.augLabel(a.name) : x.id;
      const tier = a?.tier || 'Gold';
      return '<div class="scout-augment"><span class="tier-' + TL.esc(tier) + '">' +
        TL.esc(TL.data.tierKo(tier)) + '</span><b>' + TL.esc(name) + '</b><small>' +
        TL.esc(x.at || '') + '</small></div>';
    }).join('') || '<div class="tiny">선택한 증강 없음</div>';
    const benchHTML = Array.from({ length: 9 }, (_, slot) => {
      const u = bench[slot];
      if (!u) return '<div class="scout-bench-slot empty"><span>' + (slot + 1) + '</span></div>';
      const c = TL.data.champ(u.champ);
      if (!c) return '<div class="scout-bench-slot empty"></div>';
      return '<div class="scout-bench-slot"><button type="button" class="scout-bench-unit" data-scout-bench="' + slot +
        '" title="' + TL.esc(TL.data.name(c) + ' ' + u.star + '성 · 상세 정보 보기') + '">' +
        TL.ui.champ(c, 'scout-bench-portrait') +
        '<span class="scout-bench-name">' + TL.esc(TL.data.name(c)) + '</span>' +
        '<span class="scout-bench-stars">' + '★'.repeat(u.star || 1) + '</span>' +
        '<span class="scout-bench-items">' + (u.items || []).map(id => TL.ui.item(id)).join('') + '</span></button></div>';
    }).join('');
    const itemHTML = (b.items || []).map(id => {
      const item = TL.data.item(id), desc = item?.descKo || item?.descriptionKo || item?.desc || item?.description || '';
      return '<span class="scout-stash-item" title="' + TL.esc(TL.data.itn(id) + (desc ? ' · ' + desc : '')) + '">' + TL.ui.item(id) + '</span>';
    }).join('') || '<span class="tiny">보관 중인 아이템 없음</span>';
    const boardRound = b.boardRound || (b.mirror ? rid() : (E.roundType(s.stage, s.round) === 'carousel' ? (s.prevRid || rid()) : rid()));
    const fresh = boardRound === rid();
    const lead = brd.slice().sort((a, z) =>
      ((z.items || []).length * 10 + (z.star || 1) * 3 + (TL.data.champ(z.champ)?.cost || 0)) -
      ((a.items || []).length * 10 + (a.star || 1) * 3 + (TL.data.champ(a.champ)?.cost || 0))
    )[0];
    const leadChamp = lead && TL.data.champ(lead.champ);
    return '<div class="scout-view" data-scout-round="' + TL.esc(rid()) + '" data-board-round="' + TL.esc(boardRound) + '">' +
      '<div class="scout-roundbar"><span class="pill gold">' + TL.esc(rid()) + ' 현재 라운드</span>' +
      '<span class="tiny ' + (fresh ? 'green-t' : '') + '">' + (fresh ? '현재 라운드 배치' : '최근 확정 배치 ' + TL.esc(boardRound)) + '</span>' +
      '<span class="tiny">챔피언을 클릭하거나 우클릭해 상세 정보 확인</span></div>' +
      '<div class="scout-profile"><div class="scout-profile-main">' +
      (leadChamp ? TL.ui.champ(leadChamp, 'scout-profile-portrait') : '<span class="scout-profile-portrait scout-empty">?</span>') +
      '<div class="scout-profile-name"><b>' + TL.esc(b.name || ('플레이어 ' + (i + 1))) + '</b><small>' +
      (b.alive ? '레벨 ' + (b.level || 1) + ' · ' + brd.length + '명 배치' : '탈락 · ' + TL.esc(b.out || '')) +
      '</small></div></div><div class="scout-profile-hp"><div class="scout-hp-label"><span>체력</span><b>' + hp +
      '</b></div><div class="scout-hp-bar"><i style="width:' + hp + '%"></i></div></div>' +
      '<div class="scout-profile-stat"><small>레벨</small><b>' + (b.level || 1) + '</b></div>' +
      '<div class="scout-profile-stat"><small>연속 기록</small><b>' + TL.esc(streak) + '</b></div></div>' +
      (!b.alive ? '<div class="notice red scout-out">탈락한 플레이어야. 마지막으로 저장된 보드가 있으면 아래에 표시해.</div>' : '') +
      '<div class="scout-main"><section class="scout-field">' +
      '<div class="scout-section-head"><b>전장 배치</b><span class="tiny">상대 진영 기준 · 챔피언 / 별 등급 / 장착 아이템</span></div>' +
      '<div class="scout-board-wrap"><div id="scoutBoard" class="board scout-board"></div></div>' +
      '<div class="scout-bench-head"><b>대기석 <span class="pill">' + bench.length + '/9</span></b><span class="tiny">원작 형태의 9칸 대기석</span></div>' +
      '<div class="scout-bench">' + benchHTML + '</div></section>' +
      '<aside class="scout-sidebar"><section class="scout-card"><h4>활성 특성</h4>' + E.traitsHTML(traits, true) +
      '</section><section class="scout-card"><h4>선택한 증강 <span class="pill">' + (b.augs || []).length +
      '</span></h4><div class="scout-augment-list">' + augments + '</div></section>' +
      '<section class="scout-card"><h4>보유 아이템 <span class="pill">' + (b.items || []).length +
      '</span></h4><div class="scout-item-stash">' + itemHTML + '</div></section></aside></div></div>';
  }
  function scoutUnitDetail(i, u) {
    const c = u && TL.data.champ(u.champ); if (!c) return;
    const a = c.ability || {}, st = c.stats || {};
    const fmt = (v, digits = 0) => v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toFixed(digits);
    const traits = (c.traits || []).map(t => '<span class="scout-detail-trait">' + TL.esc(TL.data.tn(t)) + '</span>').join('');
    const stats = [
      ['체력', fmt(st.hp)], ['공격력', fmt(st.ad)], ['공격 속도', fmt(st.as, 2)],
      ['방어력', fmt(st.armor)], ['마법 저항력', fmt(st.mr)], ['사거리', fmt(st.range)]
    ].map(x => '<div class="scout-detail-stat"><small>' + x[0] + '</small><b>' + x[1] + '</b></div>').join('');
    const items = (u.items || []).map(id => {
      const item = TL.data.item(id), desc = item?.descKo || item?.descriptionKo || item?.desc || item?.description || '';
      return '<div class="scout-detail-item"><div>' + TL.ui.item(id) + '<b>' + TL.esc(TL.data.itn(id)) +
        '</b></div>' + (desc ? '<p>' + TL.esc(desc) + '</p>' : '<p class="dim">아이템 설명 데이터 없음</p>') + '</div>';
    }).join('') || '<div class="tiny">장착 아이템 없음</div>';
    const abilityName = a.nameKo || a.name || '능력 정보 없음';
    const abilityDesc = (a.descKo || a.desc || '능력 설명 데이터 없음').replace(/(현재 처치 관여: )0/, '$1' + (u.takedowns || 0)).replace(/(현재 추가 효과: 주문력 )0/, '$1' + (u.permAp || 0));
    const mana = a.manaCost != null ? fmt(a.manaStart || 0) + ' / ' + fmt(a.manaCost) : '—';
    const portrait = TL.img.champ(c.id);
    TL.modal('챔피언 정찰 — ' + TL.data.name(c), '<div class="scout-unit-detail">' +
      '<div class="scout-detail-head">' + (portrait ? '<img src="' + portrait + '" alt="" class="scout-detail-portrait">' : '') +
      '<div><b>' + TL.esc(TL.data.name(c)) + ' ' + '★'.repeat(u.star || 1) + '</b><small>' + c.cost + '코스트 · ' +
      TL.esc(c.roleKo || c.role || '') + '</small><div class="scout-detail-traits">' + traits + '</div></div></div>' +
      '<section><h4>기본 능력치 <small>데이터 기준</small></h4><div class="scout-detail-stats">' + stats + '</div></section>' +
      '<section><h4>스킬 · ' + TL.esc(abilityName) + '</h4><div class="scout-detail-mana">마나 ' + mana + '</div><p class="scout-detail-desc">' +
      TL.esc(abilityDesc) + '</p></section><section><h4>장착 아이템</h4><div class="scout-detail-items">' + items + '</div></section>' +
      '<p class="tiny dim">표시된 수치는 현재 내장된 세트 데이터의 기본 능력치야. 별 등급과 전투 중 효과에 따라 실제 전투 수치는 달라질 수 있어.</p></div>', {
        className: 'scout-detail-modal',
        buttons: [{ label: '닫기' }],
      });
  }
  function drawScoutBoard(i) {
    const b = S().bots[i], el = TL.$('#scoutBoard');
    if (!b || !el) return;
    const brd = b.alive ? botBoard(b) : (b.board || []).map(u => ({ ...u, items: (u.items || []).slice() }));
    const shown = brd.map((u, k) => ({ id: 'sc' + i + '_' + k, ...u }));
    TL.board.render(el, shown, {
      enemy: true, flip: true, readOnly: true, noTilt: true,
      onInspect: uid => { const unit = shown.find(x => x.id === uid); if (unit) scoutUnitDetail(i, unit); },
    });
  }
  function bindScoutBench(i) {
    const host = TL.$('#modalBody'), b = S().bots[i];
    if (!host || !b) return;
    const brd = b.alive ? botBoard(b) : (b.board || []).map(u => ({ ...u, items: (u.items || []).slice() }));
    const bench = scoutBench(b, brd);
    TL.$$('[data-scout-bench]', host).forEach(el => el.onclick = () => {
      const u = bench[+el.dataset.scoutBench]; if (u) scoutUnitDetail(i, u);
    });
  }
  function scoutNeighbor(i, delta) {
    const bots = S().bots || [];
    const living = bots.map((b, idx) => idx).filter(idx => bots[idx].alive);
    const list = living.includes(i) ? living : [...living, i];
    if (list.length < 2) return i;
    const at = list.indexOf(i);
    return list[(at + delta + list.length) % list.length];
  }
  function scout(i) {
    if (i == null || i === 'self') { scoutTarget = null; away = stagePhase() ? rid() : null; }
    else if (i === 'stage') { scoutTarget = null; away = null; }
    else if (S().bots[i]) scoutTarget = i;
    sel = looked = null;
    render();
  }
  const RICON = 'https://raw.communitydragon.org/16.24/game/assets/ux/tft/stageicons/';
  function stageTrackHTML() {
    const s = S();
    return Array.from({ length: E.roundsInStage(s.stage) }, (_, i) => {
      const r = i + 1, id = `${s.stage}-${r}`, t = E.roundType(s.stage, r), h = s.history.find(x => x.r === id), aug = E.isAugmentRound(s.stage, r);
      const ko = ({ pvp: 'PvP', pve: 'PvE', carousel: '공동 선택', encounter: '조우자' })[t] || t;
      const st = r === s.round ? 'current' : r > s.round ? 'upcoming' : h?.result === 'loss' ? 'defeat' : h?.result === 'win' ? 'victory' : 'defeat';
      const pve = ({ 1: 'minions', 2: 'krugs', 3: 'wolves', 4: 'raptors', 5: 'dragon', 6: 'elder' })[s.stage] || 'herald';
      const icon = aug ? 'augment_' + (st === 'upcoming' ? 'up_coming' : st) : t === 'pve' ? pve + st : t === 'carousel' ? 'draft' + (st === 'current' ? st : 'upcoming') : t === 'encounter' ? 'encounter_' + (st === 'defeat' ? 'victory' : st) : 'swords' + st;
      return `<span class="${r === s.round ? 'cur' : ''} ${aug ? 'has-aug' : ''}" title="${id} ${ko}${aug ? ' · 증강' : ''}"><img src="${RICON}${icon}.png" alt="${ko}" draggable="false"></span>`;
    }).join('');
  }
  /* Final standings, as after a game in the client: place, player, the board they ended on */
  let endRows = [];
  function standings() {
    const s = S(), when = o => o ? +o.split('-')[0] * 10 + +o.split('-')[1] : 0;
    const all = s.bots.map((b, i) => ({ name: b.name, tac: b.tac, pic: avatar(b), level: b.level, hit: mpOn() ? null : b.hit || 0, augs: b.augs, board: b.alive ? b.board : b.last, alive: b.alive, hp: b.hp, out: when(b.out) })).sort((a, b) => b.alive - a.alive || (a.alive ? b.hp - a.hp : b.out - a.out));
    all.splice(TL.clamp((s.placement || 8) - 1, 0, 7), 0, { me: true, name: TL.myName(), tac: TL.tactician.mine(), pic: avatar(), level: s.level, hit: s.stats.hit || 0, augs: s.augments, board: s.board });
    return all;
  }
  function standingsHTML() {
    const s = S(), all = endRows = standings(); TL.history.note(s, all); return TL.client.eog(s, all, tac => { const x = TL.data.tacticians().find(t => String(t.id) === TL.tactician.use(tac)); return x ? TL.data.name(x) : '강가 도깨비'; });
  }
  function phaseHTML() {
    const s = S();
    if (s.phase === 'over' && eating) return '';
    if (s.phase === 'over') return s.overView === 'watch' ? '' : s.overView !== 'end' ? TL.hud.elimination(s.placement, s.bots.filter(b => b.alive).length > 1) : standingsHTML();
    if (s.phase === 'encounter') return '';
    if (s.phase === 'mpwait') return mpWaitHTML();
    if (s.phase === 'mpnext') return `<div class="panel"><h3>${rid()} 라운드 종료 — 다음 단계 대기</h3><div class="small">다른 플레이어의 전투·선택이 끝나면 로비 전체가 함께 다음 라운드로 넘어가.</div></div>`;
    if (s.phase === 'carousel') return '';
    if (s.phase === 'augment') {
      if (!s.augOffer.length) return `<div class="panel"><h3>${rid()} 증강 선택</h3><div class="tiny" style="margin-bottom:6px">증강 등급 출현 확률은 공개되지 않아 직접 고르거나 무작위(동일 확률)로 뽑아. (training-model)</div><div class="row">${['Silver', 'Gold', 'Prismatic'].map(t => `<button class="sm" data-augt="${t}"><span class="tier-${t}">${TL.data.tierKo(t)}</span></button>`).join('')}<button class="sm" data-augt="">무작위</button></div></div>`;
      return pickOne(s.augOffer.map((id, i) => { const a = TL.data.aug(id); return { cls: a.tier, attr: `data-aug="${id}"`, art: TL.ui.aug(id) || '<i class="aug-art"></i>', name: TL.esc(TL.data.name(a)), text: TL.esc(TL.data.desc(a)), reroll: augRrLeft(i) }; }));
    }
    return '';
  }
  /* 하단 상점: 클라이언트 tftunitshop 화면의 텍스처와 좌표 그대로 (css/ingame.css .hshop) */
  function shopHTML() {
    const s2 = S();
    const R2 = TL.data.rules(); const need = xpNeed(s2.level); const plan = shopOK(); // with the Scroll of the Beast level 10 goes on to 11
    const stk = s2.streak || 0, bonus = E.streakGold(stk);
    const xpCost = R2.xpBuyCost ?? 4, rollCost = R2.rerollCost ?? 2;
    const cost = n => `<span class="hud-coin s"></span>${n}`;
    return `<div class="hshop" id="sShopPanel" title="유닛을 여기로 드래그하면 판매">
      <span class="hs-bg"></span><span class="hs-oddsbg"></span>
      <button class="hb hs-quest" id="sUnlockTrack" type="button" title="팀 구성 해금 유닛" aria-label="팀 구성 해금 유닛" aria-expanded="${unlockOpen}"></button>${unlockOpen ? unlockPanelHTML() : ''}
      <div class="hs-lv" style="--xp:${need ? Math.min(1, s2.xp / need) : 1};--n:${need ? Math.max(1, Math.min(20, Math.ceil(need / (R2.xpPerBuy ?? 4)))) : 1}"><b>${s2.level}레벨</b><small>${need ? s2.xp + '/' + need : '최대'}</small><i></i></div>
      <div class="hs-odds" title="Lv${s2.level} 상점 확률 (1~5코스트)">${E.oddsRow(s2.level).map(p => `<span><i></i>${p}%</span>`).join('')}</div>
      <div class="hs-gold" title="보유 골드"><span class="hud-coin"></span>${s2.gold}</div>
      <div class="hs-streak ${stk > 0 ? 'win' : stk < 0 ? 'loss' : ''} ${stk && !bonus ? 'soft' : ''}" title="${stk > 0 ? stk + '연승' : stk < 0 ? -stk + '연패' : '연속 없음'} · 보너스 ${bonus}G">${Math.abs(stk) || ''}</div>
      <button class="hb hs-lock ${s2.locked ? 'on' : ''}" id="sLock" title="현재 상점 판매 목록을 잠급니다." aria-label="${s2.locked ? '상점 잠금 해제' : '상점 잠금'}"></button>
      <button class="hb hs-btn hs-xp" id="sXp" ${!plan || !need ? 'disabled' : ''} title="경험치 ${R2.xpPerBuy ?? 4} 구매 (F)"><b>경험치 구매</b><small>${cost(xpCost)}</small></button>
      <button class="hb hs-btn hs-roll" id="sRoll" ${!plan ? 'disabled' : ''} title="상점 새로고침 (D)"><b>새로고침</b><small>${s2.freeRerolls > 0 ? '무료' : cost(rollCost)}</small></button>
      <div class="hs-cards">${s2.shop.map((id, i) => {
          if (!id) return '<div class="sc-empty"></div>';
          if (String(id).startsWith('inst:')) {
            const k = +id.split(':')[1];
            return `<button class="hb sc sc-r${k} inst" data-buy="${i}" draggable="true" title="신비로운 악기 — 1~5등급 모두 무료. 등급별 1개만 보유 가능. 보유 1개당 아군 주문력 3% (말자하 2배). 5개 + 말자하 60000 피해 → 내셔 남작 해금."><span class="sc-art"><img class="fb" src="${TL.img.INSTRUMENT}" alt="" draggable="false" onerror="this.remove()"></span><span class="sc-fr"></span><span class="sc-nm">신비로운 악기 ${k}등급</span><span class="sc-cost">${cost(0)}</span></button>`;
          }
          if (String(id).startsWith('two:')) { const c = TL.data.champ(id.slice(4)); return shopCard({ ...c, cost: 4 }, { attr: `data-buy="${i}" ${s2.gold < 12 ? 'data-poor="1"' : 'draggable="true"'}`, cls: 'upgrade-ready upgrade-2', tip: ' · 2성 · 12골드', extra: '<span class="up-stars"></span>', price: 12 }); }
          const own = ownedCopies(id), up = shopUpgradePreview(id), mine = targetParty().includes(id);
          return shopCard(TL.data.champ(id), {
            attr: `data-buy="${i}" ${s2.gold < TL.data.champ(id).cost ? 'data-poor="1"' : 'draggable="true"'}`,
            cls: `${own ? 'owned' : ''} ${up ? 'upgrade-ready upgrade-' + up : ''}`, tip: ` · 보유 ${own}장 · 풀 ${s2.pool[id]}장`,
            extra: `${up ? `<span class="up-beam"></span><span class="up-stars" role="img" aria-label="구매하면 ${up}성 완성"></span>` : ''}${mine ? '<span class="sc-plan" title="팀 구성에 넣은 챔피언"></span>' : ''}${TL.data.champ(id).unlock ? '<span class="sc-open" title="해금한 챔피언"></span>' : ''}`
          });
        }).join('')}</div>
      <div class="hs-sell"><i></i><i></i><i></i><u></u><span>여기에 놓아 판매</span></div>
    </div>`;
  }
  function encounterHTML() { // details of this game's encounter, in the tools panel
    const s = S(), e = encOf(), host = e.hostChamp && TL.data.champ(e.hostChamp);
    return `<div class="panel enc-card"><h3>이번 판 조우자 ${TL.statusPill(e.status || 'pbe')}</h3>
      <div class="row nw" style="gap:12px;align-items:flex-start">${host ? TL.ui.champ(host, 'enc-host') : `<span class="cp cpf enc-host">${TL.esc((e.hostKo || e.host || '?').slice(0, 2))}</span>`}
        <div><div class="mc-name" title="${TL.esc(e.name)}">${TL.esc(TL.data.name(e))}</div><div class="tiny">${TL.esc(e.hostKo || e.host || '진행자 없음')} · 등장 확률 ${e.odds}%</div><div class="small" style="margin-top:4px">${TL.esc(TL.data.desc(e))}</div>
        ${e.effect?.note ? `<div class="tiny gold-t" style="margin-top:3px">※ ${TL.esc(e.effect.note)}</div>` : ''}${s.enc?.granted?.length ? `<div class="notice green tiny" style="margin-top:6px">받은 것: ${s.enc.granted.map(TL.esc).join(' · ')}</div>` : ''}
        <div class="tiny" style="margin-top:4px">증강 등급 순서(2-1/3-2/4-2): ${(s.augPlan || []).map(t => t ? `<b class="tier-${t}">${TL.data.tierKo(t)}</b>` : '?').join(' → ')}</div></div></div></div>`;
  }
  /* The concert stage (js/concert.js): 1-1 and carousel rounds. Players sit clockwise from me. */
  // The eye over a unit of the carousel: what it is and what it holds, in the unit panel; the same eye again, or a click elsewhere, closes it
  let looked = null; // { k: what is looked at, u: unit, id: of a fighter }
  function show(o) { looked = o && looked?.k === o.k ? null : o; if (looked) sel = null; const n = TL.$('#sSel'); if (n) n.innerHTML = selHTML(); }
  const look = o => show(o && { k: 'car' + o.champ + o.item, car: true, u: { id: 'car', champ: o.champ, star: 1, items: [o.item] } });
  // Any fighter, of either side, at any time: its panel shows what it has at this moment of the fight
  function lookFight(id) { const u = id && inSight()?.res.units.find(x => x.id === id); if (!u) { if (looked) show(null); else if (sel) { sel = null; const n = TL.$('#sSel'); if (n) n.innerHTML = ''; } return; } show({ k: 'f' + id, id, u }); }
  let lookStat = null;
  function liveStat(f, id) {
    const x = f?.u.find(y => y[0] === id), res = inSight()?.res, u = res?.units.find(y => y.id === id); if (!x || !u) return null; const z = f.s?.find(y => y[0] === id) || (lookStat?.[0] === id ? lookStat : null) || [...res.frames].reverse().find(g => g.t <= f.t && g.s)?.s.find(y => y[0] === id); lookStat = z;
    return { hp: x[3], mana: x[5], maxMana: u.maxMana, ...TL.battle.stat(z) };
  }
  function lookFrame(f) { if (!looked?.id) return; const v = liveStat(f, looked.id); if (!v || v.hp <= 0) return show(null); TL.hud.updateCard(TL.$('#sSel .uc'), v); }
  // Stats of a team before the fight: what its items and traits give it from the start
  function teamStat(board, uid, opts) { const i = board.findIndex(u => u.id === uid); if (i < 0) return null; try { const r = TL.battle.run(battleBoard(board), [], opts), u = r.units[i], f = r.frames[0]; return u && { big: (u.big || 1) / ({ huge: 1.2, tiny: .8 }[u.sci] || 1) /* Mad Science draws lots when the fight begins */, hypeHp: u.hypeHp, hp: f.u[i][3], mana: f.u[i][5], maxMana: u.maxMana, ...TL.battle.stat(f.s[i]) }; } catch (e) { return null; } }
  const grownBy = (u, bot, team) => { const s = S(), o = bot ? { stage: s.stage, pLevel: bot.level, pBuffs: augBuffs(bot.augs), pHype: bot.hype } : { pBuffs: augBuffs(s.augments), pLevel: s.level, ...myBattleOpts() }, board = team || s.board, k = u.id + JSON.stringify([board, o]); if ((grownBy.m ||= {})[u.id]?.k !== k) grownBy.m[u.id] = { k, v: (st => TL.battle3d.growth(u.champ, st))(teamStat(board, u.id, o)) }; return grownBy.m[u.id].v; }; // only counted again when the team changes
  let startTrip = false; // a fight has just been set up: the tacticians are still to travel
  let owed = null, wasStage = false; // the player has just been there: they come back through a portal
  const stagePhase = () => ['encounter', 'carousel'].includes(S().phase);
  const onStage = () => stagePhase() && scoutTarget == null && away !== rid();
  const myName = () => TL.myName();
  function showStage(into) {
    const s = S(), car = s.phase === 'carousel', e = !car && encOf(), T = car && carouselTimes();
    const players = [{ id: 'me', me: true, tac: TL.tactician.mine(), name: myName(), level: s.level, hp: s.hp, color: 0, release: car && T.at('me') }, ...s.bots.map((b, i) => b.alive && { id: i, tac: b.tac, name: b.name, level: b.level || 1, hp: b.hp, color: i + 1, release: car && T.at(i), ...(mpOn() ? { slot: (b.seat - s.mp.seat + 8) % 8, human: !!b.human } : {}) }).filter(Boolean)];
    const host = e && { champ: e.hostChamp, monster: e.hostMonster, title: TL.data.name(e), text: TL.data.desc(e) };
    const live = car ? () => ({ t: carClock(), step: T.step, by: S().carousel.map(carOwner), go: S().car.go }) : null;
    TL.concert.show(into, { key: [s.id, rid(), s.phase, car && s.carousel.map(o => o.champ + o.item).join()].join('|'), players, units: car ? s.carousel.map(o => ({ champ: o.champ, item: o.item })) : null, host, live, ...(mpOn() ? { spin: s.mp.seat, onWalk: (at, to) => TL.mp.send('others', { k: 'walk', vol: 1, seat: s.mp.seat, r: rid(), at, to }) } : {}) }, touchCarousel, look);
  }
  function showTop4() { // once, when the lobby is down to four
    const s = S(), alive = s.bots.filter(b => b.alive); if (s.top4 || s.hp <= 0 || alive.length > 3 || !alive.length || ['combat', 'over', 'mpwait', 'mpnext'].includes(s.phase)) return;
    s.top4 = true; TL.save(); TL.ingame.closeHome(); TL.concert.close();
    TL.hud.top4(TL.$('#view-sim .ig'), [{ name: myName(), tac: TL.tactician.mine(), hp: s.hp }, ...alive.map(b => ({ name: b.name, tac: b.tac, hp: b.hp }))].sort((a, b) => b.hp - a.hp), () => TL.current === 'sim' && S() && render());
  }
  function shopUpgradePreview(cid) {
    const s = S();
    const eligible = units(); // also during a fight: the copies on the field join when it is over
    let oneStars = eligible.filter(u => baseId(u.champ) === cid && u.star === 1).length + 1;
    let twoStars = eligible.filter(u => baseId(u.champ) === cid && u.star === 2).length;
    let preview = 0;
    while (oneStars >= 3) {
      oneStars -= 3;
      twoStars += 1;
      preview = 2;
    }
    while (twoStars >= 3) {
      twoStars -= 3;
      preview = 3;
    }
    return preview;
  }

  function shopCard(c, o = {}) {
    const art = TL.img.champSplash(c.id), small = TL.img.champ(c.id), nm = TL.data.name(c);
    return `<button class="hb sc sc-r${c.cost} ${o.cls || ''}" ${o.attr || ''} data-tip="ability:${c.id}" aria-label="${TL.esc(nm + ' · ' + c.cost + '코스트' + (o.tip || ''))}"><span class="sc-art">${art && small ? `<i class="sc-soon" style="background-image:url('${small}')"></i>` : ''}${art || small ? `<img class="${art ? '' : 'fb'}" src="${art || small}" alt="" draggable="false" onerror="this.onerror=null;${art && small ? `this.className='fb';this.src='${small}'` : 'this.remove()'}">` : ''}</span><span class="sc-tr">${(c.traits || []).map(t => { const i = TL.img.traitByName(t), k = TL.esc(TL.data.tn(t)); return `<span><i>${i ? `<img src="${i}" alt="" draggable="false">` : `<b>${k.slice(0, 1)}</b>`}</i>${k}</span>`; }).join('')}</span><span class="sc-fr"></span>${o.extra || ''}<span class="sc-nm">${TL.esc(nm)}</span>${o.noCoin ? '' : `<span class="sc-cost"><span class="hud-coin s"></span>${o.price || c.cost}</span>`}</button>`;
  }
  function calcHTML() {
    const s = S(); const opts = TL.data.champs().filter(c => c.cost <= 5 && !c.formOf && (!c.unlock || s.unlocked[c.id]));
    const cid = calcTarget || (s.board[0]?.champ) || opts[0].id; const c = TL.data.champ(cid); const pl = poolLeftObj();
    const own = ownedCopies(cid), next = own >= 3 ? 9 - own : 3 - own;
    const per = E.shopHitChance(s.level, cid, pl);
    return `<select id="sCalcC" style="width:100%">${opts.map(o => `<option value="${o.id}" ${o.id === cid ? 'selected' : ''}>${o.cost}코 ${TL.esc(TL.data.name(o))}${ownedCopies(o.id) ? ' · 보유 ' + ownedCopies(o.id) : ''}</option>`).join('')}</select>
      <div class="tiny" style="margin-top:4px">풀 남은 수 <b>${s.pool[cid]}</b>/${E.poolSize(c.cost) ?? '?'} · 내 보유 ${own} · 다른 플레이어(봇) 보유 ${TL.sum(s.bots.filter(b => b.alive && b.units).map(b => botCopies(b, cid))) + ((s.botsHeld || {})[cid] || 0)}</div>
      <div class="tiny">Lv${s.level} 상점 1회에 1장 이상 볼 확률 ≈ <b class="gold-t">${(per * 100).toFixed(1)}%</b></div>
      <div class="row" style="margin-top:4px"><label class="tiny">목표 ${next}장 · 예산</label><input type="number" id="sCalcG" value="${Math.max(0, s.gold)}" style="width:70px"/><button class="xs" id="sCalcRun">계산</button></div><div class="tiny" id="sCalcOut"></div>`;
  }
  const seeKey = () => scoutTarget + '|' + rid() + '|' + S().phase;
  function selHTML() {
    const s = S(), u = findU(sel); if (looked && looked.car !== (s.phase === 'carousel')) { if (looked.id && !inSight() && scoutTarget == null && looked.u.side === 'P') { const own = s.board.find(x => x.pos === looked.u.startPos); looked = null; if (own) { sel = own.id; return selHTML(); } } if (!looked?.id && !looked?.see || looked.id && !inSight() || looked.see && looked.see !== seeKey()) looked = null; }
    if (looked) return TL.hud.unitCard(looked.u, { live: looked.id ? liveStat(inSight().res.frames[Math.max(0, (inSight().player?.at() || 1) - 1)], looked.id) : looked.live }); if (!u) return '';
    return TL.hud.unitCard({ ...u, edm: new Set(s.board.map(x => x.champ).filter(x => TL.data.champ(x)?.traits.includes('EDM'))).size > 1 }, { live: s.board.includes(u) && teamStat(s.board, u.id, { pBuffs: augBuffs(s.augments), pLevel: s.level, ...myBattleOpts() }), button: baseId(u.champ) === 'sona' && s.phase === 'planning' && s.board.includes(u) ? (u.champ === 'sona' ? '밴드 고르기' : '밴드 바꾸기') : '' });
  }
  function bind(keptCombat) {
    const s = S();
    const q = (id, fn) => { const e = TL.$(id); if (e) e.onclick = fn; };
    { const t = TL.$('#sTools'); if (t) t.ontoggle = () => { const opened = t.open; if (opened && !toolsOpen) { toolsOpen = true; render(); } else toolsOpen = opened; }; }
    q('#sToolsOpen', () => { toolsOpen = true; render(); });
    TL.client.eogWire(TL.$('#view-sim'), s, endRows); q('#sNew2', () => { const mode = s.online?.mode || (s.rankedSession ? 'ranked' : 'normal'); if (s.mp) TL.mp.disconnect(true); TL.state.sim = null; TL.save(); TL.client.lobby(mode); });
    q('#mpLocal', () => mpGoLocal('수동 전환'));
    TL.planner.bind(TL.$('#view-sim') || document);
    TL.$$('[data-scout]').forEach(b => b.onclick = () => scout(+b.dataset.scout));
    TL.$$('[data-scout-self]').forEach(b => b.onclick = () => scout(null));
    q('#sGoField', () => scout(S().phase === 'encounter' || scoutTarget == null && away === rid() ? 'stage' : 'self')); q('#sTraitMore', () => { traitPage++; render(); });
    const tab = open => { meterOpen = open; if (sel || looked) { sel = looked = null; render(); } else paintMeter(); }; /* the champion's window stands over the list: a tab closes it */ q('#sRecap', () => tab(true)); q('#sPeople', () => tab(false)); paintMeter();
    const arena = TL.$('#sArena');
    if (arena && liveRes && !keptCombat) { startTrip = !liveRes.shown; playFight(); if (liveRes.shown) livePlayer.finish(); liveRes.shown = true; }
    livePlayer?.sleep(scoutTarget != null); const seenFight = W?.res && scoutTarget === W.i ? W : null; if (seenFight && !W.player) playWatch();
    q('#sTarget', openPlanner); q('#sGear', openSettings); q('#sUnlockTrack', () => { unlockOpen = !unlockOpen; render(); }); TL.$$('[data-uk]').forEach(b => b.onclick = () => { unlockTab = b.dataset.uk; render(); }); q('#sRoll', reroll); q('#sXp', buyXp); bind19();
    q('#sLock', () => { s.locked = !s.locked; TL.save(); render(); });
    q('#sReview', review); q('#sReview2', review);
    q('#sCpSave', () => { s.decisions.push({ r: s.pendingCheckpoint.r, q: s.pendingCheckpoint.q, note: TL.$('#sCpNote').value, hp: s.hp, gold: s.gold, level: s.level, lowHp: s.pendingCheckpoint.lowHp }); s.pendingCheckpoint = null; TL.save(); render(); });
    q('#sCpSkip', () => { if (s.pendingCheckpoint.lowHp) s.decisions.push({ r: s.pendingCheckpoint.r, q: s.pendingCheckpoint.q, note: '(건너뜀)', lowHp: true }); s.pendingCheckpoint = null; TL.save(); render(); });
    q('#sLeave', () => { s.overView = 'end'; scoutTarget = null; render(); }); q('#sWatch', () => { s.overView = 'watch'; render(); });
    TL.$$('[data-buy]').forEach(b => {
      const i = +b.dataset.buy, id = s.shop[i]; b.onclick = () => buy(i);
      b.ondragstart = e => { TL.ingame.onCardDrag(e, b, () => { if (S() === s && s.shop[i] === id) buy(i); }); e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'shop' })); };
    });
    TL.$$('[data-augt]').forEach(b => b.onclick = () => { genAugOffer(b.dataset.augt || null); TL.save(); render(); });
    TL.$$('[data-augre]').forEach(b => b.onclick = () => { rerollAug(+b.dataset.augre); TL.save(); render(); });
    q('#sChooseHide', () => TL.$('.choose')?.classList.toggle('off'));
    TL.$$('[data-aug]').forEach(b => b.onclick = () => pickAug(b.dataset.aug, ''));
    const shopPanel = TL.$('#sShopPanel'); if (shopPanel) { shopPanel.ondragover = e => { e.preventDefault(); if (TL.ingame.dragging() !== 'unit') return; shopPanel.classList.add('sellhint'); }; shopPanel.ondragleave = e => { if (!shopPanel.contains(e.relatedTarget)) shopPanel.classList.remove('sellhint'); }; shopPanel.ondrop = e => { shopPanel.classList.remove('sellhint'); let d; try { d = JSON.parse(e.dataTransfer.getData('text/plain')); } catch (x) { return; } if (d.kind === 'unit') sell(d.uid); }; }
    const click = (p, uid) => {
      const to = !uid || isObj(uid) || isAnvil(uid) || sel === uid ? null : uid; if (looked && !to) return show(null); looked = null; if (to !== sel) { sel = to; render(); } // a click only opens or closes the champion's panel; champions, items and objects are moved by dragging
    };
    const isObj = id => String(id || '').startsWith('obj:'), isAnvil = id => String(id || '').startsWith('anvil:'), drop = (d, t) => { if ((isObj(t.uid) || isAnvil(t.uid)) && ['item', 'cons'].includes(d.kind)) return; { const x = t.zone === 'bench' && extra().find(u => u.id === t.uid); if (x?.stand && d.kind === 'unit') return; if (x && !x.stand) t = { ...t, zone: 'board', pos: x.pos }; } /* it stands on a hex */ if (d.kind === 'cons') return t.uid ? dropCons(d.cons, t.uid) : undefined; if (d.uid === 'meep') return; if (isAnvil(d.uid)) return t.zone === 'bench' ? moveAnvil(d.uid, t.slot) : undefined; if (isObj(d.uid)) return t.zone === 'board' ? moveObj(d.uid, t.pos) : undefined; if (d.kind === 'unit' && d.uid !== t.uid) return moveUnit(d.uid, t); if (d.kind === 'item' && d.from === 'sim') { if (!t.uid) return; return s.items[+d.idx] === d.item ? equipFromBench(+d.idx, t.uid) : undefined; } };
    TL.ingame.wearer(uid => uid ? findU(uid) : null); TL.ingame.away = () => lookFight(null);
    const busy = s.phase === 'over'; // in combat the board is locked by moveUnit/equip/sell (bench and shop stay usable)
    const boardEl = TL.$('#sBoard'), benchEl = TL.$('#sBench'), units3d = [], out = s.phase === 'over' && s.hp <= 0; // out: nobody is left on the player's own field
    const live = s.phase === 'combat' && !!liveRes, stage = onStage(), homeStage = TL.ingame.home(TL.$('.ig-home'), live && scoutTarget == null || stage || !!seenFight, lookOf(scoutTarget == null ? null : seenFight ? s.bots[byKey(seenFight.w.home)] : s.bots[scoutTarget])), abroad = live && scoutTarget == null && !stage && hostOf(s.pendingBattle), view = abroad ? livePlayer?.view || TL.arena.view(TL.ingame.isPortrait(), undefined, lookOf(abroad)) : homeStage.view; // abroad: benches and treasures are where, and look as, they do in the arena of the fight
    const viewBot = scoutTarget == null ? null : s.bots[scoutTarget]; let grownTeam = null;
    if (viewBot) {
      const enemyBoard = viewBot.alive ? botBoard(viewBot) : (viewBot.board || []).map(u => ({ ...u, items: (u.items || []).slice() })), L = viewBot.alive && viewBot.live;
      const shown = grownTeam = enemyBoard.map((u, k) => ({ id: 'sc' + scoutTarget + '_' + k, ...u }));
      if (seenFight) TL.morph(boardEl, ''); else units3d.push(...TL.ingame.board(boardEl, shown, view, { flip: true, readOnly: true, objects: L ? L.objs : [], onInspect: uid => { const unit = shown.find(x => x.id === uid); if (unit) show({ k: 's' + uid, see: seeKey(), u: unit, live: teamStat(shown, uid, { stage: s.stage, pLevel: viewBot.level, pBuffs: augBuffs(viewBot.augs) }) }); } }));
      const spare = L ? L.extra || [] : viewBot.guest ? [viewBot.guest] : [], enemyBench = L ? nine(L.bench) : [...scoutBench(viewBot, enemyBoard).slice(0, 9), ...Array(9).fill(null)].slice(0, 9);
      units3d.push(...TL.ingame.bench(benchEl, enemyBench, view, { flip: true, readOnly: true, extra: spare, anvils: L ? L.anvils.map(a => ({ ...a, name: ANVIL[a.kind] })) : [] })); benchEl.onclick = e => { const i = e.target.closest('.slot.occ')?.dataset.slot, u = i && (i[0] === 'x' ? spare[i.slice(1)] : enemyBench[i]); if (u) show({ k: 'sb' + i, see: seeKey(), u: { items: [], ...u } }); };
    } else {
      const act = { selected: sel, onDrop: busy ? null : drop, onRemove: busy ? null : sell };
      if (live) TL.morph(boardEl, ''); else units3d.push(...TL.ingame.board(boardEl, out ? [] : s.board, view, { ...act, objects: s.phase === 'over' ? [] : syncObjs(), onRemove: busy ? null : id => { if (!isObj(id)) sell(id); }, onClick: busy ? null : click }));
      units3d.push(...TL.ingame.bench(benchEl, out ? [] : s.bench, view, { ...act, extra: out ? [] : seatExtra().map(u => waits(u) ? { ...u, held: true } : u), meeps: s.meeps || 0, anvils: (out ? [] : s.anvils || []).filter(a => a.slot != null).map(a => ({ ...a, name: ANVIL[a.kind] })), onClick: busy ? null : click }));
    }
    TL.morph(TL.$('.ig-golds'), TL.ingame.gold(view, viewBot ? (seenFight?.w.foe != null && s.bots[byKey(seenFight.w.foe)]?.gold || 0) : s.gold, viewBot ? viewBot.gold || 0 : live && s.pendingBattle.kind === 'pvp' ? s.bots[s.pendingBattle.opp]?.gold || 0 : null)); // the video: only what belongs to the two whose field it is
    const count = TL.$('.ig-count'), used = usedTeamSlots(s.board), max = maxTeamSlots();
    if (s.phase === 'planning' && !viewBot) { count.hidden = false; TL.morph(count, `<i></i>${used}/${max}`); count.classList.toggle('over', used > max); count.classList.toggle('free', used < max); }
    if (!live && !viewBot && s.phase === 'planning' && E.roundType(s.stage, s.round) === 'pve') { const list = pveBoard(); units3d.push(...TL.ingame.monsters(boardEl, list, view)); TL.$$('.ig-mon', boardEl).forEach(n => n.onclick = () => { const m = list[+n.dataset.mon].monster; show({ k: 'm' + n.dataset.mon, see: seeKey(), u: { monster: true, name: m.name, star: 1, items: [] }, live: { hp: m.hp, maxHp: m.hp, mana: 0, maxMana: 0, ad: m.ad, adp: 0, ap: 0, armor: m.armor, mr: m.mr, as: m.as, crit: m.crit || 0, vamp: 0, amp: 0, dr: 0, regen: 0, range: m.range || 1 } }); }); }
    { // both players' tacticians; the opponent's is here during a fight or while scouting
      const at = viewBot ? scoutTarget : live && s.pendingBattle?.kind !== 'pve' ? s.pendingBattle?.oppIndex ?? s.bots.findIndex(b => b.name === s.pendingBattle?.oppName) : -1, bot = s.bots?.[at];
      const card = (x, hp, color) => ({ tac: x.tac, boom: x.boom, gate: x.gate, name: x.name || '상대', level: x.level || 1, hp, color });
      const own = live && livePlayer && !viewBot, fight = own ? livePlayer : seenFight?.player, here = mpOn() ? whereAmI() : null, follow = {}, others = [];
      const op = bot && (bot.alive || own || seenFight) && !(viewBot && !seenFight && here && tacs[bot.seat] && tacs[bot.seat].f !== here.f) /* not at home: it looks at somebody else's field */ && { ...card(bot, bot.hp, at + 1), at: own ? (s.pendingBattle.away ? [2300, 2690] : [2835, 2560]) : [2810, 2130] };
      if (op) { const f = feed(bot.seat, here); if (f) follow.op = f; }
      if (seenFight && seenFight.w.foe != null) { const i = byKey(seenFight.w.foe), b = s.bots[i]; if (b) { const key = 'v' + seenFight.w.foe, f = feed(b.seat, here); others.push({ ...card(b, b.hp, i + 1), key, at: [1165, 1600] }); if (f) follow[key] = f; } }
      if (here) s.bots.forEach((b, i) => { const key = 'v' + b.seat, f = b !== bot && b.alive && !others.some(o => o.key === key) && feed(b.seat, here); if (f) { others.push({ ...card(b, b.hp, i + 1), key }); follow[key] = f; } }); // visitors
      units3d.push(...TL.ingame.tacticians(fight || homeStage.d3, fight ? fight.view : view, fight ? TL.$((own ? '#sArena' : '#wArena') + ' .ar-field') : homeStage.field, !out && s.hp > 0 && { ...card({ tac: TL.tactician.mine(), name: TL.myName(), level: s.level }, s.hp, 0), grow: tacSize() }, op, others, follow));
    }
    if (startTrip && live && !viewBot && livePlayer) { const pb = s.pendingBattle; startTrip = false; if (pb?.go - Date.now() > 4000) pb.kind === 'pve' ? null : TL.ingame.travel(!!pb.away); }
    const fresh = s.stage === 1 && s.round === 2 && !s.opened && owed === s; /* still to be opened: they may have been looking at somebody else's field when the stage ended */ if ((wasStage || fresh) && !stagePhase() && !viewBot && !live && ['planning', 'augment'].includes(s.phase)) { if (s.stage === 1 && !s.opened) { s.opened = true; const f = homeStage.field; TL.arena.intro(f, view.crop, homeStage.d3).then(w => { const m = w > 0 && TL.arena.meteor(); if (f.isConnected) setTimeout(() => TL.ingame.arrive(w > 0, m && m.up - 2.5), Math.max(0, m ? 2.5 : w - .6) * 1000); }); } else TL.ingame.arrive(); } if (stagePhase() && !s.opened) { owed = s; TL.arena.warm(); } wasStage = stagePhase() && !!stage;
    TL.ingame.ring(!live && !viewBot && !wasStage ? sel : null);
    showCut(); TL.ingame.orbs(viewBot || wasStage ? [] : live && s.pendingBattle?.away ? (s.orbs || []).filter(o => o.f === s.pendingBattle.r) : s.orbs || [], openOrb); // only on the player's own field
    if (live && !viewBot) TL.ingame.fighters(livePlayer?.nodes, liveRes.units, (d, u, uid) => { const own = u ? s.board.find(x => x.pos === u.startPos) : uid && findU(uid); if (!d) return own; if (own && d.kind === 'item' && d.from === 'sim' && s.items[+d.idx] === d.item) equipFromBench(+d.idx, own.id); }, lookFight);
    if (seenFight) TL.ingame.fighters(seenFight.player.nodes, seenFight.res.units, () => null, lookFight);
    if (live && !viewBot) (liveRes.insts || []).forEach(h => units3d.push({ id: 'inst' + h.side + h.i, monster: true, name: INST[h.i] || INST[0], star: 1, side: h.side, at: view.centre(h.r, h.c) }));
    { const io = !viewBot && !stage && TRS(s.board).find(x => x.name === 'Ionic Spark' && x.active >= 0), v = live && livePlayer ? livePlayer.view : view; if (io) TL.traitFx.fans(v, 5 + 2 * io.active).forEach((f, i) => units3d.push({ id: 'fan' + i, monster: true, name: '열혈 팬', star: 1, side: i % 2 ? 'P' : 'E', at: f.at, node: f.node })); }
    if (!live && !seenFight) { const team = viewBot ? grownTeam : s.board, all = augBuffs(viewBot ? viewBot.augs : s.augments).some(b => b.size || b.special === 'bigShot'), shots = team && TRS(team).some(x => x.name === 'Hitmaker' && x.active >= 0); if (team) units3d.forEach(u => { if ((all || TL.battle3d.grows(u.champ) || shots) && team.some(b => b.id === u.id)) u.grow = grownBy(u, viewBot, team); }); }
    if (viewBot || stage) starFx = [];
    starFx.forEach(x => { if (x.at) return; const free = s.bench.map((u, i) => u ? -1 : i).filter(i => i >= 0), v = live && livePlayer ? livePlayer.view : view; const left = free.filter(i => !x.gone.some(g => stood[g.id] && Math.abs(stood[g.id][0] - v.bench(i)[0]) + Math.abs(stood[g.id][1] - v.bench(i)[1]) < 9)); x.at = x.gone.map(g => stood[g.id] || v.bench(left.shift() ?? free[0] ?? 0)); /* one just bought goes to the first place that was free */ passing.push(...x.gone.map((g, i) => ({ ...g, at: x.at[i], until: performance.now() + 470 }))); setTimeout(() => { if (TL.current === 'sim') render(); }, 490); });
    { // the Beast: the player's own on whatever field they fight, another player's at the far side
      const own = !viewBot && !stage && !wasStage && !out && performance.now() > beastUntil && beastPose(trk().beast, s.level), foe = viewBot || live && s.pendingBattle?.kind !== 'pve' && s.bots?.[s.pendingBattle?.opp], his = foe && foe.live?.beast;
      if (own) units3d.push(beast3d(beastHeld || own, 'P')); if (his && his !== 'none') units3d.push(beast3d(his, 'E'));
    }
    passing = passing.filter(g => performance.now() < g.until && !units3d.some(u => u.id === g.id)); if (!viewBot && !stage) units3d.push(...passing.map(g => ({ id: g.id, champ: g.champ, star: g.star, side: 'P', at: g.at }))); // the copies of a merge stand there while the light takes them
    if (eating) { /* the picture is elsewhere */ } else if (seenFight) { (seenFight.res.insts || []).forEach(h => units3d.push({ id: 'inst' + h.side + h.i, monster: true, name: INST[h.i] || INST[0], star: 1, side: h.side, at: view.centre(h.r, h.c) })); seenFight.player.statics(units3d); } else if (live && !viewBot) livePlayer?.statics(units3d); else if (!stage) homeStage.d3.statics(units3d);
    if (stage) showStage(TL.$('.ig-home')); else if (stagePhase()) TL.concert.hide(); else TL.concert.close();
    { // what the player's own traits put on the arena
      const mine = TRS(s.board), on = n => !viewBot && mine.some(x => x.name === n && x.active >= 0), T = trk(), levels = TL.data.rules().hyperpop?.levels || [];
      const field = live && !viewBot ? TL.$('#sArena .ar-field') : homeStage.field, v = live && !viewBot && livePlayer ? livePlayer.view : view, spot = u => v.centre(4 + Math.floor(u.pos / 7), u.pos % 7);
      const o = { hype: on('Hyperpop') ? T.hype : null, next: levels.find(x => x > T.hype), bling: on('True Damage') ? T.bling : null, blingNext: (M19().trueDamageConvert || {}).levels?.find(x => x > T.bling), side: s.tdSide || 'A', ionic: on('Ionic Spark') ? 3 + 2 * mine.find(x => x.name === 'Ionic Spark').active + 2 : 0 };
      if (!live && !viewBot) { const at = p => v.centre(4 + Math.floor(p / 7), p % 7); o.marks = { spot: on('Manager') ? [at(SPOT)] : [], bias: s.board.filter(u => u.bias).map(u => at(u.pos)), inst: (s.objs || []).filter(x => x.kind === 'inst').map(x => at(x.pos)) }; }
      if (field) TL.traitFx.props(field, v, o, live ? null : on('Pentakill') ? s.board.filter(u => TL.data.champ(u.champ)?.traits.includes('Pentakill')).map(spot) : []);
      if (field && !live && !viewBot && !stage && ['planning', 'augment'].includes(s.phase)) TL.traitOn.on(field, v, s.id, Object.fromEntries(mine.filter(x => x.active >= 0).map(x => [x.name, x.active])),
        n => s.board.filter(u => u.champ && memberOf(u, n)).map(u => ({ id: u.id, at: spot(u), where: () => { const b = S()?.board.find(x => x.id === u.id); return b && spot(b); } })), (id, ms, c) => homeStage.d3.tint(id, ms, c));
      if (hypeFx && !live) {
        const h = hypeFx; hypeFx = null;
        if (o.hype != null) TL.traitFx.gather(field, v, h.from.map(f => { const u = s.board.find(b => b.champ === f.champ && b.pos != null); return u && { at: spot(u), n: f.n }; }).filter(Boolean), { was: h.was, hype: T.hype, levels });
      }
    }
    if (starFx.length && !viewBot && !stage) {
      const d3 = live ? livePlayer : homeStage.d3, field = live ? TL.$('#sArena .ar-field') : homeStage.field, v = live && livePlayer ? livePlayer.view : view;
      starFx.splice(0).forEach(({ id, star, at }) => { const u = units3d.find(x => x.id === id); if (!u || !field) return;
        TL.traitOn.up(field, v, star, { id, at: u.at, where: () => stood[id] || u.at, bar: () => { const n = TL.$(`#sBoard [data-uid="${id}"] .ub,#sBench [data-uid="${id}"] .ub`), a = n?.getBoundingClientRect(), b = a && field.getBoundingClientRect(); return b?.width ? (a.top - b.top) / b.width * v.crop.w : null; } }, at || [], (x, ms, c) => d3?.tint(x, ms, c));
        if (star === 3 && TL.data.champ(u.champ)?.cost >= 5) { d3?.star(id, TL.traitFx.STAR_MS); TL.traitFx.star(field, v, u.champ, u.at); } });
    }
    if (!viewBot && !stage) { stood = {}; units3d.forEach(u => { if (u.champ && u.at && !passing.some(g => g.id === u.id)) stood[u.id] = u.at; }); } // where everybody stands: the copies that a merge takes have been here
    TL.hud.refreshTip(); TL.morph(TL.$('#sSel'), selHTML());
    TL.$$('[data-cons]').forEach(b => { b.ondragstart = e => { TL.ingame.onItemDrag(e, b); e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'cons', cons: b.dataset.cons })); }; });
    TL.$$('[data-cons-info]').forEach(b => b.onclick = () => {
      const key = b.dataset.consInfo; if (!CONS_KO[key]) return;
      TL.modal(`${CONS_KO[key]} 효과`, consInfoHTML(key), { buttons: [{ label: '닫기' }] });
    });
    TL.$$('[data-td]').forEach(b => b.onclick = () => { tdTake(b.dataset.td === '1'); TL.save(); render(); });
    TL.$$('[data-pickc]').forEach(b => b.onclick = () => { if (!s.choices.length) return; takeChoice(b.dataset.pickc); TL.save(); render(); });
    TL.$$('#sItems [data-idx]').forEach(x => { x.ondragstart = e => { TL.ingame.onItemDrag(e, x); e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'item', from: 'sim', idx: x.dataset.idx, item: x.dataset.item })); }; });
    const inv = TL.$('.hud-inv'); if (inv) { inv.ondragover = e => { if (e.dataTransfer.types.includes('text/plain')) e.preventDefault(); }; inv.ondrop = dropOnItems; }
    const us = TL.$('#sUnlockSel'); if (us) us.onchange = () => { const c = TL.data.champ(us.value); TL.$('#sUnlockCond').textContent = c ? '조건: ' + (c.unlockCondition || '미공개') : ''; };
    q('#sUnlock', () => { const id = TL.$('#sUnlockSel').value; const c = id && TL.data.champ(id); if (!c || s.unlocked[id]) return; s.unlocked[id] = true; s.guaranteed.push(id); log(`해금 처리: ${TL.data.name(c)} (다음 상점 1장 보장)`, 'sys'); showChampionUnlock(c); TL.save(); render(); });
    q('#sUnlockPreview', () => { const id = TL.$('#sUnlockSel')?.value; const c = id && TL.data.champ(id); if (!c) return TL.toast('먼저 미리 볼 챔피언을 선택해 줘.'); showChampionUnlock(c); });
    const cc = TL.$('#sContestC'), cn = TL.$('#sContestN'); if (cc) { const upd = () => { s.contest = { champ: cc.value || null, players: +cn.value }; botsTick(true); log(`경쟁 설정: ${cc.value ? TL.data.name(TL.data.champ(cc.value)) + ' × ' + cn.value + '명' : '없음'}`, 'sys'); TL.save(); render(); }; cc.onchange = upd; cn.onchange = upd; }
    const calcSel = TL.$('#sCalcC'); if (calcSel) calcSel.onchange = () => { calcTarget = calcSel.value; render(); };
    q('#sCalcRun', () => { const cid = TL.$('#sCalcC').value; const own = ownedCopies(cid); const need = own >= 3 ? 9 - own : 3 - own; const r = E.rolldown({ level: s.level, champId: cid, need, gold: +TL.$('#sCalcG').value || 0, otherHeld: (E.poolSize(TL.data.champ(cid).cost) || 0) - (s.pool[cid] || 0) - own, ownedHeld: own, sims: 2000 }); TL.$('#sCalcOut').innerHTML = r.error ? r.error : `${need}장 확보 확률 <b class="gold-t">${(r.p * 100).toFixed(1)}%</b>${r.avgGold != null ? ` · 성공 시 평균 ${r.avgGold.toFixed(0)}G / ${r.avgRolls.toFixed(1)}회` : ''} <span class="dim">(몬테카를로 ${r.sims}회, 같은 코스트 다른 챔피언 풀은 가득 찬 것으로 가정)</span>`; });
    const adj = (key, fn) => q(key, fn);
    adj('#adjGB', () => { const v = +TL.$('#adjG').value || 0; s.gold = Math.max(0, s.gold + v); log(`수동 보정: 골드 ${v >= 0 ? '+' : ''}${v}`, 'sys'); TL.save(); render(); });
    adj('#adjXB', () => { const v = Math.max(0, +TL.$('#adjX').value || 0); addXp(v); log(`수동 보정: XP +${v}`, 'sys'); TL.save(); render(); });
    adj('#adjHB', () => { const v = +TL.$('#adjH').value || 0; s.hp = Math.min(100, s.hp + v); log(`수동 보정: 체력 ${v >= 0 ? '+' : ''}${v}`, 'sys'); if (s.hp <= 0) return gameOver(); TL.save(); render(); });
    adj('#adjIB', () => { const id = TL.$('#adjI').value; s.items.push(id); log(`수동 보정: ${TL.data.itn(id)} 추가`, 'sys'); TL.save(); render(); });
  }
  function renderStart(el) {
    const hist = TL.state.simHistory;
    const avg = hist.length ? (TL.sum(hist.map(h => h.placement)) / hist.length).toFixed(2) : '-';
    el.innerHTML = `<div class="view-head"><div><h2>운영 시뮬레이터 <span class="muted small">Game Simulator</span></h2><p>1-1 조우자부터 끝까지 라운드를 진행하며 골드·레벨·리롤·배치·아이템·증강 판단을 연습해. (Set 19: 1-1 공동 선택 없음 — 조우자 + 시작 챔피언)</p></div></div>
    <div class="grid g2">
      <div class="panel"><h3>새 게임</h3>
        <div class="field"><label>1-1 조우자 (Set 19 라이브 ${TL.data.encounters().length}종)</label><select id="ngEnc"><option value="random">무작위 (실제 등장 확률)</option>${TL.data.encounters().map(e => `<option value="${e.id}">${TL.esc(TL.data.name(e))}${e.host ? ' — ' + TL.esc(e.hostKo || e.host) : ''} (${e.odds}%)</option>`).join('')}</select></div>
        <div class="field" style="margin-top:6px"><label>봇 난이도</label><select id="ngDiff">${Object.entries(BOT_DIFF).map(([k, v]) => `<option value="${k}" ${(TL.state.settings.botDiff || 'max') === k ? 'selected' : ''}>${v.ko}${v.gold ? ` — 라운드당 +${v.gold}G${v.xp ? ' +' + v.xp + 'XP' : ''} · 필요 재료 ${Math.round(v.comp * 100)}% · 무료 새로고침 ${v.rolls}회` : ' — 실제 게임과 같은 자원'}</option>`).join('')}</select><div class="tiny dim">강함·매우 강함은 실제 게임에 없는 <b>훈련용 보정</b>이야 (봇 운영 자체는 같음).</div></div>
        <div class="field" style="margin-top:6px"><label>전투 결과 처리</label><select id="ngMode"><option value="battle">실전 전투 (헥스 전투 엔진 · 관전 · 티어덱 봇)</option><option value="auto">자동 추정 (훈련용 전투력 모델)</option><option value="manual">수동 입력 (매 PvP마다 승/패 직접 입력)</option></select></div>
        <div class="row" style="margin-top:8px"><button class="primary" id="ngStart">1-1 조우자부터 시작</button></div>
        <div class="divider"></div>
        <h4>상황 시나리오로 시작</h4><div class="tiny">특정 상황(예: 4-1, 체력 35, 50G, Lv7)을 반복 연습. 보드/아이템은 해당 레벨의 실제 상점 확률로 무작위 생성.</div>
        <div class="fgrid" style="margin-top:6px"><div class="field"><label>스테이지</label><input type="number" id="scS" value="4" min="2" max="7"/></div><div class="field"><label>라운드</label><input type="number" id="scR" value="1" min="1" max="7"/></div><div class="field"><label>체력</label><input type="number" id="scH" value="35" min="1" max="100"/></div><div class="field"><label>골드</label><input type="number" id="scG" value="50" min="0" max="200"/></div><div class="field"><label>레벨</label><input type="number" id="scL" value="7" min="2" max="10"/></div><div class="field"><label>XP</label><input type="number" id="scX" value="0" min="0" max="80"/></div><div class="field"><label>연속(+승/−패)</label><input type="number" id="scK" value="0" min="-12" max="12"/></div></div>
        <div class="row" style="margin-top:6px"><button id="scStart">시나리오 시작</button>${[['3-2 표준', 3, 2, 70, 30, 5, 4, 0], ['4-1 롤다운', 4, 1, 55, 50, 7, 20, -1], ['4-1 체력35', 4, 1, 35, 50, 7, 0, -3], ['5-1 9레벨?', 5, 1, 60, 60, 8, 30, 2]].map(p => `<button class="sm" data-preset='${JSON.stringify(p.slice(1))}'>${p[0]}</button>`).join('')}</div>
      </div>
      ${TL.mp ? TL.mp.panelHTML() : ''}
      <div class="panel"><h3>지난 시뮬레이션 <span class="pill">${hist.length}게임 · 평균 ${avg}위</span></h3>
        <div class="scroll" style="max-height:420px">${hist.length ? `<table class="table"><thead><tr><th>날짜</th><th>순위</th><th>종료</th><th>Lv</th><th>특성</th><th>리롤/XP 지출</th><th>이자 합</th></tr></thead><tbody>${hist.map(h => `<tr><td>${TL.fmtDate(h.date)}</td><td><b class="${h.placement <= 4 ? 'green-t' : 'red-t'}">${h.placement}</b></td><td>${h.end}</td><td>${h.level}</td><td class="tiny">${TL.esc(h.traits.join(', '))}</td><td>${h.stats.rollGold}G / ${h.stats.xpGold}G</td><td>${h.stats.interest}G</td></tr>`).join('')}</tbody></table>` : '<div class="empty">아직 완료한 게임이 없어.</div>'}</div>
      </div>
    </div>`;
    const tOpt = () => { const df = TL.$('#ngDiff'); if (df) TL.state.settings.botDiff = df.value; };
    TL.$('#ngStart').onclick = () => { tOpt(); newGame({ combatMode: TL.$('#ngMode').value, encounter: TL.$('#ngEnc').value }); TL.save(); render(); };
    TL.$('#scStart').onclick = () => { const sc = { stage: TL.clamp(+TL.$('#scS').value, 2, 7), round: TL.clamp(+TL.$('#scR').value, 1, 7), hp: TL.clamp(+TL.$('#scH').value, 1, 100), gold: TL.clamp(+TL.$('#scG').value, 0, 300), level: TL.clamp(+TL.$('#scL').value, 2, 10), xp: TL.clamp(+TL.$('#scX').value, 0, 80), streak: TL.clamp(+TL.$('#scK').value, -12, 12) }; if (E.roundType(sc.stage, sc.round) === 'carousel') sc.round++; tOpt(); newGame({ combatMode: TL.$('#ngMode').value, scenario: sc, encounter: TL.$('#ngEnc').value }); TL.save(); render(); };
    if (TL.mp) TL.mp.bindPanel(render);
    TL.$$('[data-preset]').forEach(b => b.onclick = () => { const [st, r, h, g, l, x, k] = JSON.parse(b.dataset.preset); TL.$('#scS').value = st; TL.$('#scR').value = r; TL.$('#scH').value = h; TL.$('#scG').value = g; TL.$('#scL').value = l; TL.$('#scX').value = x; TL.$('#scK').value = k; });
  }
  function review() {
    const s = S(); if (!s) return;
    const st = s.stats; const gs = st.goldStarts; const avgGold = gs.length ? (TL.sum(gs.map(x => x.g)) / gs.length).toFixed(1) : '-';
    const bench = [['4', '2-1 (보드가 이길 수 있을 때)'], ['5', '2-5 (2-1에 4레벨을 갔다면)'], ['6', '3-2'], ['7', '3-5 (레벨업 후 30G↑, 패배 중이면 40G↑) 또는 3-7'], ['8', '4-1/4-2 (롤다운) 또는 4-5/5-1'], ['9', '2성 탱커+2성 캐리 확보 후 (4코스트 보드)']];
    const hit = lv => s.levelLog.find(x => x.level === +lv)?.r || '-';
    const pvp = s.history.filter(h => h.type === 'pvp');
    TL.modal(`복기 · ${s.placement ? s.placement + '위' : rid() + ' 진행 중'}`, `
      <div class="kpis"><div class="kpi"><span>순위</span><b class="gold-t">${s.placement ?? '-'}</b></div><div class="kpi"><span>PvP 전적</span><b>${st.wins}승 ${st.losses}패</b></div><div class="kpi"><span>받은 피해</span><b>${st.damage}</b></div><div class="kpi"><span>이자 합계</span><b>${st.interest}G</b></div><div class="kpi"><span>연속 보너스</span><b>${st.streakGold}G</b></div><div class="kpi"><span>리롤 지출</span><b>${st.rollGold}G</b><small>${st.rolls}회</small></div><div class="kpi"><span>XP 지출</span><b>${st.xpGold}G</b><small>${st.xpBuys}회</small></div><div class="kpi"><span>라운드 시작 평균 골드</span><b>${avgGold}</b></div></div>
      <h4>레벨 타이밍 vs 일반 가이드</h4><table class="table"><thead><tr><th>레벨</th><th>내 도달</th><th>참고 타이밍 (tft.ninja leveling 가이드, Set 18)</th></tr></thead><tbody>${bench.map(([l, t]) => `<tr><td>Lv${l}</td><td><b>${hit(l)}</b></td><td class="tiny">${t}</td></tr>`).join('')}</tbody></table>
      <h4>판단 포인트 기록</h4>${s.decisions.length ? s.decisions.map(d => `<div class="tiny" style="margin-bottom:4px"><b class="gold-t">${d.r}</b> ${TL.esc(d.q)}<br>→ ${TL.esc(d.note || '(메모 없음)')} ${d.hp != null ? `<span class="dim">(체력 ${d.hp}, ${d.gold}G, Lv${d.level})</span>` : ''}</div>`).join('') : '<div class="tiny">기록 없음</div>'}
      <h4>PvP 결과 (훈련용 전투력 추정)</h4><div class="scroll" style="max-height:200px"><table class="table"><thead><tr><th>라운드</th><th>결과</th><th>피해</th><th>내/상대 전투력</th><th>추정 승률</th><th>골드</th><th>Lv</th></tr></thead><tbody>${pvp.map(h => `<tr><td>${h.r}</td><td class="${h.result === 'win' ? 'green-t' : 'red-t'}">${h.result === 'win' ? '승' : '패'}</td><td>${h.dmg || ''}</td><td>${h.me} / ${h.opp}</td><td>${Math.round(h.p * 100)}%</td><td>${h.gold}</td><td>${h.level}</td></tr>`).join('')}</tbody></table></div>
      <div class="notice tiny" style="margin-top:8px">체크: ① 50G 이상을 오래 들고 있었는지(초과 골드는 이자 없음) ② 롤다운 전 레벨을 먼저 올렸는지 ③ 체력 40 이하에서 지출을 미루지 않았는지 ④ 판단 포인트 메모와 실제 행동이 일치했는지.</div>`);
  }
  let mouse = [-1, -1]; document.addEventListener('pointermove', e => { mouse = [e.clientX, e.clientY]; }, { passive: true, capture: true });
  const under = () => document.elementFromPoint(...mouse)?.closest('#sBoard [data-uid][draggable=true],#sBench [data-uid][draggable=true]')?.dataset.uid; // the champion under the pointer
  V.hotkey = e => {
    const s = S(); if (!s) return;
    if (scoutTarget != null && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) {
      if (e.key === 'Escape' || e.key === ' ') { e.preventDefault(); return scout(null); }
      const to = { [keyOf('prev')]: -1, [keyOf('next')]: 1 }[e.key.toLowerCase()]; if (to) { e.preventDefault(); return scout(scoutNeighbor(scoutTarget, to)); }
    }
    const k = e.key.toLowerCase();
    if (k === keyOf('emote') && TL.ingame.canEmote()) { e.preventDefault(); TL.ingame.emoteWheel(); }
    else if (k === keyOf('roll')) { e.preventDefault(); reroll(); }
    else if (k === keyOf('xp')) { e.preventDefault(); buyXp(); }
    else if (k === keyOf('sell') && under()) { e.preventDefault(); sell(under()); }
    else if (k === keyOf('field') && under()) { e.preventDefault(); const id = under(), u = findU(id), at = l => l.find(p => !s.board.some(x => x.pos === p) && !(s.objs || []).some(x => x.pos === p)); if (!u) return; if (s.board.includes(u)) { const slot = benchFree(); if (slot >= 0) moveUnit(id, { zone: 'bench', slot }); } else { const far = (TL.data.champ(u.champ).stats?.range || 1) > 1, pos = at((far ? [3, 2, 1, 0] : [0, 1, 2, 3]).flatMap(row => [3, 2, 4, 1, 5, 0, 6].map(c => row * 7 + c))); if (pos != null) moveUnit(id, { zone: 'board', pos }); } }
  };
  V.render = render;
  V.practice = practice; V._api = { timeUp, surrenderNow, mpGoLocal, grantChamp, tdLoot, tdTake, botResult, afterCombat: (trk, win, pc) => applyTrack({ trk }, win, pc), botItems, botBoardBuild, holder, augIds, augBuffs, botAugment, botGrants, botTurn, startBattle, openOrb, openAnvil, takeCarousel, possibleOpponents, interestOf, augFire, touchCarousel, fightNow: () => ({ res: liveRes, duels, dead: pos => { const x = liveRes?.units.find(u => u.side === 'P' && u.startPos === pos && u.champ && !u.clone); return !x || !!livePlayer?.nodes[x.id]?.classList.contains('dead'); } }), openTeams: openMyTeams, openSettings, gameOver, boutOf, watched: () => W, randChamp, checkUnlocks, newGame, genCarousel, startPlanning, battleBoard, buy, reroll, buyXp, sell, fight, merge, useCons, refreshShop, itemPool, render, pickCarousel, genAugOffer, pickAug, resolvePvp, moveUnit, equipFromBench, nextRound, power, finishBattle, botBoard, botWants, botRerollTargets, botRerollComplete, botDeckSupplyPenalty, botTargetLevel, botChooseDeck, botChampCandidates, botRollShop, botActiveTraits, botActiveTraitCount, botBoardValue, botFlexGain, botUnlockCheck, botCombatProgress, showChampionUnlock, targetPartyPlannerHTML, unlockPanelHTML, targetUnlockProgress, pickOpp, possibleOpponents, assignDecks, mpHostStart, mpStart, mpTryResolve, mpGoLocal, combatTick, useCons, syncHeartsteelBias, syncPersistentAugments, buildInstrumentShop, sanitizeInstrumentShop, maxTeamSlots, usedTeamSlots, pvpLossDamage, registerAugmentEffects, fireAug, applyTrack, battleTrack, openOrb, augBuffs, income };
  V.cheat = cheatText;
  V.beatsNeed = beatsNeed; TL.views.sim = V;
})(window.TL);
