/* Match history: every finished game is kept with the boards of all eight, shown as a list, and carried over to the Google account.
   The Season 19 client has no history page of its own in any recording or text we found; the rows follow the picture of a match list the user gave (docs/CLIENT.md). */
'use strict';
(function (TL) {
  const { icon, back, bar, brown, on, rankPic } = TL.client, esc = TL.esc, $ = (q, r = document) => r.querySelector(q);
  const KEY = 'tftLab19.matches', KEPT = 'tftLab19.kept', MAX = 40;
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  let list = null; const matches = () => list ||= load(KEY, []);
  function write(l) { list = l.slice(0, MAX); while (!store(KEY, list) && list.length > 1) list.pop(); }

  /* ---------- keeping a game ---------- */
  function note(s, rows) { // at the end of the game, and again when the others are through with it as well
    const e = s.rankedSession?.result, old = matches().find(m => m.id === s.id), m = {
      id: s.id, at: old?.at || Date.now(), mode: s.rankedSession ? 'ranked' : 'normal', place: s.placement, end: `${s.stage}-${s.round}`,
      ...(e ? { e: { lpDelta: e.lpDelta, provisional: e.provisional, afterIndex: e.afterIndex, afterLP: e.afterLP, nth: old?.e?.nth || TL.views.ranked._api.profile().placementsPlayed } } : {}),
      sec: old?.sec ?? Math.round((Date.now() - Date.parse(s.startedAt || 0)) / 1000), collab: s.collab || [],
      rows: rows.map(r => ({ n: r.name, l: r.level, h: r.hit ?? null, t: String(TL.tactician.use(r.tac)), ...(r.me ? { me: 1 } : {}), a: (r.augs || []).map(a => a.id || a), b: (r.board || []).map(u => [u.champ, u.star || 1, u.items || []]) })),
    };
    if (old && JSON.stringify(old) === JSON.stringify(m)) return; write([m, ...matches().filter(x => x.id !== m.id)].sort((a, b) => b.at - a.at));
  }
  const rowsOf = m => m.rows.map(r => ({ me: !!r.me, name: r.n, level: r.l, hit: r.h, tac: r.t, pic: TL.tactician.face(TL.tactician.use(r.t)), augs: r.a, board: r.b.filter(u => TL.data.champ(u[0])).map(([champ, star, items], i) => ({ id: 'h' + i, champ, star, items, pos: i })) }));

  /* ---------- everything there is ---------- */
  // Games from before this page have no boards; those typed in by hand come from the old records page
  function all() {
    const full = matches(), ids = new Set(full.map(m => m.id)), rk = new Map([...(TL.state.ranked?.history || []), ...(TL.online.state.history || [])].map(h => [h.id, h])), seen = new Set(), out = full.map(m => ({ id: m.id, at: m.at, place: m.place, mode: m.mode, e: m.e, m }));
    (TL.state.simHistory || []).forEach(h => { if (!(h.placement >= 1) || ids.has(h.id)) return; seen.add(h.id); const e = rk.get(h.id); out.push({ id: h.id, at: Date.parse(h.date), place: h.placement, mode: e ? 'ranked' : 'normal', e, text: (h.traits || []).join(' · ') }); });
    rk.forEach(h => { if (!ids.has(h.id) && !seen.has(h.id) && h.place) out.push({ id: h.id, at: Date.parse(h.date), place: h.place, mode: 'ranked', e: h }); });
    (TL.state.records?.games || []).forEach(g => { if (+g.myPlace >= 1) out.push({ id: g.id, at: Date.parse(g.created || g.date) || 0, place: +g.myPlace, mode: 'hand', text: g.comp || '' }); });
    return out.sort((a, b) => b.at - a.at);
  }
  const two = n => String(n).padStart(2, '0'), day = t => { const d = new Date(t); return t ? `${d.getFullYear()}.${two(d.getMonth() + 1)}.${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}` : ''; };
  const ago = t => { const m = Math.max(0, Math.floor((Date.now() - t) / 60000)); return !t ? '' : m < 1 ? '방금 전' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.floor(m / 60)}시간 전` : m < 43200 ? `${Math.floor(m / 1440)}일 전` : day(t).slice(0, 10); };
  const long = s => s > 0 && s < 10800 ? `${two(Math.floor(s / 60))}:${two(s % 60)}` : ''; // a game put aside for hours has no length worth telling
  const NAME = { ranked: '랭크', normal: '일반', hand: '직접 기록' }, SWORDS = 'https://raw.communitydragon.org/16.24/game/assets/ux/tft/stageicons/swordsupcoming.png';
  const worth = b => b.reduce((a, u) => a + (TL.data.champ(u.champ)?.cost || 0) * 3 ** (u.star - 1), 0); // gold in the units on the board

  /* ---------- the page ---------- */
  const V = { client: true, leave() { open = null; } }; let open = null, from = 'home', asked = 0;
  V.render = () => {
    if (TL.online.state.on && Date.now() - asked > 60000) { asked = Date.now(); TL.online.games(); }
    const v = $('#view-history'), l = all(), r = TL.client.rankNow(), n = l.length, sum = f => l.reduce((a, g) => a + f(g), 0), top = $('.hs-l', v)?.scrollTop || 0, o = TL.online.state;
    v.innerHTML = `<div class="cl hs"><div class="cl-s"><div class="lo-bg"></div>${back('전적', 'hsBack')}${bar()}<ol class="hs-l">${l.slice(0, 100).map(row).join('') || '<p>아직 끝낸 게임이 없어요.</p>'}</ol>
      <aside>${r.r ? `<img src="${rankPic(r.r.tier)}" alt="">` : ''}<b>${r.v ? '배치 중' : r.name}</b><strong>${r.v ? `${r.p.placementsPlayed}/5` : r.p.lp.toLocaleString() + ' LP'}</strong>${n ? `<dl><div><dt>게임</dt><dd>${n}</dd></div><div><dt>승리</dt><dd>${sum(g => g.place === 1)}</dd></div><div><dt>순방 확률</dt><dd>${Math.round(sum(g => g.place <= 4) / n * 100)}%</dd></div><div><dt>평균 순위</dt><dd>${(sum(g => g.place) / n).toFixed(1)}</dd></div></dl>` : ''}
        <p>${o.on && !o.user?.isAnonymous ? o.kept === 'ok' ? 'Google 계정에 저장됐어요.' : o.kept ? '계정에 저장하지 못했어요. 이 기기에는 남아 있어요.' : '계정에 저장하는 중…' : '이 기기에 저장돼 있어요. Google로 로그인하면 계정으로 옮겨져요.'}</p></aside></div></div>`;
    TL.client.show(v); $('.hs-l', v).scrollTop = top; $('#hsBack', v).onclick = () => TL.go(from); on(v, '[data-hs]', b => { open = open === b.dataset.hs ? null : b.dataset.hs; V.render(); $(`[data-hs="${CSS.escape(b.dataset.hs)}"]`, v)?.focus({ preventScroll: true }); });
  };
  const gauge = (pic, n, max, say) => n == null ? '' : `<span title="${say}">${pic}${n}<i class="${n / max > .75 ? 'hi' : n / max > .6 ? 'mid' : ''}" style="--w:${Math.min(100, Math.round(n / max * 100))}%"></i></span>`;
  // One player's game: portrait and level, damage to players and worth of the board, traits over the units
  function board(r, collab, under = '') {
    const tr = TL.engine.traits(r.board, { collab }).filter(t => t.active >= 0), units = r.board.slice().sort((a, b) => (TL.data.champ(a.champ).cost - TL.data.champ(b.champ).cost) || b.star - a.star);
    return `<span class="hs-p"><img loading="lazy" src="${r.pic}" alt=""><em>${r.level || ''}</em>${under}</span><span class="hs-g">${gauge(`<img src="${SWORDS}" alt="">`, r.hit, 190, '플레이어에게 준 피해')}${gauge('<u class="hud-coin"></u>', worth(r.board), 105, '기물 가치')}</span>
      <span class="hs-b"><span class="hs-t">${tr.map(t => `<b class="t-${t.style}" title="${esc(t.ko || TL.data.tn(t.name))}"><img src="${TL.img.trait?.(t.id) || TL.img.traitByName(t.name) || ''}" alt="">${t.count}</b>`).join('')}</span><span class="hs-u">${units.map(TL.client.unit).join('')}</span></span>`;
  }
  function row(g) {
    const rows = g.m ? rowsOf(g.m) : [], me = rows.find(r => r.me), e = g.e, now = open === g.id && me, lp = e ? `<small>${e.afterIndex != null && !e.provisional ? `<img src="${rankPic(TL.views.ranked.rankAt(e.afterIndex).tier)}" alt="">` : ''}<span>${e.provisional ? '배치' : `${(e.afterLP ?? 0).toLocaleString()} LP<i class="${e.lpDelta < 0 ? 'no' : ''}">${e.lpDelta > 0 ? '+' : ''}${e.lpDelta ?? 0} LP</i>`}</span></small>` : '';
    return `<li class="p${g.place} ${now ? 'open' : ''}"><div class="hs-r"><span class="hs-n"><b>${g.place}</b><strong>${NAME[g.mode]}</strong><small title="${day(g.at)}">${ago(g.at)}</small><small>${g.m ? [long(g.m.sec), g.m.end].filter(Boolean).join(' · ') : ''}</small></span>${me ? board(me, g.m.collab, lp) : `<span class="hs-p">${lp}</span><span class="hs-x">${esc(g.text || '')}</span>`}
      ${me ? `<button type="button" class="hs-go" data-hs="${esc(g.id)}" aria-expanded="${!!now}" aria-label="${ago(g.at)} ${NAME[g.mode]} ${g.place}위, 모든 플레이어 보기"><svg viewBox="0 0 16 10" aria-hidden="true"><path d="M2 2l6 6 6-6" /></svg></button>` : ''}</div>${now ? `<div class="hs-all">${rows.map((r, i) => `<div class="hs-r ${r.me ? 'me' : ''} p${i + 1}"><span class="hs-n"><b>${i + 1}</b><strong>${esc(r.name)}</strong></span>${board(r, g.m.collab)}</div>`).join('')}</div>` : ''}</li>`;
  }

  /* ---------- the account ----------
     Three ways: what is here now, what the account holds, and what both agreed on the last time (`base`). So a game removed here stays removed, and progress made on two devices adds up without counting twice. */
  const SLIM = h => ({ id: h.id, date: h.date, placement: h.placement, end: h.end, level: h.level, traits: h.traits, augments: h.augments, mode: h.mode });
  const here = () => JSON.parse(JSON.stringify({ m: matches(), s: (TL.state.simHistory || []).map(SLIM), g: TL.state.records?.games || [], r: TL.state.ranked || {}, t: TL.state.tour || {} }));
  const none = () => ({ m: [], s: [], g: [], r: {}, t: {} });
  function union(a, b, base, when, max) { const A = new Set((a || []).map(x => x.id)), was = new Set((base || []).map(x => x.id)), B = new Set((b || []).map(x => x.id)); return [...(a || []).filter(x => B.has(x.id) || !was.has(x.id)), ...(b || []).filter(x => !A.has(x.id) && !was.has(x.id))].sort((x, y) => when(y) - when(x)).slice(0, max); }
  const add = (a, b, c) => Math.max(0, (a || 0) + (b || 0) - (c || 0));
  function tour(a = {}, b = {}, c = {}) {
    const box = (k, f) => { const o = {}; new Set([...Object.keys(a[k] || {}), ...Object.keys(b[k] || {})]).forEach(id => { o[id] = f(a[k]?.[id], b[k]?.[id], c[k]?.[id]); }); return o; };
    const mark = (x = {}, y = {}, z = {}) => { const n = add((x.e || 0) * 4 + (x.n || 0), (y.e || 0) * 4 + (y.n || 0), (z.e || 0) * 4 + (z.n || 0)), k = add(x.k, y.k, z.k); return { o: x.o || y.o ? 1 : 0, m: x.m || y.m ? 1 : 0, e: Math.floor(n / 4), n: n % 4, ...(k ? { k } : {}) }; };
    return { c: box('c', mark), t: box('t', mark), a: box('a', add), room: { ...(b.room || {}), ...(a.room || {}) }, seen: Math.max(a.seen ?? -1, b.seen ?? -1) };
  }
  function merge(a, b, c) {
    const games = x => x?.stats?.games || 0, r = games(b.r) > games(a.r) ? b.r : a.r;
    return { m: union(a.m, b.m, null, x => x.at, MAX), s: union(a.s, b.s, null, x => Date.parse(x.date), 100), g: union(a.g, b.g, c.g, x => Date.parse(x.created || x.date) || 0, 500), r: { ...r, history: union(a.r?.history, b.r?.history, null, x => Date.parse(x.date), 100) }, t: tour(a.t, b.t, c.t) };
  }
  function put(x) {
    write(x.m); const full = new Map((TL.state.simHistory || []).map(h => [h.id, h])); TL.state.simHistory = x.s.map(h => full.get(h.id) || { stats: {}, levelLog: [], decisions: [], ...h }); (TL.state.records ||= {}).games = x.g;
    TL.state.ranked = { ...TL.defaultState().ranked, ...x.r }; TL.state.tour = x.t; TL.save();
  }
  // Another account on this device: the records of the one before are laid aside, not mixed in
  function owner(uid) {
    const k = load(KEPT, null); if (!k || k.uid === uid) return; store(KEPT + '.' + k.uid, { x: here(), k }); const mine = load(KEPT + '.' + uid, null); put(mine ? mine.x : none()); store(KEPT, mine ? mine.k : { uid, base: none() }); sent = '';
  }
  let sent = ''; const sign = () => { const x = here(); return JSON.stringify([x.m.map(m => [m.id, m.rows.length, m.place]), x.s.length && x.s[0].id, x.g, x.r.stats, x.r.history?.length, x.t]); };
  const T = {
    owner, due: () => sign() !== sent,
    // → [what the account shall hold, what to do once it does]
    plan(uid, cloud) { const a = here(), base = load(KEPT, null)?.base || none(), x = merge(a, { ...none(), ...(cloud || {}) }, { ...none(), ...base }); return [x, () => { put(merge(here(), x, a)); store(KEPT, { uid, base: { ...none(), g: x.g.map(g => ({ id: g.id })), t: x.t } }); sent = sign(); }]; },
  };
  const forget = () => { try { localStorage.removeItem(KEY); localStorage.removeItem(KEPT); } catch (e) { /* storage blocked */ } list = null; sent = ''; };
  TL.views.history = V;
  TL.history = { note, all, forget, ART: [SWORDS], matches, account: T, enter: f => { from = f && f !== 'history' && TL.views[f]?.client ? f : 'home'; open = null; }, _merge: merge };
})(window.TL);
