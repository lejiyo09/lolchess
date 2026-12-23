/* TFT Lab — arena / tactician / champion catalog */
'use strict';
(function (TL) {
  const PAGE_SIZE = 60;
  const S = { tab: 'arenas', query: '', filter: 'all', page: 0 };
  const tabs = {
    arenas: { label: '아레나', desc: '전장 외형', get: () => TL.data.arenas().filter(x => !x.hidden) },
    tacticians: { label: '전략가', desc: '게임에서 쓸 전략가 고르기', get: collectionTacticians },
    champions: { label: '챔피언', desc: '초상화 · 스킬 · 기본 능력치', get: () => TL.data.champs() },
  };
  const esc = x => TL.esc(x == null ? '' : x);
  function collectionTacticians() {
    return TL.data.tacticians().filter(x => TL.tactician.has(x.id)); // those with a model
  }
  const name = x => TL.data.name(x);
  const image = (kind, x) => {
    if (kind === 'arenas') return TL.img.arena(x.id);
    if (kind === 'tacticians') return TL.img.tactician(x.id) || TL.tactician.face(String(x.id));
    return TL.img.champSplash(x.id) || TL.img.champ(x.id);
  };
  function getAll() {
    let rows = tabs[S.tab].get();
    const q = S.query.trim().toLocaleLowerCase();
    if (S.tab === 'tacticians' && S.filter !== 'all') rows = rows.filter(x => String(x.tier) === S.filter);
    if (S.tab === 'champions' && S.filter !== 'all') rows = rows.filter(x => String(x.cost) === S.filter);
    if (q) rows = rows.filter(x => {
      const fields = [name(x), x.name, x.nameKo, x.id, x.riotId, x.sourceKey];
      if (S.tab === 'champions') fields.push(x.role, x.roleKo, ...(x.traits || []));
      return fields.some(v => String(v || '').toLocaleLowerCase().includes(q));
    });
    rows = rows.slice().sort((a, b) => name(a).localeCompare(name(b), 'ko') || String(a.id).localeCompare(String(b.id), 'en', { numeric: true }));
    return rows;
  }
  function cardHTML(kind, x) {
    const src = image(kind, x);
    const nm = name(x);
    const meta = kind === 'arenas' ? '아레나 · ID ' + (x.riotId || x.id)
      : kind === 'tacticians' ? '전략가 · 티어 ' + (x.tier || '?') + ' · ID ' + x.id
      : String(x.cost) + '코스트 · ' + esc(TL.data.role(x));
    const thumbClass = kind === 'champions' ? 'tc-thumb tc-champ-thumb' : 'tc-thumb';
    return '<button type="button" class="tc-entry" data-tc-kind="' + kind + '" data-tc-id="' + esc(x.id) + '">' +
      '<span class="' + thumbClass + '">' + (src ? '<img loading="lazy" src="' + esc(src) + '" alt="' + esc(nm) + '" draggable="false">' : '<span class="tc-noart">IMAGE<br>READY</span>') + '</span>' +
      '<span class="tc-entry-name">' + esc(nm) + '</span>' +
      '<span class="tc-entry-meta">' + meta + (TL.localModels.has(kind, x.id) || (kind === 'champions' && TL.cdragonModel(x.id)) ? ' · 3D' : '') + '</span>' + (kind === 'tacticians' && String(x.id) === TL.tactician.mine() ? '<span class="tc-worn">장착 중</span>' : '') +
      '</button>';
  }
  function renderGrid() {
    const grid = TL.$('#tcGrid');
    if (!grid) return;
    const rows = getAll();
    const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    S.page = Math.max(0, Math.min(S.page, pages - 1));
    const shown = rows.slice(S.page * PAGE_SIZE, (S.page + 1) * PAGE_SIZE);
    grid.innerHTML = shown.length ? shown.map(x => cardHTML(S.tab, x)).join('') :
      '<div class="tc-empty">검색 결과가 없어. 검색어 또는 필터를 바꿔 봐.</div>';
    TL.$('#tcCount').textContent = rows.length.toLocaleString('ko-KR') + '개 항목';
    TL.$('#tcPage').textContent = (S.page + 1) + ' / ' + pages;
    TL.$('#tcPrev').disabled = S.page === 0;
    TL.$('#tcNext').disabled = S.page >= pages - 1;
    TL.$$('[data-tc-kind]', grid).forEach(btn => {
      btn.onclick = () => {
        const x = rows.find(row => String(row.id) === btn.dataset.tcId);
        if (x) detail(S.tab, x);
      };
    });
    TL.$$('img', grid).forEach(img => img.onerror = () => { img.style.opacity = '.15'; img.alt = '이미지 로드 실패'; });
  }
  // Khada 모델은 약관상 공식 임베드로만 표시한다 (GLB 추출·저장 금지, 워터마크/하단 바 유지).
  const KHADA = { tacticians: { 1: { id: '1', group: 'tft' } } };
  const khadaUrl = m => 'https://modelviewer.lol/embed?' + new URLSearchParams({ id: m.id, group: m.group, lang: 'ko-KR', dark: 'true' });
  async function showGlb(box, url) {
    box.innerHTML = '<div class="tc-stage"><span class="muted small">불러오는 중…</span></div>';
    const stage = box.firstChild;
    await TL.loadModelViewer();
    const v = await window.TFT_MODEL_VIEWER(stage, url);
    stage.querySelector('span')?.remove();
    if (v.animations.length < 2) return;
    const sel = document.createElement('select');
    sel.setAttribute('aria-label', '애니메이션');
    sel.innerHTML = v.animations.map(a => '<option' + (a === v.initial ? ' selected' : '') + '>' + esc(a) + '</option>').join('');
    sel.onchange = () => v.play(sel.value);
    box.appendChild(sel);
  }
  async function showLocal(box, kind, id) {
    const url = URL.createObjectURL(await TL.localModels.get(kind, id));
    try { await showGlb(box, url); } finally { URL.revokeObjectURL(url); }
  }
  function renderLocalBar() {
    const el = TL.$('#tcLocal'); if (!el) return;
    const n = TL.localModels.count;
    el.innerHTML = '<button id="tcGlbAdd" class="sm" type="button">내 GLB 불러오기</button><input id="tcGlbFile" type="file" accept=".zip,.glb,model/gltf-binary" multiple hidden>' +
      (n ? '<button id="tcGlbClear" class="sm danger" type="button">모두 삭제</button>' : '') +
      '<span id="tcGlbState" class="muted small">' + (n ? '3D 모델 ' + n + '개 저장됨 · 이 브라우저에만 보관' : '여러 파일 선택 가능 · 이 브라우저에만 저장되고 업로드되지 않아') + '</span>';
    const input = TL.$('#tcGlbFile');
    TL.$('#tcGlbAdd').onclick = () => input.click();
    input.onchange = async () => {
      const files = [...input.files]; if (!files.length) return;
      TL.$('#tcGlbAdd').disabled = true;
      const r = await TL.localModels.add(files, (i, all) => { const s = TL.$('#tcGlbState'); if (s) s.textContent = '저장 중 ' + i + ' / ' + all; });
      renderLocalBar(); if (TL.$('#tcGrid')) renderGrid();
      const list = (label, a) => a.length ? '<p><b>' + label + ' ' + a.length + '개</b><br><span class="muted small">' + a.map(esc).join('<br>') + '</span></p>' : '';
      TL.modal('GLB 불러오기 결과', '<p>' + r.saved + '개를 저장했어.</p>' + (r.full ? '<p>저장 공간이 부족해서 중간에 멈췄어.</p>' : '') +
        list('이름이 맞는 항목이 없음', r.unmatched) + list('손상됐거나 저장하지 못한 파일', r.broken));
    };
    const clear = TL.$('#tcGlbClear');
    if (clear) clear.onclick = () => TL.confirm('3D 모델 삭제', '이 브라우저에 저장된 3D 모델 ' + n + '개를 모두 지울까?', async () => {
      try { await TL.localModels.clear(); } catch (e) { TL.toast('삭제하지 못했어', 'bad'); }
      renderLocalBar(); renderGrid();
    }, '삭제', 'danger');
  }
  function detail(kind, x) {
    const src = image(kind, x);
    const model = KHADA[kind]?.[x.id]; // 강도깨비 GLB에는 몸통 색(전용 셰이더)이 없어 임베드를 우선한다
    const glb = !model && TL.models[{ arenas: 'arena', tacticians: 'tactician', champions: 'champion' }[kind]](x.id);
    const local = !model && TL.localModels.has(kind, x.id);
    const cd = !model && !local && !glb && kind === 'champions' && TL.cdragonModel(x.id);
    let facts = '';
    if (kind === 'arenas') {
      facts = '<div class="tc-fact"><span>Riot ID</span><b>' + esc(x.riotId) + '</b></div>' +
        '<div class="tc-fact"><span>Data Dragon 키</span><b>' + esc(x.sourceKey) + '</b></div>';
    } else if (kind === 'tacticians') {
      facts = '<div class="tc-fact"><span>티어</span><b>' + esc(x.tier) + '</b></div>' +
        '<div class="tc-fact"><span>Riot ID</span><b>' + esc(x.riotId) + '</b></div>';
    } else {
      const st = x.stats || {};
      const ab = TL.data.abil(x);
      facts = '<div class="tc-fact"><span>코스트</span><b>' + esc(x.cost) + '</b></div>' +
        '<div class="tc-fact"><span>역할</span><b>' + esc(TL.data.role(x) || '-') + '</b></div>' +
        '<div class="tc-fact"><span>능력치</span><b>체력 ' + esc(st.hp || '-') + ' · 공격력 ' + esc(st.ad || '-') + ' · 공격 속도 ' + esc(st.as || '-') + ' · 사거리 ' + esc(st.range || '-') + '</b></div>' +
        '<div class="tc-fact"><span>특성</span><b>' + esc((x.traits || []).map(t => TL.data.tn(t)).join(' · ')) + '</b></div>' +
        (ab ? '<div class="tc-ability"><b>' + esc(ab.name) + '</b><p>' + esc(ab.desc) + '</p></div>' : '');
    }
    const html = '<div class="tc-detail">' +
      '<div class="tc-detail-art">' + (src ? '<img src="' + esc(src) + '" alt="' + esc(name(x)) + '">' : '') + '</div>' +
      '<div class="tc-detail-info"><div class="tc-detail-title">' + esc(name(x)) + '</div>' +
      (x.nameKo ? '<div class="tc-detail-en">' + esc(x.name) + '</div>' : '') +
      facts +
      (kind === 'tacticians' ? '<button id="tcWear" class="sm primary" type="button"' + (String(x.id) === TL.tactician.mine() ? ' disabled>장착 중' : '>장착') + '</button> ' : '') +
      (local || glb || cd || model ? '<button id="tcModelLoad" class="sm primary" type="button">3D 모델 보기</button> <span class="muted small">' + (local || glb || cd ? '드래그로 회전 · 휠로 확대' : 'Khada 제공 · 인터넷 필요') + '</span>' : '') +
      '</div>' + (local || glb || cd || model ? '<div id="tcModel" class="tc-model" hidden></div>' : '') + '</div>';
    TL.modal('콘텐츠 상세', html);
    const wear = TL.$('#tcWear'); if (wear) wear.onclick = () => { TL.state.settings.tactician = String(x.id); TL.save(); wear.disabled = true; wear.textContent = '장착 중'; if (TL.$('#tcGrid')) renderGrid(); TL.preload?.tactician?.(); };
    const load = TL.$('#tcModelLoad');
    if (load) load.onclick = () => {
      const box = TL.$('#tcModel');
      if (local || glb || cd) { box.hidden = false; load.disabled = true; (local ? showLocal(box, kind, x.id) : showGlb(box, glb || cd)).catch(() => { box.innerHTML = '<div class="tc-empty">3D 모델을 불러오지 못했어.</div>'; load.disabled = false; }); return; }
      box.innerHTML = '<iframe src="' + esc(khadaUrl(model)) + '" title="' + esc(name(x)) + ' 3D 모델 (Khada)" allowfullscreen></iframe>';
      box.hidden = false; load.disabled = true;
    };
    const art = TL.$('.tc-detail-art img');
    if (art) art.onerror = () => { art.style.opacity = '.12'; };
  }
  function render() {
    const el = TL.$('#view-collection');
    const arenaN = TL.data.arenas().filter(x => !x.hidden).length;
    const tactN = collectionTacticians().length;
    const champN = TL.data.champs().length;
    el.innerHTML = '<div class="view-head"><div><h2>콘텐츠 도감 <span class="muted small">Collection</span></h2>' +
      '<p>19.2 공식 명칭과 이미지 자료</p></div>' +
      '<div class="row"><span class="pill">' + arenaN.toLocaleString('ko-KR') + ' 아레나</span><span class="pill">' + tactN.toLocaleString('ko-KR') + ' 전략가</span><span class="pill">' + champN.toLocaleString('ko-KR') + ' 챔피언</span></div></div>' +
      '<div class="tc-panel"><div class="tc-tabs">' +
      Object.keys(tabs).map(k => '<button type="button" data-tc-tab="' + k + '" class="' + (S.tab === k ? 'active' : '') + '">' + tabs[k].label + '<small>' + tabs[k].desc + '</small></button>').join('') +
      '</div><div class="tc-toolbar"><input id="tcSearch" type="search" value="' + esc(S.query) + '" placeholder="이름, 영문명, ID 검색"/>' +
      '<select id="tcFilter" aria-label="목록 필터">' +
      (S.tab === 'tacticians' ? '<option value="all">전체 티어</option><option value="1">티어 1</option><option value="2">티어 2</option><option value="3">티어 3</option>'
        : S.tab === 'champions' ? '<option value="all">전체 코스트</option>' + [1,2,3,4,5,7].map(n => '<option value="' + n + '">' + n + '코스트</option>').join('')
        : '<option value="all">전체 아레나</option>') +
      '</select><span id="tcCount" class="tc-count"></span></div>' +
      '<div id="tcLocal" class="tc-local"></div><div id="tcGrid" class="tc-grid"></div>' +
      '<div class="tc-pagination"><button id="tcPrev" class="sm" type="button">이전</button><span id="tcPage"></span><button id="tcNext" class="sm" type="button">다음</button></div></div>' ;

    TL.$$('[data-tc-tab]', el).forEach(btn => btn.onclick = () => {
      S.tab = btn.dataset.tcTab; S.query = ''; S.filter = 'all'; S.page = 0; render();
    });
    TL.$('#tcSearch').oninput = e => { S.query = e.target.value; S.page = 0; renderGrid(); };
    TL.$('#tcFilter').value = S.filter;
    TL.$('#tcFilter').onchange = e => { S.filter = e.target.value; S.page = 0; renderGrid(); };
    TL.$('#tcPrev').onclick = () => { S.page--; renderGrid(); };
    TL.$('#tcNext').onclick = () => { S.page++; renderGrid(); };
    renderGrid(); renderLocalBar();
    TL.localModels.ready.then(() => { if (TL.localModels.count && TL.$('#tcGrid')) { renderGrid(); renderLocalBar(); } });
  }
  TL.views.collection = { render };
})(window.TL);
