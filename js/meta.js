/* Meta Comps — two live sources:
   · 티어덱 (data/tier-decks.json, Blitz.gg analyzed comps): lolchess-style tier list, level-by-level boards with real hex
     positions, per-unit item builds (3-item trios + avg placement), augments, carousel priority, leveling / roll timing.
   · 통계 덱 (data/meta-comps.json, tft.ninja): play statistics, core/flex, item tables, variants, pivots. */
'use strict';
(function (TL) {
  const V = {};
  let f = { q: '', tier: 'all', style: 'all', sort: 'adjAvp', showHidden: true }, open = {};
  let shapeSel = {}; // stats-deck board picker: slug → boardShape index or 'full'
  let tab = 'tier', tf = { q: '', style: 'all', rank: 'ALL' }, tdOpen = {}; // tdOpen[id] = selected level key ('early' | '4'..'10' | 'final')
  const pct = x => (x == null ? '-' : (x * 100).toFixed(x < 0.1 ? 1 : 0) + '%');
  const STYLE = { 'high-roll': '하이롤', consistent: '안정형', reroll: '리롤' };

  function list(M) {
    const q = f.q.trim().toLowerCase();
    return M.comps.filter(c => (f.showHidden || !c.hiddenByDefault) && (f.tier === 'all' || c.tier === f.tier)
      && (f.style === 'all' || (f.style === 'reroll' ? c.isReroll : c.style === f.style))
      && (!q || c.name.toLowerCase().includes(q) || c.units.some(u => { const ch = TL.data.champ(u.champ); return ch && (ch.name.toLowerCase().includes(q) || (ch.nameKo || '').includes(q)); })
        || TL.data.koLabel(c.name).includes(q) || c.traits.some(t => t.name.toLowerCase().includes(q) || TL.data.tn(t.name).includes(q)) || c.units.some(u => u.items.some(i => { const it = TL.data.item(i); return it && ((it.nameKo || '').includes(q) || it.name.toLowerCase().includes(q)); }))))
      .sort((a, b) => f.sort === 'playRate' ? b.playRate - a.playRate : f.sort === 'top4' ? b.top4 - a.top4 : f.sort === 'win' ? b.win - a.win : (a.adjAvp || 9) - (b.adjAvp || 9));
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
    return `<h4>레벨별 배치 <span class="tiny">(인원 수 = 레벨)</span></h4>
      <div class="td-tabs">${c.boardShapes.map((b, i) => `<button class="xs ${sb.k === i ? 'gold' : ''}" data-shape="${TL.esc(c.slug)}|${i}" title="평균 ${b.avp ?? '-'}등 · ${pct(b.share)}">${b.count}명</button>`).join('')}<button class="xs ${sb.k === 'full' ? 'gold' : ''}" data-shape="${TL.esc(c.slug)}|full">덱 전체</button></div>
      <div class="board td-board" data-msboard="${TL.esc(c.slug)}"></div>
      <div class="tiny" style="margin-top:4px">${sb.src ? `위치: Blitz 티어덱 "<b>${TL.esc(sb.src.title)}</b>"의 실제 배치에서 ${sb.src.hit}/${sb.n}명 차용` : '비슷한 Blitz 티어덱 없음'}${sb.src && sb.src.hit < sb.n ? ' · 나머지는 역할 기반 자동 배치' : ''} · tft.ninja 자체에는 칸 위치 데이터가 없음 · 위쪽 줄 = 최전방</div>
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
      <div class="mc-head"><span class="mc-tier ${TL.esc(c.tier || 'C')}">${TL.esc(c.tier || '-')}</span><div><div class="mc-name" title="${TL.esc(c.name)}">${TL.esc(TL.data.koLabel(c.name))}</div><div class="row" style="gap:4px;margin-top:2px">${c.isReroll ? '<span class="tag reroll">리롤</span>' : ''}${c.style ? `<span class="tag ${TL.esc(c.style)}">${STYLE[c.style] || TL.esc(c.style)}</span>` : ''}${c.hiddenByDefault ? '<span class="tag">저표본</span>' : ''}</div></div>
        <div class="mc-stats"><div><b class="gold-t">${c.adjAvp ?? '-'}</b><span>평균 등수(보정)</span></div><div><b>${pct(c.top4)}</b><span>TOP 4</span></div><div><b>${pct(c.win)}</b><span>1등</span></div><div><b>${pct(c.playRate)}</b><span>픽률 · ${(c.games || 0).toLocaleString()}판</span></div>${at ? `<div title="${TL.esc(TL.data.meta()?.meta?.scopeAllTime || '')}"><b class="muted">${at.avp ?? '-'}</b><span>${TL.esc(TL.data.meta()?.meta?.compareLabel || '전체기간')} 평균 (${at.tier || '-'})</span></div>` : ''}</div></div>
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
    return Object.entries(d.byRank || {}).map(([k, v]) => `<span class="tag rk ${k === tf.rank ? 'on' : ''}" title="${TL.esc(RANK_KO[k] || k)}: 평균 ${v.avgPlace}등 · TOP4 ${pct(v.top4)} · ${(v.games || 0).toLocaleString()}판">${TL.esc((RANK_KO[k] || k).replace('다이아몬드', '다이아').replace(' 랭크', ''))} ${v.tier}</span>`).join('');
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
    const stats = Object.entries(d.unitStats).sort((a, b) => (d.carries.indexOf(a[0]) + 1 || 99) - (d.carries.indexOf(b[0]) + 1 || 99) || b[1].pick - a[1].pick);
    const lt = Object.entries(d.levelTiming || {}).filter(([lv]) => +lv >= 4).map(([lv, r]) => `<span class="td-lt"><b>Lv${lv}</b>${TL.esc(String(r).replace('.', '-'))}</span>`).join('');
    const pd = (rs(d)?.placements || d.placements) ? Object.entries(rs(d)?.placements || d.placements) : [];
    return `<div class="td-detail">
      <div class="td-board-col">
        <div class="td-tabs">${keys.map(k => `<button class="xs ${k === cur ? 'gold' : ''}" data-tdlv="${TL.esc(d.id)}|${k}">${lab(k)}</button>`).join('')}</div>
        <div class="board td-board" data-tdboard="${TL.esc(d.id)}|${cur}"></div>
        <div class="tiny" style="margin-top:4px">${L ? `${lab(cur)}에서 가장 많이 쓰인 배치 · ${(L.games || 0).toLocaleString()}판 · 평균 ${L.avgPlace}등` : '최종 보드(완성형) · 아이템 = 유닛별 추천'} · 위쪽 줄 = 최전방</div>
        ${L?.alts?.length ? `<div class="tiny dim">대안: ${L.alts.map(a => a.units.map(nm).join('·') + ` (${a.avgPlace}등)`).join(' / ')}</div>` : ''}
        <div class="row" style="margin-top:6px"><button class="sm gold" data-tdload="${TL.esc(d.id)}|${cur}">이 배치로 팀 빌더에 불러오기</button>${TL.planner.chipHTML(boardUnits(d, cur).map(u => u.champ), lab(cur) + ' 팀 코드')}</div>
        <h4>운영</h4>
        <div class="tiny"><b>${TL.esc(d.styleKo || d.style || '')}</b>${d.rollRounds.length ? ` · 주요 리롤 라운드 ${d.rollRounds.map(r => r.replace('.', '-')).join(', ')}` : ''}</div>
        ${lt ? `<div class="td-lts">${lt}</div><div class="tiny dim">레벨 도달 평균 라운드 (Blitz 집계)</div>` : ''}
        ${pd.length ? `<h4>등수 분포</h4><div class="td-pd">${pd.map(([k, v]) => `<span title="${k}등 ${(v * 100).toFixed(1)}%"><i style="height:${Math.max(4, v * 160)}px" class="${+k <= 4 ? 'top' : ''}"></i><em>${k}</em></span>`).join('')}</div>` : ''}
      </div>
      <div class="td-info-col">
        <h4>유닛별 추천 아이템 <span class="tiny">(가장 많이 쓴 3아이템 조합 · 평균 등수)</span></h4>
        ${stats.map(([cid, us]) => { const c = TL.data.champ(cid); if (!c || !us.trios.length) return ''; return `<div class="td-items"><div class="row nw" style="gap:6px;min-width:120px">${TL.ui.champ(c, 'xs')}<b class="small">${TL.esc(TL.data.name(c))}</b>${d.carries.includes(cid) ? '<span class="tag reroll">캐리</span>' : ''}</div>
          <div class="col" style="gap:2px">${us.trios.slice(0, 3).map((t, i) => `<div class="row nw small" style="gap:3px">${t.items.map(itemIcon).join('')}<span class="tiny ${i === 0 ? 'gold-t' : ''}">${t.avgPlace}등 · ${(t.pick * 100).toFixed(0)}%</span></div>`).join('')}</div></div>`; }).join('') || '<div class="tiny">-</div>'}
        <h4>추천 증강</h4><div class="col" style="gap:3px">${d.augments.map(id => { const a = TL.data.aug(id); return a ? `<div class="small" title="${TL.esc(TL.data.desc(a))}"><b class="tier-${a.tier}">${TL.esc(TL.data.name(a))}</b> <span class="tiny">${TL.data.tierKo(a.tier)}</span></div>` : ''; }).join('') || '<div class="tiny">-</div>'}</div>
        <h4>회전초밥 우선순위</h4><div class="row">${d.carousel.map((i, k) => `<span class="row nw" style="gap:3px;margin-right:6px">${k + 1}. ${itemIcon(i)}<span class="tiny">${TL.esc(itemName(i))}</span></span>`).join('') || '<span class="tiny">-</span>'}</div>
      </div>
    </div>`;
  }
  function tdCard(d) {
    const r = rs(d) || {}; const carry = new Set(d.carries); const traits = d.traits.filter(t => TL.data.trait(t.name)?.type !== 'unique' && t.style > 0);
    return `<div class="mc td" id="td-${TL.esc(d.id)}">
      <div class="mc-head"><span class="mc-tier ${r.tier || 'D'}">${r.tier || '-'}</span><div><div class="mc-name">${TL.esc(deckTitle(d))}</div><div class="row" style="gap:4px;margin-top:2px">${d.styleKo ? `<span class="tag ${d.styleGroup === 'reroll' ? 'reroll' : 'consistent'}">${TL.esc(d.styleKo)}</span>` : ''}${rankChips(d)}</div></div>
        <div class="mc-stats">${r.avgPlace ? `<div><b class="gold-t">${r.avgPlace}</b><span>평균 등수</span></div><div><b>${pct(r.top4)}</b><span>TOP 4</span></div><div><b>${pct(r.win)}</b><span>1등</span></div><div><b>${pct(r.pick)}</b><span>픽률 · ${(r.games || 0).toLocaleString()}판</span></div>` : `<div><b class="muted">-</b><span>${TL.esc(RANK_KO[tf.rank] || tf.rank)} 표본 없음</span></div>`}</div></div>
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
    return `<div class="notice tiny" style="margin-bottom:10px"><b>${TL.esc(TL.data.patchLabel(m.patch))} · ${T.decks.length}덱 (랭크 ${(m.ranks || []).length}종 합침) · ${TL.esc(m.region || '')}</b> · ${m.status === 'historical-stats' ? '이전 패치 통계 · ' : ''}수집 ${TL.esc((m.fetchedAt || '').replace('T', ' ').slice(0, 16))} UTC · 출처 <a href="${TL.esc(m.source[1])}" target="_blank" rel="noopener">${TL.esc(m.source[0])}</a>. ${TL.esc(m.note)}</div>
      <div class="panel" style="margin-bottom:12px"><div class="row"><input id="tdQ" placeholder="챔피언·특성 검색 (한/영)" value="${TL.esc(tf.q)}" style="flex:1;min-width:180px"/>
        <select id="tdRank">${(m.ranks || ['ALL']).slice().sort((a, b) => ['ALL', 'PLATINUM+', 'DIAMOND+', 'MASTER+', 'CHALLENGER'].indexOf(a) - ['ALL', 'PLATINUM+', 'DIAMOND+', 'MASTER+', 'CHALLENGER'].indexOf(b)).map(r => `<option value="${r}" ${tf.rank === r ? 'selected' : ''}>${TL.esc(RANK_KO[r] || r)} (${T.decks.filter(d => d.byRank?.[r]).length})</option>`).join('')}</select>
        <select id="tdStyle"><option value="all">전체 운영</option><option value="reroll" ${tf.style === 'reroll' ? 'selected' : ''}>리롤</option><option value="fast" ${tf.style === 'fast' ? 'selected' : ''}>빠른 레벨업</option><option value="standard" ${tf.style === 'standard' ? 'selected' : ''}>표준</option></select><span class="pill">${L.length}</span><button class="sm" id="tdTPAll" title="지금 목록에 보이는 덱의 팀 코드를 모두 내보내기">📋 코드 일괄 내보내기</button></div></div>
      ${TIERS.map(t => { const ds = L.filter(d => rs(d)?.tier === t).sort((a, b) => rs(a).avgPlace - rs(b).avgPlace); return ds.length ? `<div class="td-tier"><div class="td-tier-h"><span class="mc-tier ${t}">${t}</span><b>${t} 티어</b><span class="tiny">${ds.length}개 · ${TL.esc(RANK_KO[tf.rank] || tf.rank)}</span></div>${ds.map(tdCard).join('')}</div>` : ''; }).join('')}
      ${(() => { const ns = L.filter(d => !rs(d)); return ns.length ? `<div class="td-tier"><div class="td-tier-h"><span class="mc-tier D">?</span><b>${TL.esc(RANK_KO[tf.rank] || tf.rank)} 표본 없음</b><span class="tiny">${ns.length}개 · 다른 랭크에서만 집계된 덱 (배치·아이템은 그대로 볼 수 있어)</span></div>${ns.map(tdCard).join('')}</div>` : ''; })() || ''}
      ${L.length ? '' : '<div class="empty">조건에 맞는 덱이 없어.</div>'}`;
  }
  function bindTier(el) {
    const T = TL.data.tierDecks(); if (!T) return;
    const q = TL.$('#tdQ'); if (q) q.oninput = TL.debounce(() => { tf.q = q.value; render(); const i = TL.$('#tdQ'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250);
    const st = TL.$('#tdStyle'); if (st) st.onchange = () => { tf.style = st.value; render(); };
    const rk = TL.$('#tdRank'); if (rk) rk.onchange = () => { tf.rank = rk.value; render(); };
    const byId = id => T.decks.find(d => d.id === id);
    const ex = TL.$('#tdTPAll'); if (ex) ex.onclick = () => { const L = tdList(T); TL.planner.exportList('티어덱 ' + (RANK_KO[tf.rank] || tf.rank), TIERS.flatMap(t => L.filter(d => rs(d)?.tier === t).sort((a, b) => rs(a).avgPlace - rs(b).avgPlace)).concat(L.filter(d => !rs(d))).map(d => ({ name: `[${rs(d)?.tier || '-'}] ${deckTitle(d)}`, champs: d.units.map(u => u.champ) })), 'tft19-tier-deck-codes'); };
    TL.planner.bind(el); TL.$$('[data-tdopen]', el).forEach(b => b.onclick = () => { const id = b.dataset.tdopen; tdOpen[id] = tdOpen[id] ? null : (levelKeys(byId(id)).includes('8') ? '8' : 'final'); render(); document.getElementById('td-' + id)?.scrollIntoView({ block: 'nearest' }); });
    TL.$$('[data-tdlv]', el).forEach(b => b.onclick = () => { const [id, k] = b.dataset.tdlv.split('|'); tdOpen[id] = k; render(); });
    TL.$$('[data-tdload]', el).forEach(b => b.onclick = () => { const [id, k] = b.dataset.tdload.split('|'); loadDeck(byId(id), k); });
    TL.$$('[data-tdboard]', el).forEach(h => { const [id, k] = h.dataset.tdboard.split('|'); TL.board.render(h, boardUnits(byId(id), k), { mini: true }); });
  }
  function botMetaDeckHTML(d) {
    const nm = id => { const c = TL.data.champ(id); return c ? TL.data.name(c) : id; };
    const pct = n => Number.isFinite(n) ? (n * 100).toFixed(1) + '%' : '-';
    const pickPct = n => Number.isFinite(n) ? (n * 100).toFixed(2) + '%' : '-';
    const carries = (d.carries || []).map(id => `<span class="ai-meta-carry">${TL.esc(nm(id))}</span>`).join('');
    const units = (d.units || []).map(u => {
      const c = TL.data.champ(u.champ);
      return c ? `<span class="ai-meta-unit">${TL.ui.champ(c, 'xs')}<small>${TL.esc(TL.data.name(c))}</small></span>` : '';
    }).join('');
    const items = Object.entries(d.unitStats || {}).map(([cid, st]) => {
      const list = (st.top || []).map(x => TL.ui.item(x.item)).join('');
      return list ? `<div class="ai-meta-itemrow"><b>${TL.esc(nm(cid))}</b><span>${list}</span></div>` : '';
    }).join('');
    const timing = Object.entries(d.levelTiming || {}).map(([lv, round]) => `<span>Lv${lv} · ${TL.esc(round)}</span>`).join('');
    const metaTier = d.metaTier ? `MetaTFT ${TL.esc(d.metaTier)}` : 'MetaTFT 티어 미분류';
    const isOpen = !!open['ai:' + d.id];
    return `<article class="ai-meta-card">
      <div class="ai-meta-head">
        <div><div class="ai-meta-title">${TL.esc(d.nameKo || d.name)}</div><div class="ai-meta-sub">${TL.esc(d.name)} · ${TL.esc(d.styleGroup === 'reroll' ? '리롤 운영' : '고레벨 운영')} · ${metaTier}</div></div>
        <button type="button" class="sm" data-ai-open="${TL.esc(d.id)}">${isOpen ? '상세 닫기' : '운영 정보'}</button>
      </div>
      <div class="ai-meta-metrics">
        <span><b>${Number(d.avgPlace).toFixed(2)}</b><small>평균 등수</small></span>
        <span><b>${pct(d.top4)}</b><small>TOP4</small></span>
        <span><b>${pct(d.win)}</b><small>1등률</small></span>
        <span><b>${pickPct(d.pick)}</b><small>픽률</small></span>
      </div>
      <div class="ai-meta-carries">${carries}</div>
      <div class="ai-meta-units">${units}</div>
      ${isOpen ? `<div class="ai-meta-detail">
        <div><b>핵심 아이템 빌드</b>${items || '<p class="tiny">확인된 추천 아이템 조합이 없어.</p>'}</div>
        <div><b>봇 레벨 운영 기준</b><div class="ai-meta-timing">${timing}</div><p class="tiny">${d.styleGroup === 'reroll' ? '핵심 캐리 3성 목표. 3성 완성 전에는 해당 레벨에서 리롤하고, 완성 후 레벨업을 재개해.' : '정해진 레벨 타이밍에 경험치를 확보하고, 핵심 보드가 약하거나 체력이 낮을 때 상점을 새로고침해.'}</p></div>
        <div class="tiny">데이터 출처: ${(d.sourceCoverage || []).map(TL.esc).join(' · ')}</div>
        ${d.notes ? `<p class="tiny">${TL.esc(d.notes)}</p>` : ''}
      </div>` : ''}
    </article>`;
  }
  function renderBotMeta(el) {
    const M = window.TFT_BOT_META;
    if (!M) { el.innerHTML = tabsHTML() + '<div class="notice">19.2 현재 메타 데이터가 없어.</div>'; return; }
    const L = M.decks.slice().sort((a, b) => (a.avgPlace || 9) - (b.avgPlace || 9));
    el.innerHTML = tabsHTML() + `<div class="view-head"><div><h2>19.2b 현재 메타 <span class="muted small">봇 학습 데이터</span></h2>
      <p>2026-12-18 중간 조정 이후 · ${M.decks.length}개 조합 · 2026-12-21 정리</p></div>
      <div class="row"><span class="pill">19.2b</span><span class="pill">${M.opgg.analyzedBoards.toLocaleString('ko-KR')}개 분석 보드</span></div></div>
      <div class="notice blue ai-meta-note">OP.GG 최근 3일 Platinum+ 통계로 성적을 평가하고, MetaTFT Pro 조합·아이템과 LoLCHESS 메타 목록을 교차 참고했어. 아래 평균 등수·TOP4·1등률·픽률은 OP.GG, MetaTFT 등급은 전문가 큐레이션이야. 서로 다른 지표를 합쳐 하나의 공식 순위로 간주하지 않아.</div>
      <div class="ai-meta-sources"><a href="${TL.esc(M.opgg.url)}" target="_blank" rel="noopener noreferrer">OP.GG 최근 3일 통계</a><a href="${TL.esc(M.metaTft.url)}" target="_blank" rel="noopener noreferrer">MetaTFT Pro Comps</a><a href="${TL.esc(M.lolchess.url)}" target="_blank" rel="noopener noreferrer">LoLCHESS.GG 메타</a></div>
      <div class="ai-meta-grid">${L.map(botMetaDeckHTML).join('')}</div>
      <div class="notice tiny ai-meta-disclaimer">수치는 OP.GG 페이지 전체 분석 보드 수를 개별 덱 표본 수로 오해하지 않도록 개별 경기 수는 표시하지 않았어. 전체 원본 매치 데이터의 복제나 신경망 학습은 아니고, 공개 페이지에서 확인 가능한 메타 정보를 봇의 규칙 기반 의사결정에 연결한 데이터야.</div>`;
    TL.$('[data-ai-open]', el).forEach(btn => btn.onclick = () => { const k = 'ai:' + btn.dataset.aiOpen; open[k] = !open[k]; render(); });
  }
  function tabsHTML() {
    const T = TL.data.tierDecks(), M = TL.data.meta();
    return `<div class="td-maintabs"><button class="${tab === 'tier' ? 'gold' : ''}" data-mtab="tier">티어덱 <span class="tiny">레벨별 배치·아이템 (Blitz${T ? ' ' + TL.esc(T.meta.patch.split(' ')[0]) : ''})</span></button><button class="${tab === 'stats' ? 'gold' : ''}" data-mtab="stats">통계 덱 <span class="tiny">tft.ninja${M ? ' ' + TL.esc(TL.data.patchLabel(M.meta.patch || '')) : ''}</span></button><button class="${tab === 'ai' ? 'gold' : ''}" data-mtab="ai">19.2b 현재 메타 <span class="tiny">봇 운영 데이터</span></button></div>`;
  }
  function bindTabs(el) { TL.$$('[data-mtab]', el).forEach(b => b.onclick = () => { tab = b.dataset.mtab; render(); }); }
  function render() {
    const el = TL.$('#view-meta');
    if (tab === 'ai') { renderBotMeta(el); bindTabs(el); return; }
    if (tab === 'tier' && TL.data.tierDecks()) {
      const T = TL.data.tierDecks();
      el.innerHTML = `<div class="view-head"><div><h2>메타 덱 <span class="muted small">티어덱 · ${TL.esc(TL.data.patchLabel(T.meta.patch))}</span></h2><p>롤체지지 티어덱처럼: 등급별 덱 → 펼치면 레벨별 최적 배치(실제 칸 위치) · 유닛별 추천 아이템 · 증강 · 회전초밥 · 레벨업 타이밍</p></div><div class="row">${TL.statusPill(T.meta.status === 'historical-stats' ? 'historical-stats' : 'live')}<span class="tiny">${T.decks.length}개 덱</span></div></div>${tabsHTML()}${renderTier(el)}`;
      bindTabs(el); bindTier(el); return;
    }
    const M = TL.data.meta();
    if (!M) { el.innerHTML = `<div class="view-head"><div><h2>메타 덱</h2></div></div>${tabsHTML()}<div class="notice">메타 덱 데이터(meta-comps.json)가 없어. Data &amp; Settings에서 가져와 줘.</div>`; bindTabs(el); return; }
    const L = list(M); const m = M.meta;
    el.innerHTML = `<div class="view-head"><div><h2>메타 덱 <span class="muted small">${m.status === 'historical-stats' ? '이전 패치 ' + TL.esc(TL.data.patchLabel(m.patch || '')) : m.status === 'live-stats' ? '라이브 ' + TL.esc(TL.data.patchLabel(m.patch || '')) : 'PBE'} 통계 덱</span></h2><p>${TL.esc(m.scope || '')} · 집계 ${TL.esc(m.computedAt || '')} · 출처 <a href="${TL.esc(m.source?.[1] || '#')}" target="_blank" rel="noopener">${TL.esc(m.source?.[0] || '')}</a></p></div><div class="row">${TL.statusPill(m.status === 'historical-stats' ? 'historical-stats' : m.status === 'live-stats' ? 'live' : 'pbe')}<span class="tiny">${M.comps.length}개 조합</span></div></div>${tabsHTML()}
      <div class="notice tiny" style="margin-bottom:10px">${TL.esc(m.note || '')} 등급 기준: 조정 평균 등수 ${m.gradeRules?.tiers?.map(t => `${t.tier} &lt; ${t.below}`).join(' · ') || ''}. 롤체지지(lolchess.gg)는 자동 수집을 차단해, 같은 종류의 공개 통계(tft.ninja·Blitz)를 사용해.</div>
      <div class="panel" style="margin-bottom:12px"><div class="row"><input id="mQ" placeholder="챔피언·특성·아이템 검색 (한/영)" value="${TL.esc(f.q)}" style="flex:1;min-width:180px"/>
        <select id="mTier"><option value="all">전체 등급</option>${['S', 'A', 'B'].map(t => `<option ${f.tier === t ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <select id="mStyle"><option value="all">전체 유형</option><option value="reroll" ${f.style === 'reroll' ? 'selected' : ''}>리롤</option><option value="high-roll" ${f.style === 'high-roll' ? 'selected' : ''}>하이롤</option><option value="consistent" ${f.style === 'consistent' ? 'selected' : ''}>안정형</option></select>
        <select id="mSort"><option value="adjAvp" ${f.sort === 'adjAvp' ? 'selected' : ''}>평균 등수순</option><option value="playRate" ${f.sort === 'playRate' ? 'selected' : ''}>픽률순</option><option value="top4" ${f.sort === 'top4' ? 'selected' : ''}>TOP4순</option><option value="win" ${f.sort === 'win' ? 'selected' : ''}>1등률순</option></select>
        <label class="row tiny" title="tft.ninja가 기본으로 숨기는 덱(픽률 낮음·표본 적음·평균 등수 낮음)"><input type="checkbox" id="mHidden" ${f.showHidden ? 'checked' : ''}/> 저표본·숨김 덱 포함 (${M.comps.filter(c => c.hiddenByDefault).length})</label><span class="pill">${L.length}</span></div></div>
      <div id="mList">${L.map(compHTML).join('') || '<div class="empty">조건에 맞는 조합이 없어.</div>'}</div>`;
    const re = () => { f = { ...f, q: TL.$('#mQ').value, tier: TL.$('#mTier').value, style: TL.$('#mStyle').value, sort: TL.$('#mSort').value, showHidden: TL.$('#mHidden').checked }; render(); };
    TL.$('#mQ').oninput = TL.debounce(() => { re(); const i = TL.$('#mQ'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250);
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
