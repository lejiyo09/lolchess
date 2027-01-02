/* The Season 19 client around the game: home, mode select, lobby, queue, ready check, collection, leaderboard, end of game.
   Laid out on the client's 1920 × 1080 screen from recordings of it (docs/CLIENT.md); its own pictures and fonts come from CommunityDragon, nothing of a screen is baked into a background. */
'use strict';
(function (TL) {
  const G = 'https://explore.communitydragon.org/tft/19.1.0/tft/plugins/gamefeatures/', SH = G + 'ui_shared/content/', IC = SH + 'textures/icons/', HOME = G + 'ui_home/content/', LOB = G + 'ui_lobbies_shared/content/textures/', MODE = G + 'mode_frontend/content/queues/textures/', JOUR = G + 'ui_19/content/journal/textures/', EOG = G + 'ui_endofgame/content/textures/';
  const esc = TL.esc, $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)], O = () => TL.online.state;
  const cfg = () => TL.state.client ||= {}; // mode last played, what was seen

  /* ---------- parts shared by all screens ---------- */
  const icon = (name, cls = '', base = IC) => `<i class="ci ${cls}" style="--i:url(${base}${name}.png)"></i>`;
  const menuIcon = n => icon('t_icon_' + n, 'lum', G + 'ui_menu/content/textures/');
  /* The play button, drawn from the client's three masks (t_playbutton_l1–3, 512 × 256): gold frame, dark bed, cyan and blue arrow */
  let pbn = 0;
  const playBtn = (id, label, cls = '') => { const k = 'pb' + ++pbn; return `<button type="button" class="pb ${cls}" id="${id}"><svg viewBox="0 0 320 160" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="${k}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b4893a"/><stop offset=".72" stop-color="#ad8436"/><stop offset=".8" stop-color="#ff9f3e"/><stop offset=".88" stop-color="#fff36a"/><stop offset="1" stop-color="#ffe45c"/></linearGradient>
      <linearGradient id="${k}c" x1="0" y1="0" x2="1" y2=".25"><stop offset="0" stop-color="#1f9fc4"/><stop offset=".6" stop-color="#17a7bd"/><stop offset="1" stop-color="#1ff4ff"/></linearGradient>
      <linearGradient id="${k}b" x1="0" y1="0" x2="1" y2=".15"><stop offset="0" stop-color="#3fa9f5"/><stop offset=".12" stop-color="#1c62cf"/><stop offset=".45" stop-color="#1b50cf"/><stop offset=".75" stop-color="#1f8fd6"/><stop offset="1" stop-color="#2388ad"/></linearGradient>
      <linearGradient id="${k}s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8fd8ff" stop-opacity="0"/><stop offset=".5" stop-color="#9fe6ff" stop-opacity=".55"/><stop offset="1" stop-color="#8fd8ff" stop-opacity="0"/></linearGradient>
      <clipPath id="${k}m"><path d="M65 34H250L278 80L250 126H65C40 126 30 104 30 80S40 34 65 34Z"/></clipPath></defs>
      <path class="pb-bed" d="M52 7H320V153H52C22 153 5 122 5 80S22 7 52 7Z"/><path class="pb-fr" stroke="url(#${k}g)" d="M54 10H316V150H54C25 150 8 120 8 80S25 10 54 10Z"/><path class="pb-in" d="M52 22H306V138H52C28 138 17 110 17 80S28 22 52 22Z"/>
      <path class="pb-cy" stroke="url(#${k}c)" d="M52 24H272L306 80L272 136H52C30 136 21 110 21 80S30 24 52 24Z"/><path class="pb-bl" fill="url(#${k}b)" d="M52 27H270L302 80L270 133H52C33 133 24 108 24 80S33 27 52 27Z"/>
      <path class="pb-ln" d="M65 36H258L286 80L258 124H65C44 124 33 104 33 80S44 36 65 36Z"/><g clip-path="url(#${k}m)"><rect class="pb-sh" x="-120" y="0" width="120" height="160" fill="url(#${k}s)" transform="skewX(-24)"/></g></svg>
      <img src="${SH}widgets/buttons/button_play/textures/t_tft_logo.png" alt=""><span>${label}</span></button>`; };
  const back = (title, id = 'clBack') => `<button type="button" class="cl-back" id="${id}"><svg viewBox="0 0 20 16" aria-hidden="true"><path d="M12 1L3 8l9 7M19 1l-9 7 9 7" /></svg>${title}</button>`;
  const brown = (id, label, cls = '', attr = '') => `<button type="button" class="cl-btn ${cls}" ${id ? `id="${id}"` : ''} ${attr}>${label}</button>`;
  const round = (id, inner, title, cls = '') => `<button type="button" class="cl-rd ${cls}" id="${id}" title="${title}" aria-label="${title}">${inner}</button>`;
  const bar = () => { const n = O().asks.length + O().invites.length; return `<div class="cl-bar"><button type="button" data-cl="teams" title="내 팀" aria-label="내 팀">${menuIcon('planner')}</button><button type="button" data-cl="social" title="친구" aria-label="친구">${menuIcon('profile')}${n ? `<b>${n}</b>` : ''}</button><button type="button" data-cl="settings" title="설정" aria-label="설정">${menuIcon('settings')}</button></div>`; };
  const pic = id => TL.tactician.face(TL.tactician.use(id));
  const art = id => TL.img.tactician(id) || pic(id);
  const me = () => ({ name: TL.myName(), tag: O().me?.tag || '', tac: TL.tactician.mine() });
  const rankNow = () => { const p = TL.views.ranked._api.profile(), v = p.placementsPlayed < 5, i = v ? null : p.rankIndex, r = v ? null : TL.views.ranked.rankAt(i); return { p, v, r, name: v ? '배치 중' : TL.views.ranked.rankLabel(i), line: v ? `배치 ${p.placementsPlayed}/5` : `${TL.views.ranked.rankLabel(i)} ${p.lp.toLocaleString()} LP` }; };

  /* ---------- the stage: 1080 lines high, as wide as the window ---------- */
  let shown = null;
  function fit() {
    if (!shown) return; const el = $('.cl', shown), w = innerWidth, h = innerHeight; if (!el) return; const tall = w / h < 1.25, s = tall ? w / 1100 : Math.min(w / 1920, h / 1080);
    el.classList.toggle('tall', tall); const st = el.style; st.setProperty('--s', s); st.setProperty('--w', w / s + 'px'); st.setProperty('--h', h / s + 'px'); shown.dispatchEvent(new CustomEvent('cl-fit', { detail: { w: w / s, h: h / s, s, tall } }));
  }
  addEventListener('resize', fit);
  function screen(name, html) { const v = $('#view-' + name); shown = v; const old = $('.cl', v), again = old && old.dataset.of === name; if (again) TL.morph($('.cl-s', v), html); else v.innerHTML = `<div class="cl cl-${name}" data-of="${name}"><div class="cl-s">${html}</div></div>`; fit(); wireBar(v); return $('.cl-s', v); }
  const on = (r, q, f) => $$(q, r).forEach(b => { b.onclick = e => f(b, e); });
  function wireBar(r) { on(r, '[data-cl]', b => ({ teams, social, settings: () => TL.views.sim._api.openSettings() })[b.dataset.cl]?.()); }
  function teams() { TL.views.sim._api.openTeams(); }
  /* A window over the screen in the client's frame; stays until closed */
  function sheet(cls, html, wire) { closeSheet(); const el = document.createElement('div'); el.className = 'cl-over ' + cls; el.innerHTML = html; const host = shown && $('.cl-s', shown); if (!host) return; host.after(el); el.addEventListener('pointerdown', e => { if (e.target === el || e.target.closest('[data-shut]')) closeSheet(); }); wire?.(el); return el; }
  const closeSheet = () => { const el = $('.cl-over'); if (el) { el._gone?.(); el.remove(); } };
  addEventListener('keydown', e => { if (e.key === 'Escape' && $('.cl-over')) { closeSheet(); e.stopImmediatePropagation(); } }, true);

  /* ---------- account and friends ---------- */
  const offline = '온라인 서버가 아직 연결되지 않아 AI 상대로만 플레이할 수 있어요.';
  function account() {
    const o = O(), m = me(), r = rankNow();
    sheet('sh-acc', `<div class="cl-win w-acc"><button type="button" class="cl-x" data-shut aria-label="닫기"></button><h3>프로필</h3><div class="ac-top"><img src="${pic(m.tac)}" alt=""><div><b>${esc(m.name)}<small>${m.tag ? '#' + m.tag : ''}</small></b><span>${r.line}</span></div></div>
      <label class="ac-nm">이름<input id="acName" maxlength="16" value="${esc(m.name)}"><button type="button" class="cl-btn" id="acSave">변경</button></label>
      ${o.on ? `<p>${o.user?.isAnonymous ? '게스트 계정이에요. 브라우저 데이터를 지우면 사라지니 Google 계정에 연결해 두세요.' : 'Google 계정으로 로그인했어요.'}</p><div class="ac-b">${o.user?.isAnonymous ? brown('acGoogle', 'Google 계정 연결') : ''}${brown('acOut', '로그아웃')}` : TL.online.can ? `<p>로그인하면 랭크, 친구, 파티와 매칭을 사용할 수 있어요.</p><div class="ac-b">${brown('acGoogle', 'Google로 로그인')}${brown('acGuest', '게스트로 시작')}` : `<p>${offline}</p><div class="ac-b">`}${brown('acRec', '전적 보기')}</div><em class="cl-err">${esc(o.err)}</em></div>`, el => {
      const go = (q, f) => { const b = $(q, el); if (b) b.onclick = async () => { b.disabled = true; await f(); if (el.isConnected) O().err ? account() : closeSheet(); draw(); }; };
      go('#acGoogle', TL.online.google); go('#acGuest', TL.online.guest); go('#acOut', TL.online.out); $('#acRec', el).onclick = () => TL.go('history');
      go('#acSave', async () => { const n = $('#acName', el).value.replace(/[\u0000-\u001f#<>]/g, '').trim().slice(0, 16); if (n.length < 2) { O().err = '이름은 2~16자로 지어 주세요.'; return; } if (O().on) return TL.online.rename(n); O().err = ''; TL.state.settings.mpName = TL.state.settings.playerName = n; TL.save(); });
    });
  }
  function social() {
    if (!O().on) return account(); const paint = el => { const o = O(); el.innerHTML = `<aside class="cl-side"><button type="button" class="cl-x" data-shut aria-label="닫기"></button><h3>친구 <small>${o.friends.filter(f => f.here).length}/${o.friends.length}</small></h3>
      <form id="frAdd"><input placeholder="이름#0000" aria-label="친구 추가" maxlength="21"><button class="cl-rd" title="친구 추가" aria-label="친구 추가">${icon('t_icon_addfriend')}</button></form><em class="cl-err">${esc(o.err)}</em><div class="fr-list">
      ${o.invites.map(i => `<div class="fr ask"><b>${esc(i.name)}</b><span>파티 초대</span>${brown('', '참가', 'x-in', `data-inv="${i.id}"`)}${brown('', '거절', 'x-no', `data-inv="${i.id}"`)}</div>`).join('')}
      ${o.asks.map(f => `<div class="fr ask"><b>${esc(f.name)}#${f.tag}</b><span>${f.by === TL.online.uid() ? '요청을 보냈어요' : '친구 요청'}</span>${f.by === TL.online.uid() ? '' : brown('', '수락', '', `data-yes="${f.id}"`)}${brown('', f.by === TL.online.uid() ? '취소' : '거절', '', `data-drop="${f.id}"`)}</div>`).join('')}
      ${o.friends.map(f => `<div class="fr ${f.here ? 'on' : ''}"><img src="${pic(f.tac)}" alt=""><b>${esc(f.name)}<small>#${f.tag}</small></b><span>${f.here ? '온라인' : '오프라인'}</span>${f.here ? brown('', '초대', '', `data-call="${f.uid}"`) : ''}<button type="button" class="fr-x" data-drop="${f.id}" title="친구 삭제" aria-label="친구 삭제">${icon('t_icon_x')}</button></div>`).join('') || (o.asks.length + o.invites.length ? '' : '<p>이름#0000으로 친구를 추가해 보세요.</p>')}</div></aside>`;
      $('#frAdd', el).onsubmit = async e => { e.preventDefault(); const f = $('input', e.target); if (await TL.online.befriend(f.value)) { f.value = ''; TL.toast('친구 요청을 보냈어요.', 'ok'); } };
      on(el, '[data-yes]', b => TL.online.agree(b.dataset.yes)); on(el, '[data-drop]', b => TL.online.drop(b.dataset.drop)); on(el, '[data-call]', async b => { b.disabled = true; if (await TL.online.invite(b.dataset.call)) { TL.toast('파티에 초대했어요.', 'ok'); if (TL.current !== 'lobby') lobby(cfg().mode); } });
      on(el, '[data-inv]', async b => { const i = O().invites.find(x => x.id === b.dataset.inv), yes = b.classList.contains('x-in'); await TL.online.answer(i, yes); if (yes && O().party) { closeSheet(); lobby(O().party.mode); } });
    };
    const el = sheet('sh-soc', '', paint); el._paint = () => { const f = $('#frAdd input', el), v = f?.value, at = document.activeElement === f; paint(el); if (v) $('#frAdd input', el).value = v; if (at) $('#frAdd input', el).focus(); };
  }

  /* ---------- home ---------- */
  const HH = HOME + 'widgets/moments/s19_ionicspark_homehub/textures/', CARD = G + 'ui_19/content/store/textures/ionicspark/set19is_eventtab_cards/cards/', FLOW = G + 'ui_19/content/set19playflow/textures/';
  const NEWS = [{ art: FLOW + 't_keyart19_background.png', tag: '19시즌', text: 'TFT TOUR COLLECTION', go: () => TL.go('tour') }, { art: MODE + 'cards/t_modeselect_ranked_banner.png', card: true, tag: '랭크', text: '랭크 게임', go: () => lobby('ranked') }];
  let news = 0, turn = 0;
  const V = { client: true };
  V.render = () => {
    const m = me(), r = rankNow(), T = TL.tour, game = TL.state.sim && TL.state.sim.phase !== 'over';
    const el = screen('home', `<div class="hm-bg"><img src="${HH}t_s19_is_hh_bg_nightcity_v02.png" alt=""></div><img class="hm-keys" src="${HOME}textures/background/t_musicbars_set19.png" alt="">
      <div class="hm-mid"><img class="hm-br" src="${CARD}t_ionicspark_briar-art.png" alt=""><img class="hm-gw" src="${CARD}t_exaltedionicspark_gwen-art.png" alt=""><img class="hm-au" src="${CARD}t_ionicspark_aurora-art.png" alt=""></div><img class="hm-vig" src="${HH}t_s19_is_hh_bg_nightcity_vignette_v02.png" alt=""><img class="hm-logo" src="${HH}t_set19is_sticker_logo_light.png" alt="Ionic Spark">
      <button type="button" class="hm-me" id="hmMe"><img src="${pic(m.tac)}" alt=""><b>${esc(m.name)}<small>${m.tag ? '#' + m.tag : ''}</small></b><span>${r.r ? `<img src="${rankPic(r.r.tier)}" alt="">` : ''}${r.line}</span></button>${bar()}
      <nav class="hm-nav" aria-label="홈">
        <button type="button" data-go="tour">${icon('t_grouptask19_icon', 'pic', JOUR)}<span>TOUR COLLECTION</span><b class="cl-pill">${T.points()}/360</b></button>
        <button type="button" data-go="loadout">${icon('t_backpack_icon')}<span>소장품</span></button><button type="button" data-go="leaders">${icon('t_trophy_icon')}<span>순위표</span></button>
        <a href="https://teamfighttactics.leagueoflegends.com/ko-kr/news/tags/patch-notes/" target="_blank" rel="noopener">패치 노트 ${esc(TL.data.patch().targetPatch || '19.2')} ${icon('t_icon_hyperlink')}</a></nav>
      <div class="hm-news"><button type="button" class="nw" id="hmNews"></button><div class="nw-dots">${NEWS.map((_, i) => `<button type="button" data-nw="${i}" aria-label="${i + 1}번째 소식"></button>`).join('')}</div></div>
      ${playBtn('hmPlay', game ? '게임으로 돌아가기' : '플레이', game ? 'long' : '')}`);
    const show = () => { const n = NEWS[news], b = $('#hmNews', el); if (!b) return; b.className = 'nw' + (n.card ? ' card' : ''); b.innerHTML = `<i style="background-image:url(${n.art})"></i><em>${n.tag}</em><span>${n.text}</span>`; b.onclick = n.go; $$('[data-nw]', el).forEach((d, i) => d.classList.toggle('on', i === news)); };
    show(); on(el, '[data-nw]', b => { news = +b.dataset.nw; show(); }); clearInterval(turn); turn = setInterval(() => { if (TL.current !== 'home') return clearInterval(turn); if ($('.cl-over') || document.hidden) return; news = (news + 1) % NEWS.length; show(); }, 7000);
    on(el, '[data-go]', b => TL.go(b.dataset.go)); $('#hmMe', el).onclick = account; $('#hmPlay', el).onclick = () => game ? TL.go('sim') : modes();
  };
  const rankPic = tier => `https://ddragon.leagueoflegends.com/cdn/16.24.1/img/tft-regalia/${tier[0].toUpperCase() + tier.slice(1)}.png`;

  /* ---------- mode select ---------- */
  const MODES = { normal: { name: '일반', card: 'normal', icon: 'normal' }, ranked: { name: '랭크 게임', card: 'ranked', icon: 'ranked' } };
  function modes() { sheet('sh-mode', `<div class="md">${Object.entries(MODES).map(([k, m], i) => `<button type="button" data-mode="${k}" style="--c:url(${MODE}cards/t_modeselect_${m.card}_banner.png);--d:${i * .06}s"><i class="md-bg"></i><i class="md-art"></i><span>${m.name}</span><em>${`<img src="${MODE}icons/t_modeselect_${m.icon}_icon.png" alt="">`}</em></button>`).join('')}</div>`, el => on(el, '[data-mode]', b => { closeSheet(); if (TL.current === 'lobby' && O().party) TL.online.mode(b.dataset.mode); lobby(b.dataset.mode); })); }

  /* ---------- lobby, queue ---------- */
  const SEATS = [[977, 500, 250, 168], [1322, 500, 262, 168], [1660, 495, 262, 176], [1153, 690, 262, 178], [1508, 690, 264, 178], [1140, 322, 240, 168], [1485, 322, 240, 160]]; // of the guests, in the order they fill up
  const L = { d3: null, key: '' }, alone = () => !O().on || cfg().foes === 'ai'; // without strangers: AI in every other seat
  const lobby = mode => { cfg().mode = MODES[mode] ? mode : 'normal'; TL.save(); TL.go('lobby'); };
  const modeNow = () => O().party?.mode || cfg().mode || 'normal';
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function figures(field, list) { // the tacticians on their platforms, as living models
    const key = JSON.stringify(list.map(p => [p.tac, p.x, p.y])); if (key === L.key && L.d3 && field.isConnected && L.field === field) return; const view = TL.arena.stage(); if (!view?.ground) return; L.key = key; if (L.field !== field) { L.d3?.stop(); L.d3 = null; }
    $$('.lb-fig', field).forEach(e => e.remove()); list.forEach((p, i) => { const e = document.createElement('span'); e.className = 'lb-fig'; e.dataset.seat = i; e.style.cssText = `left:${p.x / 19.2}%;top:${p.y / 10.8}%`; e.innerHTML = `<img src="${pic(p.tac)}" alt="">`; field.append(e); }); // their own business: TL.morph leaves this layer alone
    L.field = field; L.d3 ||= TL.battle3d.attach(field, view, null, {}, null); L.d3.statics(list.map((p, i) => ({ id: 'lb' + i + ':' + p.tac, tactician: true, tac: p.tac, star: 1, side: 'E', tall: p.tall, at: view.ground(p.x, p.y), node: $(`[data-seat="${i}"]`, field) })));
  }
  const W = { client: true, leave() { L.d3?.stop(); L.d3 = L.field = null; L.key = ''; closeSheet(); } };
  W.render = () => {
    TL.arena.warm(); const o = O(), p = o.party, mode = modeNow(), rk = rankNow(), t = o.ticket, boss = TL.online.boss(), uid = TL.online.uid(), over = p && p.uids.length > TL.online.LIMIT[mode];
    const crew = p ? [p.leader, ...p.uids.filter(u => u !== p.leader)].map(u => ({ uid: u, name: p.people[u]?.name || '?', tac: u === uid ? TL.tactician.mine() : p.people[u]?.tac })) : [{ uid, name: me().name, tac: TL.tactician.mine() }], mine = p && crew.findIndex(c => c.uid === uid) || 0, seats = p ? SEATS.slice(0, TL.online.LIMIT[mode] - 1) : [];
    const plate = (c, i) => `<span class="lb-nm ${c.uid === uid ? 'me' : ''}"><img src="${pic(c.tac)}" alt=""><b>${esc(c.name)}${p && c.uid === p.leader ? icon('t_crown_icon') : ''}</b></span>`;
    const el = screen('lobby', `<div class="lb-bg"></div><div class="lb-map">
        <div class="lb-field ar-field"></div>
        ${seats.map(([x, y, w, h], i) => { const c = crew[i + 1]; return `<button type="button" class="lb-seat ${c ? 'full' : ''}" data-guest="${c ? c.uid : ''}" style="left:${x - w / 2}px;top:${y - h / 2}px;width:${w}px;height:${h}px" ${c && (!boss || c.uid === uid) ? 'disabled' : ''} aria-label="${c ? esc(c.name) : '친구 초대'}">${c ? '' : icon('t_icon_plus')}</button>`; }).join('')}
        ${crew.slice(0, 8).map((c, i) => { const [x, y] = i ? SEATS[i - 1] : [505, 564]; return `<span class="lb-at" style="left:${x}px;top:${y + 10}px">${plate(c, i)}</span>`; }).join('')}
        ${mode === 'ranked' && !p ? `<div class="lb-rank">${rk.r ? `<img src="${rankPic(rk.r.tier)}" alt="">` : `<img class="none" src="${MODE}icons/t_modeselect_ranked_icon.png" alt="">`}<b>${rk.v ? '배치 게임' : rk.name}</b><em>${rk.v ? `${rk.p.placementsPlayed}/5` : rk.p.lp.toLocaleString() + ' LP'}</em></div>` : ''}</div>
      ${back(MODES[mode].name)}${bar()}
      <div class="lb-gear"><button type="button" id="lbTac" title="전략가" aria-label="전략가 바꾸기"><img src="${art(TL.tactician.mine())}" alt=""></button><button type="button" id="lbAll" class="cl-rd" title="소장품" aria-label="소장품">${icon('t_menu_icon')}</button><button type="button" id="lbArena" title="결투장: ${esc(arenaName(TL.arena.worn))}" aria-label="결투장 바꾸기"><img src="${arenaFace(TL.arena.worn)}" alt="" onerror="this.onerror=null;this.src='assets/arenas/default-arena.webp'"></button></div>
      ${p ? `<div class="lb-party"><button type="button" id="lbCode" title="파티 코드 복사">파티 코드 <b>${o.code}</b>${icon('t_icon_copy')}</button>${brown('lbLeave', '파티 나가기')}</div>` : `<div class="lb-party">${brown('lbMake', '파티 생성', t ? 'off' : '')}${o.on ? brown('lbJoin', '코드로 참가', t ? 'off' : '') : ''}</div>`}
      ${p ? `<div class="lb-chat"><div>${p.chat.slice(-8).map(c => `<p><b>${esc(c.n)}</b>: ${esc(c.t)}</p>`).join('')}</div><form id="lbSay"><span>파티 ${icon('t_icon_dots')}</span><input id="lbText" maxlength="120" placeholder="메시지를 입력하세요..." autocomplete="off"><button aria-label="보내기">${icon('t_simplearrow_right_icon')}</button></form></div>` : ''}
      <p class="lb-say">${esc(o.err || (over ? `이 모드는 ${TL.online.LIMIT[mode]}명까지 함께할 수 있어요.` : !o.on ? TL.online.can ? '사람과 함께하려면 로그인하세요.' : offline : ''))}</p>
      ${boss && !t ? `<div class="lb-foe" role="radiogroup" aria-label="상대">${[['ai', 'AI와 바로 시작'], ['all', `사람 찾기 (${TL.online.WAIT}초)`]].map(([k, n]) => brown('', n, (k === 'ai') === alone() ? 'on' : '', `data-foe="${k}" role="radio" aria-checked="${(k === 'ai') === alone()}"`)).join('')}</div>` : ''}
      ${t ? `<div class="lb-q">${round('lbStop', icon('t_icon_x'), '취소', t.member ? 'off' : '')}<div class="q-pill"><b id="lbTime">${clock(waited(t))}</b><small>${t.ai ? 'AI와 시작하는 중' : `${TL.online.WAIT}초 뒤 AI와 시작`}</small></div></div>` : playBtn('lbGo', '시작', boss && !over ? '' : 'off')}`);
    const list = crew.slice(0, 8).map((c, i) => { const [x, y] = i ? SEATS[i - 1] : [505, 564]; return { tac: TL.tactician.use(c.tac), x, y: y - 17, tall: i ? 1.4 : 2.05 }; }); figures($('.lb-field', el), list);
    const c = (q, f) => { const b = $(q, el); if (b) b.onclick = f; };
    c('#clBack', async () => { if (O().party) await TL.online.leave(); else await stop(); TL.go('home'); }); c('#lbTac', () => { C.tab = 'tac'; TL.go('loadout'); }); c('#lbAll', () => TL.go('loadout')); c('#lbArena', () => { C.tab = 'arena'; TL.go('loadout'); });
    c('#lbMake', () => O().on ? TL.online.create(modeNow()) : account()); c('#lbJoin', joinBox); c('#lbLeave', TL.online.leave); c('#lbCode', async () => { try { await navigator.clipboard.writeText(O().code); TL.toast('파티 코드를 복사했어요.', 'ok'); } catch (e) { TL.toast(O().code); } });
    on(el, '[data-guest]', b => b.dataset.guest ? guestMenu(b.dataset.guest) : social()); c('#lbGo', go); c('#lbStop', stop);
    on(el, '[data-foe]', b => { if (b.dataset.foe === 'all' && !O().on) return TL.online.can ? account() : TL.toast(offline); cfg().foes = b.dataset.foe; TL.save(); draw(); });
    const say = $('#lbSay', el); if (say) say.onsubmit = e => { e.preventDefault(); const f = $('#lbText', el), v = f.value; f.value = ''; TL.online.say(v); }; const log = $('.lb-chat>div', el); if (log) log.scrollTop = 1e6;
    tickOn(); ready();
  };
  function joinBox() { sheet('sh-ask', `<div class="cl-win w-ask"><button type="button" class="cl-x" data-shut aria-label="닫기"></button><h3>파티 참가</h3><input id="jcCode" maxlength="6" placeholder="파티 코드 6자리" aria-label="파티 코드" autocomplete="off"><em class="cl-err"></em><div class="ac-b">${brown('jcGo', '참가')}</div></div>`, el => { const f = $('#jcCode', el), go = async () => { if (await TL.online.join(f.value)) closeSheet(); else $('.cl-err', el).textContent = O().err; }; f.focus(); f.onkeydown = e => { if (e.key === 'Enter') go(); }; $('#jcGo', el).onclick = go; }); }
  function guestMenu(u) { const n = O().party.people[u]?.name; sheet('sh-ask', `<div class="cl-win w-ask"><button type="button" class="cl-x" data-shut aria-label="닫기"></button><h3>${esc(n)}</h3><div class="ac-b">${brown('gmUp', '파티장 위임')}${brown('gmOut', '내보내기')}</div></div>`, el => { $('#gmUp', el).onclick = () => { TL.online.promote(u); closeSheet(); }; $('#gmOut', el).onclick = () => { TL.online.kick(u); closeSheet(); }; }); }
  const waited = t => Math.max(0, (TL.online.now() - t.at) / 1000);
  function go() {
    const s = TL.state.sim, start = () => { if (O().on) TL.online.queue(modeNow(), alone()); else enter(modeNow()); };
    if (s && s.phase !== 'over') return sheet('sh-ask', `<div class="cl-win w-ask"><button type="button" class="cl-x" data-shut aria-label="닫기"></button><h3>진행 중인 게임이 있어요</h3><p>돌아가거나, 버리고 새 게임을 찾을 수 있어요.</p><div class="ac-b">${brown('ogBack', '돌아가기')}${brown('ogNew', '새 게임 찾기')}</div></div>`, el => { $('#ogBack', el).onclick = () => TL.go('sim'); $('#ogNew', el).onclick = () => { closeSheet(); if (s.mp && !s.mp.ended) TL.mp.disconnect(true); TL.state.sim = null; TL.save(); start(); }; });
    start();
  }
  const stop = async () => { if (O().ticket) await TL.online.cancel(); draw(); };
  let tick = 0;
  function tickOn() { if (!tick) tick = setInterval(() => {
    const t = O().ticket; if (!t && !O().match) { clearInterval(tick); tick = 0; return badge(); }
    const b = $('#lbTime'); if (b && t) b.textContent = clock(waited(t)); badge(); ready();
  }, 200); }
  // The queue goes on while another page is open: a small clock leads back to the lobby
  function badge() { const t = O().ticket, want = t && TL.current !== 'lobby' && TL.current !== 'sim'; let el = $('#clQueue'); if (!want) return el?.remove(); if (!el) { el = document.createElement('button'); el.id = 'clQueue'; el.type = 'button'; el.onclick = () => TL.go('lobby'); document.body.append(el); } el.textContent = `게임을 찾는 중 ${clock(waited(t))}`; }

  /* ---------- ready check: over everything ---------- */
  function ready() {
    const m = O().match, uid = TL.online.uid(); let el = $('#clReady'); if (!m) { if (el && !el.dataset.done) el.remove(); return; }
    if (m.uids?.length === 1 && O().ticket?.ai) { if (L.took !== m.id) { L.took = m.id; TL.online.accept(); } return; } // nobody to wait for, and the start was asked for just now
    const left = Math.max(0, (m.end - Date.now()) / 1000), yes = m.ok?.includes(uid), no = m.no?.includes(uid);
    if (!el) { el = document.createElement('div'); el.id = 'clReady'; el.className = 'cl-ready'; el.setAttribute('role', 'dialog'); el.innerHTML = `<div class="rd"><img class="rd-tk" src="${SH}textures/t_readycheck_ticks.png" alt=""><i class="rd-bg"></i><svg viewBox="0 0 372 372" aria-hidden="true"><circle cx="186" cy="186" r="178"/><circle class="rd-ring" cx="186" cy="186" r="178" pathLength="100"/></svg><i class="rd-fl"></i><div class="rd-tx">${icon('t_icon_swords')}<small>${MODES[m.mode]?.name || '일반'}</small><b></b></div>${round('rdNo', icon('t_icon_x'), '거절')}<button type="button" id="rdYes"><span>수락!</span></button><em></em></div>`; document.body.append(el);
      $('#rdYes', el).onclick = () => { TL.online.accept(); ready(); }; $('#rdNo', el).onclick = () => TL.online.decline(); }
    el.classList.toggle('yes', !!yes); el.classList.toggle('no', !!no); $('.rd-tx b', el).textContent = yes ? '게임 수락됨' : no ? '거절함' : '게임을 찾았습니다'; $('em', el).textContent = yes ? m.uids?.length > 1 ? `${m.ok.length}/${m.uids.length}` : '' : Math.ceil(left); $('#rdYes', el).disabled = !!(yes || no); el.style.setProperty('--p', left / TL.online.ACCEPT);
  }
  function enter(mode) { if (mode === 'ranked') { TL.state.sim = null; return TL.views.ranked.startMatch(); } TL.views.sim._api.newGame({ combatMode: 'battle', encounter: 'random', botDiff: 'normal' }); TL.save(); TL.go('sim'); }

  /* ---------- collection ---------- */
  const C = { q: '', pick: null };
  const X = { client: true };
  /* The arenas that can be worn: a square picture of each from the client (TFT set data), the worn one is played on from the next game on */
  const arenaFace = id => TL.img.arena(TL.data.arenas().find(a => a.riotId === String(TL.arena.ARENAS[id].riot) && !a.hidden)?.id), arenaName = id => TL.arena.ARENAS[id][TL.data.ko() ? 'name' : 'en'];
  function arenas() {
    const A = TL.arena.ARENAS, face = arenaFace, nm = arenaName, worn = TL.arena.worn, now = A[C.arena] ? C.arena : worn, on1 = now === worn;
    const el = screen('loadout', `<div class="lo-bg"></div>${back('소장품')}${bar()}${tabs('arena')}
      <div class="lo-list"><div>${Object.keys(A).map(id => `<button type="button" class="${id === now ? 'on' : ''} ${id === worn ? 'worn' : ''}" data-arena="${id}" title="${esc(nm(id))}"><img src="${face(id)}" alt="${esc(nm(id))}"></button>`).join('')}</div></div>
      <div class="lo-show"><div class="lo-pic"><img src="${face(now)}" alt=""></div><b>${esc(nm(now))}</b>${brown('loWear', on1 ? '장착됨' : '장착', on1 ? 'off' : 'cy')}</div>`);
    $('#clBack', el).onclick = () => TL.go(C.from || 'home'); on(el, '[data-lo]', pickTab); on(el, '[data-arena]', b => { C.arena = b.dataset.arena; X.render(); });
    $('#loWear', el).onclick = () => { if (on1) return; TL.arena.wear(now); X.render(); };
  }
  const tabs = t => `<nav class="lo-tabs">${[['tac', 't_icon_tactician', '꼬마 전설이'], ['arena', 't_arena_icon', '결투장'], ['boom', 't_boom_icon', '펑펑 효과'], ['gate', 't_portal_icon', '차원문']].map(([k, i, n]) => `<button type="button" data-lo="${k}" class="${k === t ? 'on' : ''}">${icon(i)}${n}</button>`).join('')}</nav>`;
  /* Booms and portals: what the client has of them (js/looks.js), by rarity; a boom with three pictures comes in three levels */
  const LOOKS = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/assets/loadouts/', RARE = { Prestige: '프레스티지', Mythic: '신화', Legendary: '전설', Standard: '일반' };
  const boomFace = ([b, n]) => { const x = TL.looks.booms.find(x => String(x[0]) === b); return x ? `${LOOKS}tftdamageskins/${x[4][Math.min(x[4].length, +n || 1) - 1]}` : ''; };
  const boomNow = () => { const w = TL.tactician.worn(); if (w) return w.split(':'); const own = Object.entries(TL.tactician.TIED).find(([, t]) => String(t) === TL.tactician.mine()); return [own ? own[0] : '0']; }; // nothing chosen: a prestige tactician has its own
  function looks(tab) {
    const boom = tab === 'boom', ko = TL.data.ko(), all = (boom ? TL.looks.booms : TL.looks.gates).map(x => ({ id: String(x[0]), name: ko ? x[1] : x[2], rare: x[3], pics: boom ? x[4] : [x[4]] })), dir = LOOKS + (boom ? 'tftdamageskins/' : 'tftzoomskins/'), [worn, wl] = boom ? boomNow() : [TL.tactician.wornGate() || TL.tactician.GATE];
    const now = all.find(x => x.id === (C.look ?? worn)) || all[0], lv = now.pics.length < 2 ? 1 : C.lv || (now.id === worn && +wl) || now.pics.length, on1 = now.id === worn && (now.pics.length < 2 || (+wl || now.pics.length) === lv);
    const found = () => { const q = C.q.trim().toLowerCase(), g = {}; all.forEach(x => { if (!q || x.name.toLowerCase().includes(q)) (g[x.rare] ||= []).push(x); });
      return Object.keys(RARE).filter(r => g[r]).map(r => `<h4>${RARE[r]} <small>${g[r].length}</small></h4><div>${g[r].map(x => `<button type="button" class="${x.id === now.id ? 'on' : ''} ${x.id === worn ? 'worn' : ''}" data-look="${x.id}" title="${esc(x.name)}"><img loading="lazy" src="${dir + x.pics.at(-1)}" alt="${esc(x.name)}"></button>`).join('')}</div>`).join('') || '<h4>검색 결과가 없어요.</h4>'; };
    const was = $('.cl-loadout .lo-list, .lo-list')?.scrollTop, el = screen('loadout', `<div class="lo-bg"></div>${back('소장품')}${bar()}${tabs(tab)}
      <div class="lo-find"><label>${icon('t_search_icon')}<input id="loQ" placeholder="검색" value="${esc(C.q)}" aria-label="${boom ? '펑펑 효과' : '차원문'} 검색"></label></div>
      <div class="lo-list">${found()}</div>
      <div class="lo-show"><div class="lo-pic"><img src="${dir + now.pics[lv - 1]}" alt=""></div><b>${esc(now.name)}</b>${now.pics.length > 1 ? `<div class="lo-lv" role="radiogroup" aria-label="단계">${now.pics.map((p, i) => `<button type="button" role="radio" aria-checked="${i + 1 === lv}" class="${i + 1 === lv ? 'on' : ''}" data-lv="${i + 1}" title="${i + 1}단계"><img src="${dir + p}" alt="${i + 1}단계"></button>`).join('')}</div>` : ''}${brown('loWear', on1 ? '장착됨' : '장착', on1 ? 'off' : 'cy')}</div>`);
    if (was) $('.lo-list', el).scrollTop = was; $('#clBack', el).onclick = () => TL.go(C.from || 'home'); on(el, '[data-lo]', pickTab); on(el, '[data-lv]', b => { C.look = now.id; C.lv = +b.dataset.lv; X.render(); });
    const picks = () => on(el, '[data-look]', b => { C.look = b.dataset.look; C.lv = 0; X.render(); }); picks(); $('#loQ', el).oninput = e => { C.q = e.target.value; $('.lo-list', el).innerHTML = found(); picks(); };
    $('#loWear', el).onclick = () => { if (on1) return; const s = TL.state.settings; if (boom) s.boom = now.pics.length > 1 ? `${now.id}:${lv}` : now.id; else s.portal = now.id; TL.save(); X.render(); };
  }
  const pickTab = b => { if (C.tab !== b.dataset.lo) { C.q = ''; C.look = C.pick = null; C.lv = 0; } C.tab = b.dataset.lo; X.render(); const l = $('.lo-list'); if (l) l.scrollTop = 0; };
  X.render = () => {
    if (C.tab === 'arena') return arenas(); if (C.tab === 'boom' || C.tab === 'gate') return looks(C.tab);
    const all = TL.tactician.list().map(id => ({ id, x: TL.data.tacticians().find(t => String(t.id) === id) })).map(t => ({ ...t, name: t.x ? TL.data.name(t.x) : '강가 도깨비' })), kind = t => (t.x && (TL.data.ko() ? t.x.speciesKo || t.x.species : t.x.species)) || family(t.name), order = l => ({ legend: 0, chibi: 1, unbound: 2 })[l[0].x?.kind] ?? 0, now = all.find(t => t.id === (C.pick || TL.tactician.mine())) || all[0], on1 = now.id === TL.tactician.mine(); // by species, as the client's own list of them does (companions.json); 해방된 아리 stands with 아리
    const found = () => { const q = C.q.trim().toLowerCase(), groups = {}; all.forEach(t => { if (!q || `${t.name} ${kind(t)}`.toLowerCase().includes(q)) (groups[kind(t)] ||= []).push(t); }); Object.values(groups).forEach(l => l.sort((a, b) => a.id - b.id));
      return Object.entries(groups).sort((a, b) => order(a[1]) - order(b[1]) || a[0].localeCompare(b[0], 'ko')).map(([g, l]) => `<h4>${esc(g)} <small>${l.length}</small></h4><div>${l.map(t => `<button type="button" class="${t.id === now.id ? 'on' : ''} ${t.id === TL.tactician.mine() ? 'worn' : ''}" data-tac="${t.id}" title="${esc(t.name)}"><img loading="lazy" src="${art(t.id)}" alt="${esc(t.name)}"></button>`).join('')}</div>`).join('') || '<p>찾는 전략가가 없어요.</p>'; };
    const el = screen('loadout', `<div class="lo-bg"></div>${back('소장품')}${bar()}${tabs('tac')}
      <div class="lo-find"><label>${icon('t_search_icon')}<input id="loQ" placeholder="검색" value="${esc(C.q)}" aria-label="전략가 검색"></label></div>
      <div class="lo-list">${found()}</div>
      <div class="lo-show"><div class="lo-pic"><img src="${art(now.id)}" alt=""></div><b>${esc(now.name)}</b>${brown('loWear', on1 ? '장착됨' : '장착', on1 ? 'off' : 'cy')}</div>`);
    $('#clBack', el).onclick = () => TL.go(C.from || 'home'); on(el, '[data-lo]', pickTab); const picks = () => on(el, '[data-tac]', b => { C.pick = b.dataset.tac; X.render(); }); picks(); $('#loQ', el).oninput = e => { C.q = e.target.value; $('.lo-list', el).innerHTML = found(); picks(); }; // only the list is drawn anew: the field keeps the pointer and the syllable being typed
    $('#loWear', el).onclick = () => { if (on1) return; TL.state.settings.tactician = now.id; TL.save(); TL.online.wear(); X.render(); };
  };
  const family = n => { const w = n.replace(/\s*\(.*\)$/, '').split(' '); return n.startsWith('미니 ') ? '미니 챔피언' : w[w.length - 1]; };

  /* ---------- leaderboard ---------- */
  const B = { list: null, client: true };
  const Y = { client: true };
  Y.render = () => {
    const o = O(), rows = B.list, el = screen('leaders', `<div class="lo-bg"></div>${back('순위표')}${bar()}<div class="ld"><header><span>순위</span><span>플레이어</span><span>티어</span><span>LP</span><span>승리</span><span>순방 확률</span></header><div class="ld-l">${!o.on ? `<p>${TL.online.can ? '로그인하면 순위표를 볼 수 있어요.' : offline}</p>` : !rows ? '<p>불러오는 중…</p>' : rows.map((u, i) => { const k = u.rank, r = TL.views.ranked.rankAt(k.rankIndex), n = k.stats.games || 1; return `<div class="${u.uid === TL.online.uid() ? 'me' : ''}"><span>${i + 1}</span><span><img src="${pic(u.tac)}" alt=""><b>${esc(u.name)}</b><small>#${u.tag}</small></span><span><img src="${rankPic(r.tier)}" alt="">${TL.views.ranked.rankLabel(k.rankIndex)}</span><span>${k.lp.toLocaleString()}</span><span>${k.stats.wins}</span><span>${Math.round(k.stats.top4 / n * 100)}%</span></div>`; }).join('') || '<p>아직 배치 게임을 마친 플레이어가 없어요.</p>'}</div>${o.on ? '' : TL.online.can ? brown('ldIn', '로그인') : ''}</div>`);
    $('#clBack', el).onclick = () => TL.go('home'); const b = $('#ldIn', el); if (b) b.onclick = account; if (o.on && !rows && !B.busy) { B.busy = true; TL.online.top().then(l => { B.list = l || []; B.busy = false; setTimeout(() => { B.list = null; }, 60000); if (TL.current === 'leaders') Y.render(); }); }
  };

  /* ---------- end of game, as in the recording (75:00) ---------- */
  let detail = null;
  const unit = u => { const c = TL.data.champ(u.champ); return `<span class="eu cost-${c?.cost || 1}" title="${esc(TL.data.name(c))}"><em>${'★'.repeat(u.star || 1)}</em><img src="${TL.img.champ(u.champ) || ''}" alt=""><u>${(u.items || []).slice(0, 3).map(x => `<img src="${TL.img.item(x) || ''}" alt="">`).join('')}</u></span>`; };
  function eog(s, rows, tactName) {
    const e = s.rankedSession?.result, rk = e ? TL.views.ranked.rankAt(e.afterIndex) : null, max = Math.max(1, ...Object.values(s.dmg || {}).map(d => d.d)), gain = s.tour;
    return `<div class="ig-end cl cl-eog"><div class="cl-s"><div class="lb-bg"></div><i class="eg-dim"></i><header class="eg-top">${back(s.rankedSession ? '랭크 게임' : '일반', 'egHome')}<b>${s.placement}위</b></header>
      <ol>${rows.map((r, i) => { const l = (r.board || []).slice().sort((a, b) => (b.star || 1) * 10 + (b.items?.length || 0) - (a.star || 1) * 10 - (a.items?.length || 0)); return `<li class="p${i + 1} ${r.me ? 'me' : ''}" style="--d:${i * .07}s"><i class="eg-pl"></i>${i < 4 ? `<img class="eg-n" src="${SH}textures/topranking/t_eog_placenumber${i + 1}.png" alt="${i + 1}">` : `<b class="eg-n">${i + 1}</b>`}<span class="eg-art"><img src="${art(TL.tactician.use(r.tac))}" alt=""></span><img class="eg-pic" src="${r.pic}" alt=""><span class="eg-nm"><b>${esc(r.name)}</b><small>${esc(tactName(r.tac))}</small></span><button type="button" class="eg-tr" data-eg="${i}" title="시너지와 증강 보기" aria-label="${esc(r.name)}의 시너지와 증강">${icon('t_icon_traits')}</button><span class="eg-us">${l.slice(0, 9).map(unit).join('')}</span>${l.length > 9 ? `<span class="eg-more">+${l.length - 9}</span>` : ''}</li>`; }).join('')}</ol>
      <aside>${e ? `<div class="eg-lp"><small>${e.provisional ? `배치 ${TL.views.ranked._api.profile().placementsPlayed}/5` : (e.lpDelta > 0 ? '+' : '') + e.lpDelta + ' LP'}</small><b>${e.provisional ? '배치 중' : e.afterLP.toLocaleString() + ' LP'}</b></div>${e.provisional ? '' : `<img class="eg-cr" src="${rankPic(rk.tier)}" alt=""><span class="eg-tier">${TL.views.ranked.rankLabel(e.afterIndex)}</span>`}` : ''}
        ${gain?.got.length ? `<button type="button" class="eg-tour" id="egTour">${icon('t_grouptask19_icon', 'pic', JOUR)}<span>TOUR COLLECTION<small>추억 +${gain.got.length}</small></span><b class="cl-pill">${gain.points}/360</b></button>` : ''}
        ${Object.keys(s.dmg || {}).length ? `<div class="eg-dm"><h4>내 유닛 피해량</h4>${Object.entries(s.dmg || {}).sort((a, b) => b[1].d - a[1].d).slice(0, 6).map(([id, d]) => `<p><img src="${TL.img.champ(id) || ''}" alt="" title="${esc(TL.data.name(TL.data.champ(id)))}"><i style="width:${d.d / max * 100}%"></i><b>${Math.round(d.d).toLocaleString()}</b></p>`).join('')}</div>` : ''}</aside>
      <div class="eg-foot">${brown('egCode', icon('t_icon_copy') + '팀 코드 복사')}${brown('sReview2', '복기 보기')}</div>${playBtn('sNew2', '다시 플레이하기', 'long')}</div></div>`;
  }
  function eogWire(root, s, rows) { // the window is drawn again with every change of the game page
    const end = $('.cl-eog', root); if (!end) return; shown = root; fit(); const c = (q, f) => { const b = $(q, end); if (b) b.onclick = f; };
    c('#egHome', () => TL.go('home')); c('#egTour', () => TL.go('tour')); c('#egCode', () => { const r = rows.find(x => x.me); TL.planner.copy(TL.planner.encode(r.board.map(u => u.champ)).code); });
    on(end, '[data-eg]', (b, ev) => { const r = rows[+b.dataset.eg], was = $('.eg-pop', end), same = was?.dataset.of === b.dataset.eg; was?.remove(); if (same) return; const tr = TL.engine.traits(r.board || [], { collab: s.collab || [] }).filter(t => t.active >= 0), pop = document.createElement('div'); pop.className = 'eg-pop'; pop.dataset.of = b.dataset.eg; pop.style.top = b.closest('li').offsetTop + b.closest('ol').offsetTop + 'px'; pop.innerHTML = `${tr.map(t => `<p><img src="${TL.img.trait?.(t.id) || TL.img.traitByName(t.name) || ''}" alt="">${esc(t.ko || TL.data.tn(t.name))} <b>${t.count}</b></p>`).join('') || '<p>활성화된 시너지 없음</p>'}${(r.augs || []).length ? `<div>${r.augs.map(a => `<span title="${esc(TL.data.name(TL.data.aug(a.id || a)) || '')}">${TL.ui.aug(a.id || a) || ''}</span>`).join('')}</div>` : ''}<button type="button" class="cl-btn">${icon('t_icon_copy')}팀 코드 복사</button>`; $('.cl-s', end).append(pop); $('button', pop).onclick = () => TL.planner.copy(TL.planner.encode((r.board || []).map(u => u.champ)).code); ev.stopPropagation(); });
  }

  const draw = () => { const v = TL.views[TL.current]; if (v?.client) v.render(); };
  let was = {}; TL.online.on(o => { // what happens online shows at once
    if (o.on !== was.on) B.list = null; if (o.party && !was.party && TL.current !== 'sim' && TL.current !== 'lobby' && !$('.sh-soc')) lobby(o.party.mode); was = { on: o.on, party: !!o.party };
    if (o.invites.length > (was.n || 0) && TL.current !== 'lobby') TL.toast(`${o.invites[0].name} 님이 파티에 초대했어요.`); was.n = o.invites.length; if (o.ticket || o.match) tickOn(); ready(); draw(); $('.cl-over')?._paint?.();
  });
  Object.assign(TL.views, { home: V, lobby: W, loadout: X, leaders: Y });
  // Every picture and font of these screens, for a game without internet (js/preload.js)
  const ART = Object.entries({'mode_frontend/content/queues/textures/cards':'t_modeselect_normal_banner t_modeselect_ranked_banner','mode_frontend/content/queues/textures/icons':'t_modeselect_normal_icon t_modeselect_ranked_icon','ui_19/content/journal/spine/textures':'set19_journal_plant set19_journal_radio','ui_19/content/journal/textures/proppieces':'ekkotimewinder_charm_back ekkotimewinder_charm_middle ekkotimewinder_charm_top set19_journal_areadlights-a','ui_19/content/journal/textures/stickers':'t_stickercolor t_tasksticker1_unfinished t_tasksticker2_unfinished t_tasksticker3_unfinished','ui_19/content/journal/textures':'t_backgroundledjournal19 t_encore19_icon t_grouptask19_icon t_journalgroup19_icon t_journalintromodalhub19 t_mainact19_icon t_milestonetrackpipclaimed t_milestonetrackpipunclaimed t_opener19_icon t_poldaroidjournal19 t_rewarditemframe t_set19_journal_bottom t_set19_journal_rightmemory t_set19_journal_tickets t_set19_journal_top t_tilebackgroundjournal19 t_traitframejournal19','ui_19/content/journal/textures/tabs':'t_tabaugments t_tabchamps t_tabclosebutton t_tabtraits','ui_19/content/journal/textures/tamagotchi/pixelartporo':'t_pixelartporo_flipbook','ui_19/content/journal/textures/tamagotchi':'t_tamagotchi_frame','ui_19/content/journal/textures/tapes':'t_tapecost1_catalogue t_tapecost2_catalogue t_tapecost3_catalogue t_tapecost4_catalogue t_tapecost5_catalogue t_tapecost6_catalogue','ui_19/content/set19playflow/textures':'t_keyart19_background','ui_19/content/store/textures/ionicspark/set19is_eventtab_cards/cards':'t_exaltedionicspark_gwen-art t_ionicspark_aurora-art t_ionicspark_briar-art','ui_home/content/textures/background':'t_musicbars_set19','ui_home/content/widgets/moments/s19_ionicspark_homehub/textures':'t_s19_is_hh_bg_nightcity_v02 t_s19_is_hh_bg_nightcity_vignette_v02 t_set19is_sticker_logo_light','ui_lobbies_shared/content/textures/pedestal_textures':'t_guest_platform','ui_lobbies_shared/content/textures':'t_afkcheck_modal_timer_flare t_readycheckbutton_disabled t_readycheckbutton_hover t_readycheckbutton_normal t_readycheckbutton_pressed','ui_menu/content/textures':'t_icon_missions t_icon_planner t_icon_profile t_icon_settings','ui_shared/content/fonts/beaufort/font_beaufort':'beaufortforlol-bold.otf','ui_shared/content/fonts/ko_kr':'rixsgo_pro_bold.otf rixsgo_pro_medium.otf','ui_shared/content/fonts/spiegel/font_spiegel':'spiegel_bold.otf spiegel_regular.otf','ui_shared/content/textures/icons':'t_arena_icon t_backpack_icon t_boom_icon t_crown_icon t_filter_icon t_icon_addfriend t_icon_augmentcard t_icon_champs t_icon_checkmark t_icon_chevrondown t_icon_copy t_icon_dots t_icon_eye t_icon_hyperlink t_icon_plus t_icon_swords t_icon_tactician t_icon_traits t_icon_unlocked t_icon_x t_menu_icon t_portal_icon t_search_icon t_simplearrow_right_icon t_trophy_icon','ui_shared/content/textures':'t_readycheck_ticks','ui_shared/content/widgets/buttons/button_play/textures':'t_tft_logo'}).flatMap(([dir, l]) => l.split(' ').map(f => G + dir + '/' + f + (f.endsWith('.otf') ? '' : '.png')));
  TL.client = { art, unit, rankNow, show: v => { shown = v; fit(); wireBar(v); }, ART, G, JOUR, SH, IC, icon, playBtn, back, brown, round, bar, screen, sheet, closeSheet, on, fit, modes, lobby, rankPic, eog, eogWire, account, state: L,
    enter(name, from) { document.body.classList.toggle('cl-on', !!TL.views[name]?.client); if (from !== name) { closeSheet(); TL.views[from]?.leave?.(); shown = null; } if (name === 'loadout' && from !== 'loadout') { C.from = from === 'lobby' ? 'lobby' : 'home'; C.pick = C.look = null; C.lv = 0; } if (name === 'history' && from !== 'history') TL.history.enter(from); badge(); } };
})(window.TL);
