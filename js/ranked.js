/* Ranked Queue — TFT-style ranked ladder and tier-matched strategy bots */
'use strict';
(function (TL) {
  const V = {};
  const DIVS = ['IV', 'III', 'II', 'I'];
  const TIERS = [
    { key: 'iron', ko: '아이언', en: 'Iron', img: 'Iron' },
    { key: 'bronze', ko: '브론즈', en: 'Bronze', img: 'Bronze' },
    { key: 'silver', ko: '실버', en: 'Silver', img: 'Silver' },
    { key: 'gold', ko: '골드', en: 'Gold', img: 'Gold' },
    { key: 'platinum', ko: '플래티넘', en: 'Platinum', img: 'Platinum' },
    { key: 'emerald', ko: '에메랄드', en: 'Emerald', img: 'Emerald' },
    { key: 'diamond', ko: '다이아몬드', en: 'Diamond', img: 'Diamond' },
    { key: 'master', ko: '마스터', en: 'Master', img: 'Master' },
    { key: 'grandmaster', ko: '그랜드마스터', en: 'Grandmaster', img: 'Grandmaster' },
    { key: 'challenger', ko: '챌린저', en: 'Challenger', img: 'Challenger' }
  ];
  const LADDER = [];
  TIERS.slice(0, 7).forEach(t => DIVS.forEach(d => LADDER.push({ tier: t.key, ko: t.ko, en: t.en, division: d, image: t.img })));
  TIERS.slice(7).forEach(t => LADDER.push({ tier: t.key, ko: t.ko, en: t.en, division: null, image: t.img }));
  const DDragon = 'https://ddragon.leagueoflegends.com/cdn/16.24.1/img/tft-regalia/';
  const CommunityDragon = 'https://raw.communitydragon.org/16.11/game/assets/ux/tftmobile/particles/tft_regalia_';
  const NAMES = ['은하수산책', '롤체연구원', '별빛주머니', '모루장인', '새벽롤러', '황금고래', '전략가꿈나무', '프리즘수집가', '고밸류탐험가', '리롤은과학', '초밥은내꺼', '배치의신'];
  // Provisional LP payout follows the published rule: top four can gain LP; 5th–8th gain none.
  const LP_PROVISIONAL = [100, 85, 70, 55, 0, 0, 0, 0];
  // Hidden placement score still distinguishes 5th–8th when assigning the starting tier.
  // Exact provisional tier formula is not published; these are simulator tuning weights.
  const PLACEMENT_SCORE = [100, 85, 70, 55, 40, 25, 10, 0];
  const LP_MATCH = [50, 35, 25, 15, -10, -20, -30, -40];
  const RANKED_SEASON = 'Set 19 · Prismatic Tour';
  // Placement scoring is simulator tuning, not a published Riot formula.
  // Five 1st places land in Gold IV; consistently lower placements settle lower.
  function provisionalRankIndex(points, games = 5) {
    const avg = Math.max(0, Math.min(100, Number(points) / Math.max(1, Number(games) || 1)));
    if (avg >= 95) return 12; // Gold IV
    if (avg >= 85) return 10; // Silver II
    if (avg >= 75) return 8;  // Silver IV
    if (avg >= 65) return 6;  // Bronze II
    if (avg >= 50) return 4;  // Bronze IV
    if (avg >= 35) return 3;  // Iron I
    if (avg >= 15) return 2;  // Iron II
    if (avg > 0) return 1;    // Iron III
    return 0;                 // Iron IV
  }
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const P = (online = TL.online?.rank()) => { // signed in: the rank kept online; else the one of this device against AI
    if (!TL.state.ranked) TL.state.ranked = {};
    const p = online || TL.state.ranked;
    if (!Number.isFinite(p.rankIndex)) p.rankIndex = 2; // provisional start: Iron II
    if (!Number.isFinite(p.lp)) p.lp = 0;
    if (!Number.isFinite(p.placementsPlayed)) p.placementsPlayed = 0;
    if (!Number.isFinite(p.provisionalPoints)) p.provisionalPoints = 0;
    if (!Number.isFinite(p.mmr)) p.mmr = 650;
    if (!Array.isArray(p.history)) p.history = [];
    if (!p.stats) p.stats = { games: 0, top4: 0, wins: 0, placeSum: 0 };
    if (!Number.isFinite(p.stats.games)) p.stats.games = 0;
    if (!Number.isFinite(p.stats.top4)) p.stats.top4 = 0;
    if (!Number.isFinite(p.stats.wins)) p.stats.wins = 0;
    if (!Number.isFinite(p.stats.placeSum)) p.stats.placeSum = 0;
    // Re-score an unfinished placement series when upgrading from the older 0-point
    // bottom-four scoring table. Completed placement ranks are left untouched.
    if (p.provisionalScoreVersion !== 3) {
      if (p.placementsPlayed > 0 && p.placementsPlayed < 5) {
        const previous = p.history.filter(h => h.provisional && Number(h.place) >= 1 && Number(h.place) <= 8).slice(0, p.placementsPlayed);
        if (previous.length === p.placementsPlayed) p.provisionalPoints = previous.reduce((sum, h) => sum + PLACEMENT_SCORE[Number(h.place) - 1], 0);
        else { p.placementsPlayed = 0; p.provisionalPoints = 0; }
      }
      p.provisionalScoreVersion = 3;
    }
    p.season = RANKED_SEASON;
    return p;
  };
  const rankAt = i => LADDER[clamp(Math.floor(Number(i) || 0), 0, LADDER.length - 1)];
  const rankLabel = i => {
    const r = rankAt(i);
    return r.ko + (r.division ? ' ' + r.division : '');
  };
  const tierIndex = key => TIERS.findIndex(t => t.key === key);
  const iconUrl = key => DDragon + (TIERS.find(t => t.key === key)?.img || 'Iron') + '.png';
  function iconHTML(key, size, alt) {
    const t = TIERS.find(x => x.key === key) || TIERS[0];
    const src = iconUrl(t.key);
    const fallback = CommunityDragon + t.key + '.png';
    return '<span class="rank-crest" style="--rank-crest-size:' + (size || 92) + 'px">' +
      '<img src="' + src + '" alt="' + TL.esc(alt || t.ko) + '" loading="lazy" onerror="if(!this.dataset.fallback){this.dataset.fallback=\'1\';this.src=\'' + fallback + '\'}else{this.style.display=\'none\';this.nextElementSibling.style.display=\'grid\'}">' +
      '<span class="rank-crest-fallback" aria-hidden="true">' + TL.esc(t.ko.slice(0, 1)) + '</span></span>';
  }
  function labelHTML(i) {
    const r = rankAt(i);
    return '<span class="rank-name rank-' + r.tier + '">' + rankLabel(i) + '</span>';
  }
  function nextCutoffText(i) {
    if (i < 28) return '다음 구간까지 ' + (100 - P().lp) + ' LP';
    if (i === 28) return '그랜드마스터 가상 기준: 400 LP';
    if (i === 29) return '챌린저 가상 기준: 800 LP';
    return '최상위 가상 리그';
  }
  function skillForRank(i) {
    return clamp(0.18 + (clamp(i, 0, 30) / 30) * 0.72, 0.16, 0.91);
  }
  function nearestRankForSkill(skill) {
    let best = 2, dist = Infinity;
    for (let i = 0; i < LADDER.length; i++) {
      const d = Math.abs(skillForRank(i) - skill);
      if (d < dist) { dist = d; best = i; }
    }
    return best;
  }
  function assignBots(sim) {
    if (!sim || !sim.rankedSession) return;
    const p = P();
    const center = p.placementsPlayed < 5 ? 2 : p.rankIndex;
    const names = NAMES.slice().sort(() => Math.random() - 0.5); // everybody has their own
    sim.bots.forEach((b, i) => {
      // Rank labels and actual decision accuracy must stay in sync.
      const roll = Math.random();
      const offset = roll < 0.06 ? -2 : roll < 0.12 ? 2 : roll < 0.27 ? -1 : roll < 0.42 ? 1 : 0;
      const botRank = clamp(center + offset, 0, 30);
      const skill = clamp(skillForRank(botRank) + (Math.random() - 0.5) * 0.025, 0.12, 0.96);
      b.skill = skill;
      b.rankedBot = true;
      b.rankIndex = botRank;
      b.rankLabel = rankLabel(botRank);
      b.name = names[i % names.length] + ' · AI (' + b.rankLabel + ')';
      b.style = skill < 0.32 ? 'flex' : skill < 0.58 ? (Math.random() < 0.5 ? 'econ' : 'tempo') : (Math.random() < 0.72 ? 'econ' : 'tempo');
    });
    sim.rankedSession.matchRankIndex = center;
    sim.rankedSession.botSkills = sim.bots.map(b => ({ name: b.name, rankIndex: b.rankIndex, skill: +b.skill.toFixed(3) }));
  }
  function updateApex(p) {
    if (p.rankIndex >= 28) {
      if (p.rankIndex === 28 && p.lp >= 400) p.rankIndex = 29;
      if (p.rankIndex === 29 && p.lp >= 800) p.rankIndex = 30;
      if (p.rankIndex === 30 && p.lp < 800) p.rankIndex = 29;
      if (p.rankIndex === 29 && p.lp < 400) p.rankIndex = 28;
    }
  }
  function applyLP(p, delta) {
    p.rankIndex = clamp(Number(p.rankIndex) || 0, 0, LADDER.length - 1);
    p.lp = Math.max(0, Number(p.lp) || 0);
    let next = p.lp + delta;
    if (next >= 100 && p.rankIndex < 28) {
      while (next >= 100 && p.rankIndex < 28) { next -= 100; p.rankIndex++; }
      p.lp = next;
      updateApex(p);
      return;
    }
    if (next < 0) {
      if (p.rankIndex >= 28) {
        // Apex tiers use a regional leaderboard cutoff in the live game.
        // The offline ladder approximates that with the displayed simulator cutoffs.
        p.lp = 0;
        if (p.rankIndex === 30) p.rankIndex = 29;
        else if (p.rankIndex === 29) p.rankIndex = 28;
        return;
      }
      const currentIndex = clamp(Number(p.rankIndex) || 0, 0, LADDER.length - 1);
      const current = rankAt(currentIndex);
      const lower = currentIndex > 0 ? rankAt(currentIndex - 1) : null;
      if (lower && current.tier === lower.tier) {
        p.rankIndex = currentIndex - 1;
        p.lp = clamp(100 + next, 0, 99);
      } else {
        // Tier demotion is protected; division demotion remains possible.
        // Iron IV is the floor and can never become a negative ladder index.
        p.rankIndex = currentIndex;
        p.lp = 0;
      }
      return;
    }
    p.lp = next;
    updateApex(p);
  }
  function resultName(place) { return place === 1 ? '우승' : place <= 4 ? 'TOP 4' : '하위 4'; }
  function recordResult(sim) {
    if (!sim || !sim.rankedSession || sim.rankedSession.applied) return false;
    const online = !!sim.rankedSession.online, p = P(online ? TL.online?.rank() : null);
    const place = clamp(Number(sim.placement) || 8, 1, 8);
    const provisional = p.placementsPlayed < 5;
    const beforeIndex = p.rankIndex;
    const beforeLP = p.lp;
    let delta = 0;
    if (provisional) {
      delta = LP_PROVISIONAL[place - 1];
      p.provisionalPoints += PLACEMENT_SCORE[place - 1];
      p.placementsPlayed++;
      if (p.placementsPlayed >= 5) {
        p.rankIndex = provisionalRankIndex(p.provisionalPoints, p.placementsPlayed);
        p.lp = 0;
      }
    } else {
      delta = LP_MATCH[place - 1];
      applyLP(p, delta);
      p.mmr = clamp(p.mmr + ([26, 18, 10, 4, -7, -14, -22, -30][place - 1]), 100, 4000);
    }
    p.stats.games++;
    p.stats.placeSum += place;
    if (place <= 4) p.stats.top4++;
    if (place === 1) p.stats.wins++;
    const afterIndex = p.rankIndex;
    const entry = {
      id: sim.id, date: new Date().toISOString(), patch: TL.data.patch().currentDataPatch || '19.2',
      place: place, result: resultName(place), provisional: provisional, lpDelta: delta,
      beforeIndex: beforeIndex, afterIndex: afterIndex, beforeLP: beforeLP, afterLP: p.lp,
      provisionalScoreDelta: provisional ? PLACEMENT_SCORE[place - 1] : 0,
      botRanks: (sim.rankedSession.botSkills || []).map(b => b.rankIndex)
    };
    p.history.unshift(entry);
    p.history = p.history.slice(0, 100);
    sim.rankedSession.applied = true;
    sim.rankedSession.result = entry;
    p.activeMatchId = null;
    if (online) TL.online?.done(sim, entry, p); else TL.state.ranked = p;
    TL.save();
    const lpText = provisional
      ? `배치 점수 +${PLACEMENT_SCORE[place - 1]} · LP ${delta > 0 ? '+' + delta : '변동 없음'}`
      : (delta > 0 ? '+' : '') + delta + ' LP';
    const promoted = afterIndex > beforeIndex;
    const demoted = afterIndex < beforeIndex;
    TL.toast(place + '위 · ' + lpText + (promoted ? ' · 승급!' : demoted ? ' · 강등' : ''), promoted ? 'ok' : place <= 4 ? 'ok' : 'err');
    return true;
  }
  function progressHTML(p) {
    if (p.placementsPlayed < 5) {
      const pct = p.placementsPlayed / 5 * 100;
      return '<div class="rank-progress"><div class="rank-progress-head"><span>배치고사 진행</span><b>' + p.placementsPlayed + ' / 5</b></div>' +
        '<div class="rank-progress-track"><i style="width:' + pct + '%"></i></div>' +
        '<div class="rank-progress-foot"><span>배치 점수 ' + p.provisionalPoints + '</span><span>5경기 후 티어 확정</span></div></div>';
    }
    const pct = p.rankIndex < 28 ? clamp(p.lp, 0, 100) : p.rankIndex === 28 ? clamp(p.lp / 4, 0, 100) : p.rankIndex === 29 ? clamp((p.lp - 400) / 4, 0, 100) : 100;
    return '<div class="rank-progress"><div class="rank-progress-head"><span>' + (p.rankIndex < 28 ? '다음 구간 진행도' : '상위 티어 진행도') + '</span><b>' + p.lp + ' LP</b></div>' +
      '<div class="rank-progress-track"><i style="width:' + pct + '%"></i></div>' +
      '<div class="rank-progress-foot"><span>' + nextCutoffText(p.rankIndex) + '</span><span>' + (p.rankIndex < 28 ? (100 - p.lp) + ' LP 남음' : '지역 순위 대신 가상 컷 사용') + '</span></div></div>';
  }
  function historyHTML(p) {
    if (!p.history.length) return '<div class="empty">랭크 게임 기록이 아직 없어.</div>';
    return '<div class="rank-history">' + p.history.slice(0, 10).map(h => {
      const r = rankAt(h.afterIndex);
      const scoreDelta = h.provisional ? (h.provisionalScoreDelta ?? h.lpDelta ?? 0) : 0;
      const delta = h.provisional ? (scoreDelta ? '+' + scoreDelta + '점' : '변동 없음') : (h.lpDelta > 0 ? '+' : '') + h.lpDelta + ' LP';
      return '<div class="rank-history-row"><div class="rank-history-icon">' + iconHTML(r.tier, 34, r.ko) + '</div>' +
        '<div class="rank-history-main"><b>' + h.place + '위 · ' + resultName(h.place) + '</b><small>' + TL.esc(new Date(h.date).toLocaleDateString('ko-KR')) + ' · ' + (h.provisional ? '배치고사' : rankLabel(h.beforeIndex) + ' → ' + rankLabel(h.afterIndex)) + '</small></div>' +
        '<strong class="' + (h.provisional ? (scoreDelta ? 'positive' : '') : h.lpDelta > 0 ? 'positive' : h.lpDelta < 0 ? 'negative' : '') + '">' + delta + '</strong></div>';
    }).join('') + '</div>';
  }
  function activeMatch() {
    const s = TL.state.sim;
    return !!(s && s.rankedSession && !s.rankedSession.applied && s.phase !== 'over');
  }
  function startMatch() {
    if (activeMatch()) { TL.go('sim'); return; }
    if (TL.state.sim && TL.state.sim.phase !== 'over' && !TL.state.sim.rankedSession) {
      TL.modal('진행 중인 일반 게임', '<p>일반 게임을 종료하고 새 랭크 게임을 시작할까? 기존 게임은 랭크 결과에 반영되지 않아.</p>', {
        buttons: [
          { label: '취소' },
          { label: '랭크 시작', cls: 'primary', onClick: launchMatch }
        ]
      });
      return;
    }
    launchMatch();
  }
  function launchMatch() {
    const api = TL.views.sim && TL.views.sim._api;
    if (!api || typeof api.newGame !== 'function') { TL.toast('시뮬레이터를 불러오지 못했어.', 'err'); return; }
    api.newGame({ combatMode: 'battle', encounter: 'random', ranked: true, botDiff: 'normal' });
    const p = P();
    p.activeMatchId = TL.state.sim.id;
    TL.state.sim.rankedSession.matchRankIndex = p.placementsPlayed < 5 ? 2 : p.rankIndex;
    TL.state.sim.timerOn = TL.state.settings.simTimer !== false;
    TL.save();
    TL.go('sim');
  }
  function render() {
    const p = P();
    const provisional = p.placementsPlayed < 5;
    const r = rankAt(provisional ? 2 : p.rankIndex);
    const active = activeMatch();
    const s = TL.state.sim;
    const recent = p.history.length ? p.history.slice(0, 5).map(x => x.place) : [];
    const avg = p.stats.games ? (p.stats.placeSum / p.stats.games).toFixed(2) : '-';
    const top4 = p.stats.games ? Math.round(p.stats.top4 / p.stats.games * 100) + '%' : '-';
    const btnText = active ? '진행 중인 랭크 게임 이어하기' : '랭크 게임 시작';
    const btnDisabled = !active && !!(s && s.rankedSession && s.phase === 'over' && !s.rankedSession.applied);
    const latest = p.history[0];
    TL.$('#view-ranked').innerHTML =
      '<div class="view-head"><div><h2>랭크 게임 <span class="muted small">Ranked Ladder</span></h2><p>7명의 티어 매칭 AI와 실전 전투로 순위를 겨루고 LP를 올려.</p></div>' +
      '<span class="pill purple">19.2 · 세트 19</span></div>' +
      '<div class="rank-hero panel"><div class="rank-hero-art">' + iconHTML(r.tier, 148, r.ko) + '</div>' +
      '<div class="rank-hero-info"><div class="rank-eyebrow">' + (provisional ? 'PROVISIONAL · 배치 진행 중' : 'CURRENT RANK · 현재 티어') + '</div>' +
      '<h2>' + (provisional ? rankLabel(2) : rankLabel(p.rankIndex)) + '</h2>' +
      '<div class="rank-lp-line"><span class="rank-lp-token">LP</span><strong>' + (provisional ? p.provisionalPoints : p.lp) + '</strong><span>' + (provisional ? '배치 점수' : 'League Points') + '</span></div>' +
      progressHTML(p) +
      '<div class="tiny rank-note">' + (provisional ? '첫 랭크 시즌은 아이언 II에서 시작해. 5경기를 마치면 결과를 바탕으로 티어를 배정해.' : '100 LP를 넘기면 승급전 없이 자동으로 다음 구간으로 올라가고 남은 LP가 이월돼.') + '</div></div>' +
      '<div class="rank-hero-action"><button class="primary rank-queue" id="rankQueue">' + btnText + '</button>' +
      '<small>' + (active ? '게임이 진행 중이야. 시뮬레이터로 돌아가.' : '나 1명 + 티어에 맞춘 AI 7명') + '</small></div></div>' +
      '<div class="grid g4 rank-stats">' +
      '<div class="kpi"><span>랭크 게임</span><b>' + p.stats.games + '</b></div>' +
      '<div class="kpi"><span>평균 순위</span><b>' + avg + '</b></div>' +
      '<div class="kpi"><span>TOP 4 비율</span><b>' + top4 + '</b></div>' +
      '<div class="kpi"><span>1등</span><b>' + p.stats.wins + '</b></div></div>' +
      '<div class="grid g2 rank-bottom">' +
      '<div class="panel"><div class="row between"><h3>최근 랭크 기록</h3><span class="pill">' + p.history.length + ' 경기</span></div>' + historyHTML(p) + '</div>' +
      '<div class="panel"><h3>랭크 시스템</h3><div class="rank-rules">' +
      '<div><b>배치고사</b><span>첫 5경기 · 아이언 II에서 시작 · 하위 4위 LP 손실 없음</span></div>' +
      '<div><b>LP 획득/손실</b><span>1~4위는 LP를 잃지 않고, 5~8위는 LP를 얻지 않아.</span></div>' +
      '<div><b>승급</b><span>100 LP 도달 시 자동 승급 · 승급전 없음 · 잔여 LP 이월</span></div>' +
      '<div><b>상대 AI</b><span>현재 티어 수준에 맞춰 운영 판단의 정확도와 실수율을 조절해.</span></div>' +
      '</div><p class="tiny dim">라이엇은 세부 순위별 LP 수치와 상위 티어의 지역별 컷을 공개하지 않아. 이 시뮬레이터의 LP 수치와 마스터 이상 컷은 게임 밸런스를 위한 근사 모델이야.</p>' +
      '<p class="tiny dim">상대는 실제 유저가 아니라 AI야. 메타 조합, 아이템 궁합, 이자·레벨 타이밍, 리롤·증강 선택, 챔피언 풀 경합을 판단하고 실전 전투 엔진으로 싸워.</p></div></div>';
    const q = TL.$('#rankQueue');
    if (q) q.onclick = startMatch;
  }
  V.render = render;
  V.assignBots = assignBots;
  V.recordResult = recordResult;
  V.rankAt = rankAt;
  V.rankLabel = rankLabel;
  V.iconHTML = iconHTML;
  V.startMatch = startMatch;
  V._api = {
    profile: P, applyLP, provisionalRankIndex, skillForRank, assignBots, recordResult,
    provisionalLPForPlace: place => LP_PROVISIONAL[clamp(Math.floor(Number(place) || 1), 1, 8) - 1],
    provisionalScoreForPlace: place => PLACEMENT_SCORE[clamp(Math.floor(Number(place) || 1), 1, 8) - 1]
  };
  TL.views.ranked = V; TL.ranked = Object.assign(TL.ranked || {}, { ART: TIERS.map(t => DDragon + t.img + '.png') });
})(window.TL);
