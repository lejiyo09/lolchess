/* Meta Comps — two live sources:
   · 티어덱 (data/tier-decks.json, Blitz.gg analyzed comps): lolchess-style tier list, level-by-level boards with real hex
     positions, per-unit item builds (3-item trios + avg placement), augments, carousel priority, leveling / roll timing.
   · 통계 덱 (data/meta-comps.json, tft.ninja): play statistics, core/flex, item tables, variants, pivots. */
'use strict';
(function (TL) {
  const V = {};
  let f = { q: '', tier: 'all', style: 'all', sort: 'adjAvp', showHidden: true }, open = {};
  let shapeSel = {}; // stats-deck board picker: slug → boardShape index or 'full'
  let tab = 'tier', tf = { q: '', style: 'all', rank: 'DIAMOND+' }, tdOpen = {}; // tdOpen[id] = selected level key ('early' | '4'..'10' | 'final')
  const pct = x => (x == null ? '-' : (x * 100).toFixed(x < 0.1 ? 1 : 0) + '%');
  const STYLE = { 'high-roll': '하이롤', consistent: '안정형', reroll: '리롤' };

  function list(M) {
    const q = f.q.trim().toLowerCase();
    return M.comps.filter(c => (f.showHidden || !c.hiddenByDefault) && (f.tier === 'all' || c.tier === f.tier)
      && (f.style === 'all' || (f.style === 'reroll' ? c.isReroll : c.style === f.style))
      && (!q || c.name.toLowerCase().includes(q) || c.units.some(u => { const ch = TL.data.champ(u.champ); return ch && (ch.name.toLowerCase().includes(q) || (ch.nameKo || '').includes(q)); })
        || TL.data.koLabel(c.name).includes(q) || c.traits.some(t => t.name.toLowerCase().includes(q) || TL.data.tn(t.name).includes(q)) || c.units.some(u => u.items.some(i => { const it = TL.data.item(i); return it && ((it.nameKo || '').includes(q) || it.name.toLowerCase().includes(q)); }))))
      .sort((a, b) => f.sort === 'playRate' ? b.playRate - a.playRate : f.sort === 'top4' ? b.top4 - a.top4 : f.sort === 'win' ? b.win - a.win : (a.adjAvp ?? a.avp ?? 9) - (b.adjAvp ?? b.avp ?? 9));
  }
  function unitHTML(u) {
    const c = TL.data.champ(u.champ); if (!c) return '';
    return `<div class="mc-u" title="${TL.esc(TL.data.name(c) + ' · ' + c.traits.map(TL.data.tn).join(', ') + (u.role ? '\n역할: ' + ({ carry: '캐리', tank: '탱커', fighter: '전사' }[u.role] || u.role) : '') + (u.threeStarRate != null ? '\n3성 비율 ' + pct(u.threeStarRate) : ''))}">${u.star3 ? TL.ui.stars(3) : ''}${TL.ui.champ(c)}${u.priority ? `<span class="prio" title="아이템 우선순위">${u.priority}</span>` : ''}<span class="uitems">${u.items.map(i => TL.ui.item(i)).join('')}</span><span class="un">${TL.esc(TL.data.name(c))}</span></div>`;
  }
  function delta(d, invert) { if (d == null) return ''; const good = invert ? d < 0 : d > 0; return `<span class="${good ? 'delta-good' : 'delta-bad'}">${d > 0 ? '+' : ''}${d.toFixed(2)}</span>`; }
  /* stats decks (tft.ninja) carry no hex positions → borrow them from the most similar Blitz tier deck, role-based for the rest */
  function borrowPositions(ids) {
    const T = TL.data.tierDecks(); const set = new Set(ids); let best = null;
    (T ? T.decks : []).forEach(d => { const boards = [d.final, ...Object.values(d.levels).map(l => l.board)];
      boards.forEach(b => { const hit = b.filter(x => set.has(x.champ)).length; const score = hit * 10 - Math.abs(b.length - ids.length); if (hit && (!best || score > best.score)) best = { d, b, hit, score }; }); });
    const used = new Set(); const pos = {};
    if (best) best.b.forEach(x => { if (set.has(x.champ) && pos[x.champ] == null && !used.has(x.pos)) { pos[x.champ] = x.pos; used.add(x.pos); } });
    const rest = placeUnits(ids.filter(id => pos[id] == null).map(id => ({ champ: id, items: [] })), used);
    rest.forEach(u => { if (u.pos != null) pos[u.champ] = u.pos; });
    return { pos, src: best ? { title: deckTitle(best.d), hit: best.hit } : null };
  }
  function shapeBoard(c) {
    const k = shapeSel[c.slug] ?? (c.boardShapes.length ? c.boardShapes.length - 1 : 'full');
    const ids = k === 'full' ? c.units.map(u => u.champ) : (c.boardShapes[k]?.units || []);
    const { pos, src } = borrowPositions(ids); const it = Object.fromEntries(c.units.map(u => [u.champ, u]));
    const units = ids.filter(id => pos[id] != null).map((id, i) => ({ id: 'ms' + i, champ: id, pos: pos[id], star: it[id]?.star3 ? 3 : 2, items: (it[id]?.items || []).filter(x => TL.data.item(x)) }));
    return { k, units, src, n: ids.length };
  }
  function shapeHTML(c) {
    const sb = shapeBoard(c);
    return `<h4>레벨별 배치 <span class="tiny">(인원 수 = 레벨, 참고용)</span></h4>
      <div class="td-tabs">${c.boardShapes.map((b, i) => `<button class="xs ${sb.k === i ? 'gold' : ''}" data-shape="${TL.esc(c.slug)}|${i}" title="평균 ${b.avp ?? '-'}등 · ${pct(b.share)}">${b.count}명</button>`).join('')}<button class="xs ${sb.k === 'full' ? 'gold' : ''}" data-shape="${TL.esc(c.slug)}|full">덱 전체</button></div>
      <div class="board td-board" data-msboard="${TL.esc(c.slug)}"></div>
      <div class="tiny" style="margin-top:4px">${sb.src ? `위치: 현재 패치 티어덱 "<b>${TL.esc(sb.src.title)}</b>"의 가이드 배치 예시에서 ${sb.src.hit}/${sb.n}명 참고` : '비슷한 현재 패치 티어덱 없음'}${sb.src && sb.src.hit < sb.n ? ' · 나머지는 역할 기반 자동 배치' : ''} · 원본 통계는 실제 칸 좌표를 제공하지 않아 가이드 예시와 역할 기반 자동 배치를 사용 · 위쪽 줄 = 최전방</div>
      <div class="row" style="margin-top:6px"><button class="sm gold" data-shapeload="${TL.esc(c.slug)}">이 배치로 팀 빌더에 불러오기</button>${TL.planner.chipHTML(sb.units.map(u => u.champ), (sb.k === 'full' ? '덱 전체' : sb.n + '명') + ' 팀 코드')}</div>`;
  }
  function detailHTML(c) {
    const chip = id => { const ch = TL.data.champ(id); return ch ? `<span class="row nw" style="gap:4px">${TL.ui.champ(ch, 'xs')}${TL.esc(TL.data.name(ch))}</span>` : ''; };
    const carries = c.units.filter(u => u.itemTable);
    return `<div class="mc-detail grid g2">
      <div>
        <h4>핵심 유닛 <span class="tiny">(빠졌을 때 평균 등수 악화 폭)</span></h4><div class="col" style="gap:3px">${c.core.slice(0, 8).map(x => `<div class="row between small">${chip(x.champ)}<span class="tiny">채용 ${pct(x.share)} · 영향 ${delta(x.delta)}</span></div>`).join('') || '<div class="tiny">-</div>'}</div>
        <h4>유연 슬롯 (flex)</h4><div class="col" style="gap:3px">${c.flex.slice(0, 6).map(x => `<div class="row between small">${chip(x.champ)}<span class="tiny">${pct(x.playRate)} 채용${x.replaces.length ? ' · 대체: ' + x.replaces.map(r => TL.esc(TL.data.name(TL.data.champ(r)))).join(', ') : ''} · ${delta(x.delta)}</span></div>`).join('') || '<div class="tiny">-</div>'}</div>
        <h4>모을 재료</h4><div class="row">${c.components.map(x => `<span class="row nw" style="gap:3px;margin-right:8px" title="${TL.esc(x.forItems.map(i => TL.data.item(i)?.nameKo || i).join(', '))}">${TL.ui.item(x.item)}×${x.count}</span>`).join('') || '<span class="tiny">-</span>'}</div>
        ${shapeHTML(c)}
        <h4>레벨별 보드 구성 (인원 수)</h4>${c.boardShapes.map(b => `<div class="row small" style="margin-bottom:3px"><b style="width:34px">${b.count}명</b>${b.units.map(id => TL.ui.champ(TL.data.champ(id), 'xs')).join('')}<span class="tiny">평균 ${b.avp ?? '-'} · ${pct(b.share)}</span></div>`).join('') || '<div class="tiny">-</div>'}
      </div>
      <div>
        <h4>캐리 아이템 표 <span class="tiny">(채용률 · 평균 등수 변화, 음수가 좋음)</span></h4>${carries.map(u => { const ch = TL.data.champ(u.champ); const T = u.itemTable; return `<div style="margin-bottom:6px"><div class="row small">${TL.ui.champ(ch, 'xs')}<b>${TL.esc(TL.data.name(ch))}</b><span class="tiny">${({ carry: '캐리', tank: '탱커', fighter: '전사' }[u.role] || u.role || '')}${u.damage ? ' · ' + ({ ad: '물리', ap: '마법', mixed: '혼합' }[u.damage] || u.damage) : ''}</span></div>${['core', 'important', 'optional', 'artifacts', 'radiants'].filter(k => T[k]).map(k => `<div class="row small" style="gap:6px"><span class="tiny" style="width:52px">${{ core: '핵심', important: '중요', optional: '선택', artifacts: '유물', radiants: '찬란한' }[k]}</span>${T[k].map(x => `<span class="row nw" style="gap:2px" title="${TL.esc(TL.data.item(x.id)?.nameKo || x.id)}">${TL.ui.item(x.id)}<span class="tiny">${pct(x.share)} ${delta(x.delta, true)}</span></span>`).join('')}</div>`).join('')}</div>`; }).join('') || '<div class="tiny">-</div>'}
        <h4>변형</h4>${c.variants.map(v => `<div class="tiny">${v.lead ? '★ ' : ''}${TL.esc(TL.data.koLabel(v.label || ''))} — 평균 ${v.avp} · TOP4 ${pct(v.top4)} · ${v.games}판 ${v.tier ? '(' + v.tier + ')' : ''}</div>`).join('') || '<div class="tiny">-</div>'}
        <h4>전환(피벗) 후보 <span class="tiny">(아이템 공유)</span></h4>${c.pivots.map(p => `<div class="row small" style="gap:4px"><b>${TL.esc(TL.data.koLabel(p.name))}</b>${p.sharedItems.slice(0, 6).map(i => TL.ui.item(i)).join('')}</div>`).join('') || '<div class="tiny">-</div>'}
      </div>
    </div>`;
  }
  function compHTML(c) {
    const at = c.allTime;
    return `<div class="mc" id="mc-${TL.esc(c.slug)}">
      <div class="mc-head"><span class="mc-tier ${TL.esc(c.tier || 'C')}">${TL.esc(c.tier || '-')}</span><div><div class="mc-name" title="${TL.esc(c.name)}">${TL.esc(TL.data.koLabel(c.name))}</div><div class="row" style="gap:4px;margin-top:2px">${c.isReroll ? '<span class="tag reroll">리롤</span>' : ''}${c.style ? `<span class="tag ${TL.esc(c.style)}">${STYLE[c.style] || TL.esc(c.style)}</span>` : ''}${c.lowPick ? '<span class="tag">저픽률</span>' : ''}${c.tier === 'D' ? '<span class="tag">성적 하위</span>' : ''}${c.sourceLabel ? '<span class="tag">' + TL.esc(c.sourceLabel) + '</span>' : ''}</div></div>
        <div class="mc-stats"><div><b class="gold-t">${c.adjAvp ?? c.avp ?? '-'}</b><span>${c.metricType === 'avp' ? '평균 등수' : '평균 등수(보정)'}</span></div><div><b>${pct(c.top4)}</b><span>TOP 4</span></div><div><b>${pct(c.win)}</b><span>1등</span></div><div><b>${pct(c.playRate)}</b><span>픽률 · ${c.games != null ? c.games.toLocaleString() + '판' : '개별 판 수 미제공'}</span></div>${at ? `<div title="${TL.esc(TL.data.meta()?.meta?.scopeAllTime || '')}"><b class="muted">${at.avp ?? '-'}</b><span>${TL.esc(TL.data.meta()?.meta?.compareLabel || '전체기간')} 평균 (${at.tier || '-'})</span></div>` : ''}</div></div>
      ${c.opggMetrics ? '<div class="tiny" style="margin:4px 0">OP.GG Platinum+ · AVP ' + c.opggMetrics.avgPlace.toFixed(2) + ' · TOP4 ' + pct(c.opggMetrics.top4) + ' · 1등 ' + pct(c.opggMetrics.win) + ' · 픽률 ' + pct(c.opggMetrics.playRate) + '</div>' : ''}
      ${(c.opggVariants || []).map(v => '<div class="tiny" style="margin:4px 0">OP.GG 변형 ' + TL.esc(v.name) + ' · AVP ' + v.metrics.avgPlace.toFixed(2) + ' · TOP4 ' + pct(v.metrics.top4) + '</div>').join('')}
      ${c.itemNotes ? '<div class="tiny" style="margin:4px 0">' + TL.esc(c.itemNotes) + '</div>' : ''}
      <div class="mc-traits">${c.traits.map(t => `<span class="mt">${TL.ui.trait(t.name, ['none', 'bronze', 'silver', 'gold', 'prism'][t.style] || 'bronze', 'xs')}${t.count} ${TL.esc(TL.data.tn(t.name))}</span>`).join('')}</div>
      <div class="mc-units">${c.units.map(unitHTML).join('')}</div>
      <div class="row" style="margin-top:8px"><button class="sm gold" data-load="${TL.esc(c.slug)}">팀 빌더로 불러오기</button>${TL.planner.chipHTML(c.units.map(u => u.champ))}<button class="sm" data-open="${TL.esc(c.slug)}">${open[c.slug] ? '상세 닫기' : '상세 보기'}</button></div>
      ${open[c.slug] ? detailHTML(c) : ''}
    </div>`;
  }
  function placeUnits(units, pre) {
    // simple in-game style placement: tanks/fighters front, assassins back corners, ranged back row
    const used = new Set(pre || []); const take = rows => { for (const r of rows) for (const c of [3, 2, 4, 1, 5, 0, 6]) { const p = r * 7 + c; if (!used.has(p)) { used.add(p); return p; } } return null; };
    return units.map(u => { const ch = TL.data.champ(u.champ); const role = ch?.role || ''; const front = /Tank|Fighter/.test(role) || u.role === 'tank';
      const pos = /Assassin/.test(role) ? (() => { for (const p of [21, 27, 22, 26]) if (!used.has(p)) { used.add(p); return p; } return take([3, 2]); })() : take(front ? [0, 1] : [3, 2]);
      return { id: TL.uid('u'), champ: u.champ, star: u.star3 ? 3 : 2, items: u.items.filter(i => TL.data.item(i)).slice(0, 3), pos, role: u.priority === 1 ? 'carry' : (u.role === 'tank' ? 'tank' : null) }; });
  }
  function load(c) {
    const B = TL.state.builder;
    TL.confirm('팀 빌더로 불러오기', `<p class="small">"${TL.esc(TL.data.koLabel(c.name))}"를 팀 빌더 보드에 배치할까? (현재 보드는 교체되고, 저장된 조합은 그대로야)</p><p class="tiny">배치는 역할 기반 자동 배치(탱커·전사 앞줄, 원거리 뒷줄, 암살자 구석)라 정찰 메뉴에서 상대에 맞게 조정해.</p>`, () => {
      B.board = placeUnits(c.units).filter(u => u.pos != null); B.bench = Array(9).fill(null); B.level = Math.min(11, Math.max(B.board.length, 1)); B.selected = null; TL.save();
      TL.go('builder'); TL.toast(`${TL.data.koLabel(c.name)} 불러옴 — 레벨 ${B.level}`, 'ok');
    }, '불러오기');
  }

  /* ---------- 티어덱 (Blitz) ---------- */
  const TIERS = ['S', 'A', 'B', 'C', 'D'];
  const RANK_KO = { ALL: '전체 랭크', 'PLATINUM+': '플래티넘+', 'DIAMOND+': '다이아몬드+', 'MASTER+': '마스터+', CHALLENGER: '챌린저' };
  const rs = d => (d.byRank && d.byRank[tf.rank]) || null; // stats of the selected rank (null = no sample there)
  const nm = id => { const c = TL.data.champ(id); return c ? TL.data.name(c) : id; };
  const itemName = id => id === 'any-emblem' ? '아무 상징' : TL.data.itn(id);
  const itemIcon = id => id === 'any-emblem' ? '<span class="ii any-emb" title="아무 상징(Emblem)">✦</span>' : TL.ui.item(id);
  function deckTitle(d) {
    const t = d.titleTrait && TL.data.trait(d.titleTrait); const tn = t && t.type !== 'unique' ? TL.data.tn(t.name) : '';
    return [tn, ...d.carries.slice(0, 2).map(nm)].filter(Boolean).join(' ');
  }
  function rankChips(d) { // tier of this deck in every rank bracket (lolchess-style quick compare)
    return Object.entries(d.byRank || {}).map(([k, v]) => `<span class="tag rk ${k === tf.rank ? 'on' : ''}" title="${TL.esc(RANK_KO[k] || k)}: 평균 ${v.avgPlace}등 · TOP4 ${pct(v.top4)} · ${v.games != null ? v.games.toLocaleString() + '판' : '표본 수 비공개'}">${TL.esc((RANK_KO[k] || k).replace('다이아몬드', '다이아').replace(' 랭크', ''))} ${v.tier}</span>`).join('');
  }
  function tdList(T) {
    const q = tf.q.trim().toLowerCase();
    return T.decks.filter(d => (tf.style === 'all' || d.styleGroup === tf.style)
      && (!q || deckTitle(d).toLowerCase().includes(q) || d.units.some(u => { const c = TL.data.champ(u.champ); return c && (c.name.toLowerCase().includes(q) || (c.nameKo || '').includes(q)); })
        || d.traits.some(t => t.name.toLowerCase().includes(q) || (TL.data.trait(t.name)?.nameKo || '').includes(q))));
  }
  function tdUnit(u, carry) {
    const c = TL.data.champ(u.champ); if (!c) return '';
    return `<div class="td-u ${carry ? 'carry' : ''}" title="${TL.esc(TL.data.name(c) + ' · ' + c.cost + '코스트 · ' + c.traits.map(TL.data.tn).join(', ') + (u.items.length ? '\n추천 아이템: ' + u.items.map(itemName).join(', ') : ''))}">${u.star >= 3 ? TL.ui.stars(3) : ''}${TL.ui.champ(c)}<span class="uitems">${u.items.map(itemIcon).join('')}</span><span class="un">${TL.esc(TL.data.name(c))}</span></div>`;
  }
  function boardUnits(d, key) {
    const b = key === 'final' ? d.final : key === 'early' ? d.early?.board : d.levels[key]?.board; if (!b) return [];
    const star = Object.fromEntries(d.units.map(u => [u.champ, u.star])), its = Object.fromEntries(d.units.map(u => [u.champ, u.items]));
    const lv = key === 'final' ? 9 : key === 'early' ? 4 : +key;
    return b.map((x, i) => ({ id: 'td' + i, champ: x.champ, pos: x.pos, star: lv >= 7 ? (star[x.champ] || 2) : Math.min(2, star[x.champ] || 2), items: (x.items || (lv >= 6 ? its[x.champ] : []) || []).filter(z => z !== 'any-emblem' && TL.data.item(z)) }));
  }
  function levelKeys(d) { return [...(d.early?.board?.length ? ['early'] : []), ...Object.keys(d.levels).sort((a, b) => a - b), 'final']; }
  function tdDetail(d) {
    const keys = levelKeys(d); const cur = keys.includes(tdOpen[d.id]) ? tdOpen[d.id] : (keys.includes('8') ? '8' : keys[keys.length - 1]);
    const L = cur === 'final' ? null : cur === 'early' ? d.early : d.levels[cur];
    const lab = k => k === 'early' ? '초반' : k === 'final' ? '최종' : 'Lv' + k;
    const stats = Object.entries(d.unitStats || {}).map(([cid, us]) => { const guide = d.units.find(u => u.champ === cid); const trios = us.trios?.length ? us.trios : (d.boardSource === 'generated-guide' && guide?.items?.length ? [{ items: guide.items, guide: true }] : []); return [cid, { ...us, trios }]; }).sort((a, b) => (d.carries.indexOf(a[0]) + 1 || 99) - (d.carries.indexOf(b[0]) + 1 || 99) || (b[1].pick || 0) - (a[1].pick || 0));
    const lt = Object.entries(d.levelTiming || {}).filter(([lv]) => +lv >= 4).map(([lv, r]) => `<span class="td-lt"><b>Lv${lv}</b>${TL.esc(String(r).replace('.', '-'))}</span>`).join('');
    const pd = (rs(d)?.placements || d.placements) ? Object.entries(rs(d)?.placements || d.placements) : [];
    return `<div class="td-detail">
      <div class="td-board-col">
        <div class="td-tabs">${keys.map(k => `<button class="xs ${k === cur ? 'gold' : ''}" data-tdlv="${TL.esc(d.id)}|${k}">${lab(k)}</button>`).join('')}</div>
        <div class="board td-board" data-tdboard="${TL.esc(d.id)}|${cur}"></div>
        <div class="tiny" style="margin-top:4px">${d.boardSource === 'generated-guide' ? `${lab(cur)} 추천 전환 예시 · 역할 기반 배치(실제 매치 좌표 통계 아님)` : L ? `${lab(cur)} 추천 배치 · ${L.games != null ? L.games.toLocaleString() + '판' : '표본 수 비공개'}${L.avgPlace != null ? ' · 평균 ' + L.avgPlace + '등' : ''}` : '최종 보드(완성형) · 아이템 = 유닛별 추천'} · 위쪽 줄 = 최전방</div>
        ${L?.alts?.length ? `<div class="tiny dim">대안: ${L.alts.map(a => a.units.map(nm).join('·') + ` (${a.avgPlace}등)`).join(' / ')}</div>` : ''}
        <div class="row" style="margin-top:6px"><button class="sm gold" data-tdload="${TL.esc(d.id)}|${cur}">이 배치로 팀 빌더에 불러오기</button>${TL.planner.chipHTML(boardUnits(d, cur).map(u => u.champ), lab(cur) + ' 팀 코드')}</div>
        <h4>운영</h4>
        <div class="tiny"><b>${TL.esc(d.styleKo || d.style || '')}</b>${(d.rollRounds || []).length ? ` · 주요 리롤 라운드 ${d.rollRounds.map(r => r.replace('.', '-')).join(', ')}` : ''}</div>
        ${lt ? `<div class="td-lts">${lt}</div><div class="tiny dim">공개 가이드 권장 레벨링 패턴</div>` : ''}
        ${pd.length ? `<h4>등수 분포</h4><div class="td-pd">${pd.map(([k, v]) => `<span title="${k}등 ${(v * 100).toFixed(1)}%"><i style="height:${Math.max(4, v * 160)}px" class="${+k <= 4 ? 'top' : ''}"></i><em>${k}</em></span>`).join('')}</div>` : ''}
      </div>
      <div class="td-info-col">
        <h4>유닛별 추천 아이템 <span class="tiny">(가이드 추천 아이템 · 실제 통계 조합과 구분)</span></h4>
        ${stats.map(([cid, us]) => { const c = TL.data.champ(cid); if (!c || !us.trios.length) return ''; return `<div class="td-items"><div class="row nw" style="gap:6px;min-width:120px">${TL.ui.champ(c, 'xs')}<b class="small">${TL.esc(TL.data.name(c))}</b>${d.carries.includes(cid) ? '<span class="tag reroll">캐리</span>' : ''}</div>
          <div class="col" style="gap:2px">${us.trios.slice(0, 3).map((t, i) => `<div class="row nw small" style="gap:3px">${t.items.map(itemIcon).join('')}<span class="tiny ${i === 0 ? 'gold-t' : ''}">${t.guide ? '가이드 추천' : t.avgPlace != null ? t.avgPlace + '등 · ' + pct(t.pick) : '통계 미제공'}</span></div>`).join('')}</div></div>`; }).join('') || '<div class="tiny">-</div>'}
        <h4>추천 증강</h4><div class="col" style="gap:3px">${(d.augments || []).map(id => { const a = TL.data.aug(id); return a ? `<div class="small" title="${TL.esc(TL.data.desc(a))}"><b class="tier-${a.tier}">${TL.esc(TL.data.name(a))}</b> <span class="tiny">${TL.data.tierKo(a.tier)}</span></div>` : ''; }).join('') || '<div class="tiny">-</div>'}</div>
        <h4>공동 선택 우선순위</h4><div class="row">${(d.carousel || []).map((i, k) => `<span class="row nw" style="gap:3px;margin-right:6px">${k + 1}. ${itemIcon(i)}<span class="tiny">${TL.esc(itemName(i))}</span></span>`).join('') || '<span class="tiny">-</span>'}</div>
      </div>
    </div>`;
  }
  function tdCard(d) {
    const r = rs(d) || {}; const carry = new Set(d.carries); const cardTier = r.tier || d.metaTier || d.tier || 'D'; const traits = d.traits.filter(t => TL.data.trait(t.name)?.type !== 'unique' && t.style > 0);
    return `<div class="mc td" id="td-${TL.esc(d.id)}">
      <div class="mc-head"><span class="mc-tier ${cardTier}">${cardTier}</span><div><div class="mc-name">${TL.esc(deckTitle(d))}</div><div class="row" style="gap:4px;margin-top:2px">${d.styleKo ? `<span class="tag ${d.styleGroup === 'reroll' ? 'reroll' : 'consistent'}">${TL.esc(d.styleKo)}</span>` : ''}${rankChips(d)}</div></div>
        <div class="mc-stats">${r.avgPlace ? `<div><b class="gold-t">${r.avgPlace}</b><span>평균 등수</span></div><div><b>${pct(r.top4)}</b><span>TOP 4</span></div><div><b>${pct(r.win)}</b><span>1등</span></div><div><b>${pct(r.pick)}</b><span>픽률 · ${r.games != null ? r.games.toLocaleString() + '판' : 'OP.GG 최근 3일'}</span></div>` : `<div><b class="muted">-</b><span>${TL.esc(RANK_KO[tf.rank] || tf.rank)} 표본 없음</span></div>`}</div></div>
      <div class="mc-traits">${traits.map(t => `<span class="mt">${TL.ui.trait(t.name, ['none', 'bronze', 'silver', 'gold', 'prism'][t.style] || 'bronze', 'xs')}${TL.esc(TL.data.tn(t.name))}</span>`).join('')}</div>
      <div class="mc-units">${d.units.slice().sort((a, b) => (TL.data.champ(a.champ)?.cost || 0) - (TL.data.champ(b.champ)?.cost || 0)).map(u => tdUnit(u, carry.has(u.champ))).join('')}</div>
      <div class="row" style="margin-top:8px">${TL.planner.chipHTML(d.units.map(u => u.champ))}<button class="sm" data-tdopen="${TL.esc(d.id)}">${tdOpen[d.id] ? '배치·아이템 닫기' : '레벨별 배치 · 아이템 보기'}</button></div>
      ${tdOpen[d.id] ? tdDetail(d) : ''}
    </div>`;
  }
  function loadDeck(d, key) {
    const B = TL.state.builder; const units = boardUnits(d, key);
    TL.confirm('팀 빌더로 불러오기', `<p class="small">"${TL.esc(deckTitle(d))}" ${key === 'final' ? '최종' : key === 'early' ? '초반' : 'Lv' + key} 배치를 팀 빌더에 그대로 놓을까? (현재 보드는 교체)</p>`, () => {
      const carry = new Set(d.carries);
      B.board = units.map(u => ({ id: TL.uid('u'), champ: u.champ, star: u.star, items: (d.units.find(x => x.champ === u.champ)?.items || []).filter(i => TL.data.item(i)).slice(0, 3), pos: u.pos, role: carry.has(u.champ) ? 'carry' : null }));
      B.bench = Array(9).fill(null); B.level = Math.min(11, Math.max(key === 'final' || key === 'early' ? B.board.length : +key, B.board.length, 1)); B.selected = null; TL.save();
      TL.go('builder'); TL.toast(`${deckTitle(d)} 불러옴 — 레벨 ${B.level}`, 'ok');
    }, '불러오기');
  }
  function renderTier(el) {
    const T = TL.data.tierDecks();
    if (!T) return `<div class="notice">티어덱 데이터(tier-decks.json)가 없어.</div>`;
    const L = tdList(T); const m = T.meta;
    return `<div class="notice tiny" style="margin-bottom:10px"><b>${TL.esc(TL.data.patchLabel(m.patch))} · ${T.decks.length}개 조합 · ${TL.esc(m.rank || '')} 기준</b> · ${m.status === 'historical-stats' ? '이전 패치 통계 · ' : ''}수집 ${TL.esc((m.fetchedAt || '').replace('T', ' ').slice(0, 16))} UTC · 출처 <a href="${TL.esc(m.source[1])}" target="_blank" rel="noopener">${TL.esc(m.source[0])}</a>. ${TL.esc(m.note)}</div>
      <div class="panel" style="margin-bottom:12px"><div class="row"><input id="tdQ" placeholder="챔피언·특성 검색 (한/영)" value="${TL.esc(tf.q)}" style="flex:1;min-width:180px"/>
        <select id="tdRank">${(m.ranks || ['ALL']).slice().sort((a, b) => ['ALL', 'PLATINUM+', 'DIAMOND+', 'MASTER+', 'CHALLENGER'].indexOf(a) - ['ALL', 'PLATINUM+', 'DIAMOND+', 'MASTER+', 'CHALLENGER'].indexOf(b)).map(r => `<option value="${r}" ${tf.rank === r ? 'selected' : ''}>${TL.esc(RANK_KO[r] || r)} (${T.decks.filter(d => d.byRank?.[r]).length})</option>`).join('')}</select>
        <select id="tdStyle"><option value="all">전체 운영</option><option value="reroll" ${tf.style === 'reroll' ? 'selected' : ''}>리롤</option><option value="fast" ${tf.style === 'fast' ? 'selected' : ''}>빠른 레벨업</option><option value="standard" ${tf.style === 'standard' ? 'selected' : ''}>표준</option></select><span class="pill">${L.length}</span><button class="sm" id="tdTPAll" title="지금 목록에 보이는 덱의 팀 코드를 모두 내보내기">📋 코드 일괄 내보내기</button></div></div>
      ${TIERS.map(t => { const ds = L.filter(d => (rs(d)?.tier || d.metaTier || d.tier) === t).sort((a, b) => (rs(a)?.avgPlace ?? 9) - (rs(b)?.avgPlace ?? 9) || (a.tierRank || 99) - (b.tierRank || 99)); return ds.length ? `<div class="td-tier"><div class="td-tier-h"><span class="mc-tier ${t}">${t}</span><b>${t} 티어</b><span class="tiny">${ds.length}개 · 19.2b 가이드/통계 종합</span></div>${ds.map(tdCard).join('')}</div>` : ''; }).join('')}

      ${L.length ? '' : '<div class="empty">조건에 맞는 덱이 없어.</div>'}`;
  }
  function bindTier(el) {
    const T = TL.data.tierDecks(); if (!T) return;
    const q = TL.$('#tdQ'); if (q) q.oninput = TL.debounce(() => { if (!TL.$('#tdQ')) return; /* left the page meanwhile */ tf.q = q.value; render(); const i = TL.$('#tdQ'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250);
    const st = TL.$('#tdStyle'); if (st) st.onchange = () => { tf.style = st.value; render(); };
    const rk = TL.$('#tdRank'); if (rk) rk.onchange = () => { tf.rank = rk.value; render(); };
    const byId = id => T.decks.find(d => d.id === id);
    const ex = TL.$('#tdTPAll'); if (ex) ex.onclick = () => { const L = tdList(T); TL.planner.exportList('티어덱 ' + (RANK_KO[tf.rank] || tf.rank), TIERS.flatMap(t => L.filter(d => rs(d)?.tier === t).sort((a, b) => rs(a).avgPlace - rs(b).avgPlace)).concat(L.filter(d => !rs(d))).map(d => ({ name: `[${rs(d)?.tier || '-'}] ${deckTitle(d)}`, champs: d.units.map(u => u.champ) })), 'tft19-tier-deck-codes'); };
    TL.planner.bind(el); TL.$$('[data-tdopen]', el).forEach(b => b.onclick = () => { const id = b.dataset.tdopen; tdOpen[id] = tdOpen[id] ? null : (levelKeys(byId(id)).includes('8') ? '8' : 'final'); render(); document.getElementById('td-' + id)?.scrollIntoView({ block: 'nearest' }); });
    TL.$$('[data-tdlv]', el).forEach(b => b.onclick = () => { const [id, k] = b.dataset.tdlv.split('|'); tdOpen[id] = k; render(); });
    TL.$$('[data-tdload]', el).forEach(b => b.onclick = () => { const [id, k] = b.dataset.tdload.split('|'); loadDeck(byId(id), k); });
    TL.$$('[data-tdboard]', el).forEach(h => { const [id, k] = h.dataset.tdboard.split('|'); TL.board.render(h, boardUnits(byId(id), k), { mini: true }); });
  }
  function tabsHTML() {
    const T = TL.data.tierDecks(), M = TL.data.meta();
    return `<div class="td-maintabs"><button class="${tab === 'tier' ? 'gold' : ''}" data-mtab="tier">티어덱 <span class="tiny">19.2b · 프로 가이드·추천 조합${T ? ' · ' + T.decks.length + '개' : ''}</span></button><button class="${tab === 'stats' ? 'gold' : ''}" data-mtab="stats">통계 덱 <span class="tiny">19.2b · TFT Ninja + OP.GG${M ? ' · ' + M.comps.length + '개' : ''}</span></button></div>`;
  }
  function bindTabs(el) { TL.$$('[data-mtab]', el).forEach(b => b.onclick = () => { tab = b.dataset.mtab; render(); }); }
  function render() {
    const el = TL.$('#view-meta');
    if (tab === 'tier' && TL.data.tierDecks()) {
      const T = TL.data.tierDecks();
      el.innerHTML = `<div class="view-head"><div><h2>메타 덱 <span class="muted small">티어덱 · ${TL.esc(TL.data.patchLabel(T.meta.patch))}</span></h2><p>기존 티어덱 양식: 등급별 조합 → 펼치면 가이드 기반 레벨별 배치 예시 · 유닛별 추천 아이템 · 증강 · 공동 선택 · 레벨업 타이밍</p></div><div class="row">${TL.statusPill(T.meta.status === 'historical-stats' ? 'historical-stats' : 'live')}<span class="tiny">${T.decks.length}개 덱</span></div></div>${tabsHTML()}${renderTier(el)}`;
      bindTabs(el); bindTier(el); return;
    }
    const M = TL.data.meta();
    if (!M) { el.innerHTML = `<div class="view-head"><div><h2>메타 덱</h2></div></div>${tabsHTML()}<div class="notice">메타 덱 데이터(meta-comps.json)가 없어. Data &amp; Settings에서 가져와 줘.</div>`; bindTabs(el); return; }
    const L = list(M); const m = M.meta;
    el.innerHTML = `<div class="view-head"><div><h2>메타 덱 <span class="muted small">${m.status === 'historical-stats' ? '이전 패치 ' + TL.esc(TL.data.patchLabel(m.patch || '')) : m.status === 'live-stats' ? '라이브 ' + TL.esc(TL.data.patchLabel(m.patch || '')) : 'PBE'} 통계 덱</span></h2><p>${TL.esc(m.scope || '')} · 집계 ${TL.esc(m.computedAt || '')} · 출처 <a href="${TL.esc(m.source?.[1] || '#')}" target="_blank" rel="noopener">${TL.esc(m.source?.[0] || '')}</a></p></div><div class="row">${TL.statusPill(m.status === 'historical-stats' ? 'historical-stats' : m.status === 'live-stats' ? 'live' : 'pbe')}<span class="tiny">${M.comps.length}개 조합</span></div></div>${tabsHTML()}
      <div class="notice tiny" style="margin-bottom:10px">${TL.esc(m.note || '')} TFT Ninja 등급은 원본 보정 평균 등수 기준이야. OP.GG 전용 덱의 S/A/B/C/D는 일반 평균 등수로 나눈 참고 등급이고 공식 티어가 아니야. 랭크 구간이 다른 출처의 수치는 평균내지 않고 따로 표시해.</div>
      <div class="panel" style="margin-bottom:12px"><div class="row"><input id="mQ" placeholder="챔피언·특성·아이템 검색 (한/영)" value="${TL.esc(f.q)}" style="flex:1;min-width:180px"/>
        <select id="mTier"><option value="all">전체 등급</option>${['S', 'A', 'B', 'C', 'D'].map(t => `<option ${f.tier === t ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <select id="mStyle"><option value="all">전체 유형</option><option value="reroll" ${f.style === 'reroll' ? 'selected' : ''}>리롤</option><option value="high-roll" ${f.style === 'high-roll' ? 'selected' : ''}>하이롤</option><option value="consistent" ${f.style === 'consistent' ? 'selected' : ''}>안정형</option></select>
        <select id="mSort"><option value="adjAvp" ${f.sort === 'adjAvp' ? 'selected' : ''}>평균 등수순</option><option value="playRate" ${f.sort === 'playRate' ? 'selected' : ''}>픽률순</option><option value="top4" ${f.sort === 'top4' ? 'selected' : ''}>TOP4순</option><option value="win" ${f.sort === 'win' ? 'selected' : ''}>1등률순</option></select>
        <label class="row tiny" title="저픽률·하위권 조합도 함께 표시. 체크를 해제하면 저픽률을 숨김."><input type="checkbox" id="mHidden" ${f.showHidden ? 'checked' : ''}/> 저픽률·하위권 덱 포함 (${M.comps.filter(c => c.hiddenByDefault).length})</label><span class="pill">${L.length}</span></div></div>
      <div id="mList">${L.map(compHTML).join('') || '<div class="empty">조건에 맞는 조합이 없어.</div>'}</div>`;
    const re = () => { f = { ...f, q: TL.$('#mQ').value, tier: TL.$('#mTier').value, style: TL.$('#mStyle').value, sort: TL.$('#mSort').value, showHidden: TL.$('#mHidden').checked }; render(); };
    TL.$('#mQ').oninput = TL.debounce(() => { if (!TL.$('#mQ')) return; re(); const i = TL.$('#mQ'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250);
    ['#mTier', '#mStyle', '#mSort', '#mHidden'].forEach(s => TL.$(s).onchange = re);
    TL.$$('[data-shape]', el).forEach(b => b.onclick = () => { const [slug, k] = b.dataset.shape.split('|'); shapeSel[slug] = k === 'full' ? 'full' : +k; render(); });
    TL.$$('[data-msboard]', el).forEach(h => { const c = M.comps.find(x => x.slug === h.dataset.msboard); if (c) TL.board.render(h, shapeBoard(c).units, { mini: true }); });
    TL.$$('[data-shapeload]', el).forEach(b => b.onclick = () => { const c = M.comps.find(x => x.slug === b.dataset.shapeload); const sb = shapeBoard(c);
      TL.confirm('팀 빌더로 불러오기', `<p class="small">"${TL.esc(TL.data.koLabel(c.name))}" ${sb.k === 'full' ? '덱 전체' : sb.n + '명'} 배치를 팀 빌더에 놓을까? (현재 보드는 교체)</p>`, () => { const B = TL.state.builder;
        B.board = sb.units.map(u => ({ id: TL.uid('u'), champ: u.champ, star: u.star, items: u.items.slice(0, 3), pos: u.pos, role: c.units.find(x => x.champ === u.champ)?.priority === 1 ? 'carry' : null })); B.bench = Array(9).fill(null); B.level = Math.min(11, Math.max(B.board.length, 1)); B.selected = null; TL.save(); TL.go('builder'); TL.toast(`${TL.data.koLabel(c.name)} 불러옴 — 레벨 ${B.level}`, 'ok'); }, '불러오기'); });
    TL.$$('[data-open]', el).forEach(b => b.onclick = () => { open[b.dataset.open] = !open[b.dataset.open]; render(); const t = document.getElementById('mc-' + b.dataset.open); if (t) t.scrollIntoView({ block: 'nearest' }); });
    TL.planner.bind(el); TL.$$('[data-load]', el).forEach(b => b.onclick = () => load(M.comps.find(c => c.slug === b.dataset.load)));
    bindTabs(el);
  }
  V.render = render; V.placeUnits = placeUnits; V.boardUnits = boardUnits; V.deckTitle = deckTitle;
  V.setTab = t => { tab = t; };
  TL.views.meta = V;
})(window.TL);
