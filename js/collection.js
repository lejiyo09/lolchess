/* TFT Lab — arena / tactician / champion catalog */
'use strict';
(function (TL) {
  const PAGE_SIZE = 60;
  const S = { tab: 'arenas', query: '', filter: 'all', page: 0 };
  const tabs = {
    arenas: { label: '아레나', desc: '전장 외형', get: () => TL.data.arenas().filter(x => !x.hidden) },
    tacticians: { label: '전략가', desc: '꼬마 전설이 · 꼬마 챔피언', get: () => TL.data.tacticians() },
    champions: { label: '챔피언', desc: '초상화 · 스킬 · 기본 능력치', get: () => TL.data.champs() },
  };
  const esc = x => TL.esc(x == null ? '' : x);
  const name = x => TL.data.name(x);
  const image = (kind, x) => {
    if (kind === 'arenas') return TL.img.arena(x.id);
    if (kind === 'tacticians') return TL.img.tactician(x.id);
    return TL.img.champSplash(x.id) || TL.img.champ(x.id);
  };
  function khadaItems(payload) {
    if (Array.isArray(payload)) return payload;
    if (!payload || typeof payload !== 'object') return [];
    const pools = [payload.results, payload.models, payload.items, payload.data, payload.result, payload.hits];
    for (const pool of pools) {
      if (Array.isArray(pool)) return pool;
      if (pool && Array.isArray(pool.models)) return pool.models;
      if (pool && Array.isArray(pool.results)) return pool.results;
    }
    return [];
  }
  function khadaCandidateLabel(model) {
    return String(model.name || model.title || model.displayName || model.label || model.alias || ('Khada 모델 #' + model.id));
  }
  async function searchKhadaModels(kind, x) {
    const base = String(x.name || name(x));
    const terms = kind === 'champions' ? [base + ' TFT Set 19', base] : [base];
    if (x.nameKo && x.nameKo !== base) terms.push(String(x.nameKo));
    const found = [];
    for (const term of [...new Set(terms.map(v => v.trim()).filter(Boolean))]) {
      const response = await fetch('https://modelviewer.lol/api/search?query=' + encodeURIComponent(term), {
        method: 'GET', headers: { Accept: 'application/json' }
      });
      if (!response.ok) throw new Error('Khada 검색 응답 오류: ' + response.status);
      found.push(...khadaItems(await response.json()));
    }
    const unique = new Map();
    for (const model of found) {
      if (!model || model.id === undefined || model.id === null || !model.group) continue;
      const group = String(model.group).toLowerCase();
      if (!['tft', 'extras', 'lol'].includes(group)) continue;
      const item = { ...model, group, label: khadaCandidateLabel(model) };
      const key = [group, String(model.id), String(model.alias || ''), String(model.tier || '')].join(':');
      if (!unique.has(key)) unique.set(key, item);
    }
    const score = model => {
      const text = [model.label, model.alias, model.name, model.title].join(' ').toLowerCase();
      let value = 0;
      if (kind === 'tacticians' && model.group === 'tft') value += 100;
      if (kind === 'champions') {
        if (/tft19|tft_19|tft set 19/.test(text)) value += 100;
        if (model.group === 'extras') value += 25;
      }
      if (kind === 'arenas' && /arena|board|map|stage|전장|결투장/.test(text)) value += 100;
      return value;
    };
    return [...unique.values()].sort((a,b) => score(b)-score(a) || a.label.localeCompare(b.label,'ko'));
  }
  function khadaEmbedUrl(model) {
    const params = new URLSearchParams();
    params.set('id', String(model.id));
    params.set('group', String(model.group));
    params.set('lang', 'ko-KR');
    params.set('dark', 'true');
    if (model.alias) params.set('alias', String(model.alias));
    if (model.tier !== undefined && model.tier !== null) params.set('tier', String(model.tier));
    return 'https://modelviewer.lol/embed?' + params.toString();
  }
  function getAll() {
    let rows = tabs[S.tab].get();
    const q = S.query.trim().toLocaleLowerCase();
    if (S.tab === 'tacticians' && S.filter !== 'all') rows = rows.filter(x => String(x.tier) === S.filter);
    if (S.tab === 'champions' && S.filter !== 'all') rows = rows.filter(x => String(x.cost) === S.filter);
    if (q) rows = rows.filter(x => {
      const fields = [x.name, x.nameKo, x.id, x.riotId, x.sourceKey];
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
      '<span class="tc-entry-meta">' + meta + '</span>' +
      '<span class="tc-entry-model">Khada 3D 모델 검색</span>' +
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
  function detail(kind, x) {
    const src = image(kind, x);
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
      '<div class="tc-model-box"><div class="tc-model-state">Khada 3D 모델 뷰어</div>' +
      '<p>Khada 검색 API에서 이 항목과 이름이 비슷한 모델을 찾아. 결과를 직접 선택하면 이 창 안에서 3D로 볼 수 있어.</p>' +
      '<button id="tcKhadaSearch" class="sm primary" type="button">Khada에서 3D 모델 찾기</button>' +
      '<div id="tcKhadaResults" class="tc-khada-results" aria-live="polite"></div>' +
      '<div id="tcKhadaViewer"></div>' +
      '<p class="tc-khada-credit">모델은 Khada의 공식 임베드로만 표시돼. Khada 워터마크와 하단 표시줄을 유지해.</p>' +
      '<a class="tc-khada-link" href="https://modelviewer.lol/tft?lang=ko-KR" target="_blank" rel="noopener noreferrer">Khada TFT 모델 목록 열기</a></div></div></div>';
    TL.modal('콘텐츠 상세', html);
    const searchBtn = TL.$('#tcKhadaSearch');
    if (searchBtn) searchBtn.onclick = async () => {
      const resultsEl = TL.$('#tcKhadaResults');
      const viewerEl = TL.$('#tcKhadaViewer');
      searchBtn.disabled = true;
      searchBtn.textContent = 'Khada 모델 검색 중…';
      resultsEl.textContent = '검색 중…';
      viewerEl.innerHTML = '';
      try {
        const matches = await searchKhadaModels(kind, x);
        if (!matches.length) {
          resultsEl.innerHTML = '<div class="tc-khada-empty">이름으로 찾은 모델이 없어. Khada 전체 목록에서 직접 확인해 줘.</div>';
        } else {
          const shown = matches.slice(0, 16);
          resultsEl.innerHTML = '<div class="tc-khada-heading">검색 결과 ' + matches.length + '개 · 표시 ' + shown.length + '개</div>' +
            shown.map((model, index) =>
              '<button type="button" class="tc-khada-option" data-khada-index="' + index + '">' +
              '<span>' + esc(model.label) + '</span><small>' + esc(model.group.toUpperCase()) +
              ' · ID ' + esc(model.id) + (model.alias ? ' · ' + esc(model.alias) : '') + '</small></button>'
            ).join('');
          TL.$$('[data-khada-index]', resultsEl).forEach(button => {
            button.onclick = () => {
              const model = shown[Number(button.dataset.khadaIndex)];
              if (!model) return;
              viewerEl.innerHTML = '<iframe class="tc-khada-frame" title="' + esc(model.label) +
                ' 3D 모델" src="' + esc(khadaEmbedUrl(model)) +
                '" loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
              TL.$$('[data-khada-index]', resultsEl).forEach(item => item.classList.toggle('active', item === button));
            };
          });
        }
      } catch (error) {
        console.warn('Khada model search failed', error);
        resultsEl.innerHTML = '<div class="tc-khada-empty">Khada 검색 API에 연결하지 못했어. 새 창에서 모델을 직접 검색해 줘.</div>';
      } finally {
        searchBtn.disabled = false;
        searchBtn.textContent = '다시 검색';
      }
    };
    const art = TL.$('.tc-detail-art img');
    if (art) art.onerror = () => { art.style.opacity = '.12'; };
  }
  function render() {
    const el = TL.$('#view-collection');
    const arenaN = TL.data.arenas().filter(x => !x.hidden).length;
    const tactN = TL.data.tacticians().length;
    const champN = TL.data.champs().length;
    el.innerHTML = '<div class="view-head"><div><h2>콘텐츠 도감 <span class="muted small">Collection</span></h2>' +
      '<p>19.2 공식 명칭과 이미지 자료 · Khada 3D 모델 임베드 연동</p></div>' +
      '<div class="row"><span class="pill">' + arenaN.toLocaleString('ko-KR') + ' 아레나</span><span class="pill">' + tactN.toLocaleString('ko-KR') + ' 전략가</span><span class="pill">' + champN.toLocaleString('ko-KR') + ' 챔피언</span></div></div>' +
      '<div class="tc-panel"><div class="tc-tabs">' +
      Object.keys(tabs).map(k => '<button type="button" data-tc-tab="' + k + '" class="' + (S.tab === k ? 'active' : '') + '">' + tabs[k].label + '<small>' + tabs[k].desc + '</small></button>').join('') +
      '</div><div class="tc-toolbar"><input id="tcSearch" type="search" value="' + esc(S.query) + '" placeholder="이름, 영문명, ID 검색"/>' +
      '<select id="tcFilter" aria-label="목록 필터">' +
      (S.tab === 'tacticians' ? '<option value="all">전체 티어</option><option value="1">티어 1</option><option value="2">티어 2</option><option value="3">티어 3</option>'
        : S.tab === 'champions' ? '<option value="all">전체 코스트</option>' + [1,2,3,4,5,7].map(n => '<option value="' + n + '">' + n + '코스트</option>').join('')
        : '<option value="all">전체 아레나</option>') +
      '</select><span id="tcCount" class="tc-count"></span></div>' +
      '<div id="tcGrid" class="tc-grid"></div>' +
      '<div class="tc-pagination"><button id="tcPrev" class="sm" type="button">이전</button><span id="tcPage"></span><button id="tcNext" class="sm" type="button">다음</button></div></div>' +
      '<div class="notice blue tc-model-note"><b>3D 모델 표시</b> · Khada 검색 결과를 선택하면 공식 임베드 뷰어가 열려. 모델 파일을 이 저장소에 복사하지 않으며, Khada의 워터마크와 표시줄을 유지해.</div>';
    TL.$$('[data-tc-tab]', el).forEach(btn => btn.onclick = () => {
      S.tab = btn.dataset.tcTab; S.query = ''; S.filter = 'all'; S.page = 0; render();
    });
    TL.$('#tcSearch').oninput = e => { S.query = e.target.value; S.page = 0; renderGrid(); };
    TL.$('#tcFilter').value = S.filter;
    TL.$('#tcFilter').onchange = e => { S.filter = e.target.value; S.page = 0; renderGrid(); };
    TL.$('#tcPrev').onclick = () => { S.page--; renderGrid(); };
    TL.$('#tcNext').onclick = () => { S.page++; renderGrid(); };
    renderGrid();
  }
  TL.views.collection = { render };
})(window.TL);
