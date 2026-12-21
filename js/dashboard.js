/* Dashboard — Set 19.2 data status, saved comps, match history and simulator overview */
'use strict';
(function (TL) {
  const V = {};
  function render() {
    const el = TL.$('#view-dashboard'); const s = TL.state; const p = TL.data.patch(); const b = TL.data.bundle();
    const games = (s.records?.games || []).filter(g => Number(g.myPlace) >= 1);
    const rec = TL.views.records.agg(games);
    const sims = s.simHistory || [];
    const simAvg = sims.length ? (TL.sum(sims.map(h => h.placement)) / sims.length).toFixed(2) : '-';
    const rows = ['champions', 'traits', 'augments', 'items', 'shop-odds', 'game-rules'].map(f => [f, b[f].meta?.status, b[f].meta?.patch]);
    const M = TL.data.meta(), T = TL.data.tierDecks();
    const historical = M?.meta?.status === 'historical-stats' || T?.meta?.status === 'historical-stats';
    const statusLabel = b.champions.meta.status === 'partial-live' ? '19.2 공식 변경 반영 · 일부 엔진 세부 검증 필요' : '데이터 상태 확인';
    el.innerHTML = `<div class="view-head"><div><h2>개요 <span class="muted small">Overview</span></h2><p>TFT Set 19.2 · Prismatic Tour</p></div></div>
    <div class="kpis" style="margin-bottom:12px">
      <div class="kpi"><span>데이터 패치</span><b class="gold-t">19.2</b><small>${TL.esc(p.built || '')} 갱신</small></div>
      <div class="kpi"><span>저장 조합</span><b>${s.comps.length}</b><small>팀 빌더</small></div>
      <div class="kpi"><span>매치 기록</span><b>${rec.n || 0}</b><small>평균 ${rec.n ? rec.avg.toFixed(2) : '-'}위 · TOP4 ${rec.n ? Math.round(rec.top4 * 100) + '%' : '-'}</small></div>
      <div class="kpi"><span>시뮬레이션</span><b>${sims.length}게임</b><small>평균 ${simAvg}위${s.sim && s.sim.phase !== 'over' ? ' · 진행 중 ' + s.sim.stage + '-' + s.sim.round : ''}</small></div>
      <div class="kpi"><span>증강 선택 기록</span><b>${s.augLab.history.length}</b><small>Augment Lab</small></div>
      <div class="kpi"><span>정찰 레이아웃</span><b>${s.scout.layouts.length}</b><small>배치안 저장</small></div>
    </div>
    <div class="grid g2">
      <div class="col" style="gap:12px">
        <div class="panel"><h3>데이터 상태 <button class="xs" data-go="settings">데이터 관리 →</button></h3>
          <div class="notice tiny" style="margin-bottom:8px">${TL.esc(statusLabel)} · 데이터 버전 <b>${TL.esc(p.dataVersion)}</b>. 특성·챔피언·아이템·증강은 공식 19.2 변경값을 반영했어. 상점 확률은 19.1d 값 유지, 메타 통계는 이전 패치 자료야.</div>
          <table class="table"><tbody>${rows.map(([f, st, pt]) => `<tr><td>${f}</td><td>${TL.statusPill(st || 'unverified')}</td><td class="tiny">${TL.esc(pt || '')}</td></tr>`).join('')}</tbody></table>
        </div>
        ${(() => { if (!M) return ''; const top = M.comps.filter(c => !c.hiddenByDefault).slice(0, 5); const label = M.meta.status === 'historical-stats' ? '이전 패치 참고 메타' : '메타 TOP 5'; return `<div class="panel"><h3>${label} <button class="xs" data-go="meta">전체 보기 →</button></h3><div class="tiny" style="margin-bottom:6px">${TL.esc(M.meta.scope || '')} · ${TL.esc(M.meta.computedAt || '')}</div>${top.map(c => `<div class="row between" style="padding:5px 0;border-bottom:1px solid var(--line)"><span class="row nw" style="gap:6px"><span class="mc-tier ${TL.esc(c.tier)}" style="width:22px;height:25px;font-size:11px">${TL.esc(c.tier)}</span><b class="small">${TL.esc(TL.data.koLabel(c.name))}</b></span><span class="row nw" style="gap:2px">${c.units.slice(0, 5).map(u => TL.ui.champ(TL.data.champ(u.champ), 'xs')).join('')}<span class="tiny" style="margin-left:6px">${c.adjAvp} · TOP4 ${Math.round(c.top4 * 100)}%</span></span></div>`).join('')}</div>`; })()}
        <div class="panel"><h3>최근 매치</h3>${games.slice(0, 6).map(g => `<div class="row between small" style="padding:4px 0;border-bottom:1px solid var(--line)"><span>${TL.esc(g.date)} · ${TL.esc(g.event || '일반 게임')} · ${TL.esc(g.comp || '')}</span><b class="${+g.myPlace <= 4 ? 'green-t' : 'red-t'}">${g.myPlace}위</b></div>`).join('') || '<div class="empty">기록된 매치가 없어. <button class="xs" data-go="records">기록 추가</button></div>'}</div>
      </div>
      <div class="col" style="gap:12px">
        <div class="panel"><h3>바로가기</h3>
          <div class="row wrap"><button class="sm" data-go="builder">팀 빌더</button><button class="sm" data-go="meta">메타 덱</button><button class="sm" data-go="sim">운영 시뮬레이터</button><button class="sm" data-go="augments">증강 연구실</button><button class="sm" data-go="scout">정찰</button><button class="sm" data-go="drill">판단력 연습</button><button class="sm" data-go="records">매치 기록</button></div>
        </div>
        <div class="panel"><h3>19.2 주요 변경</h3><ul class="tiny" style="line-height:1.7;margin:0;padding-left:18px">
          <li>챔피언·특성·증강·아이템 밸런스 업데이트</li>
          <li>골드 구독 조우자: 매 스테이지 골드 지급</li>
          <li>슈퍼스타 조우자: 3전투마다 시작 챔피언 지급</li>
          <li>Star Power 일시 비활성화 · Hundred Percent Chance Of Slay 추가</li>
          <li>메타 덱 통계는 19.1c/19.1d 수집본이라 현재 패치의 추천 통계가 아님</li>
        </ul></div>
        ${sims.length ? `<div class="panel"><h3>최근 시뮬레이션</h3>${sims.slice(0, 5).map(h => `<div class="row between small" style="padding:4px 0;border-bottom:1px solid var(--line)"><span>${TL.fmtDate(h.date)} · ${TL.esc((h.traits || []).slice(0, 2).join(', '))}</span><span>리롤 ${h.stats?.rollGold || 0}G · <b class="${h.placement <= 4 ? 'green-t' : 'red-t'}">${h.placement}위</b></span></div>`).join('')}</div>` : ''}
      </div>
    </div>`;
    TL.$$('[data-go]', el).forEach(a => a.onclick = e => { e.preventDefault(); TL.go(a.dataset.go); });
  }
  V.render = render;
  TL.views.dashboard = V;
})(window.TL);
