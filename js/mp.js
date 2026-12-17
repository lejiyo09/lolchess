/* Multiplayer transport + lobby. Default: WebRTC P2P (host's browser = room server, PeerJS public signaling — no server
   to run). Optional: own WebSocket relay (server/relay.mjs).
   - Connects to a relay room; the first member is host. Empty seats (up to 8) are filled by AI bots.
   - The host's browser is authoritative for PvP: everyone sends their board at fight time, the host pairs all 8 seats,
     runs every battle with a shared seed and broadcasts results; each client replays its own battle with the same seed.
   - PvE, carousel, augments, shop and encounter run locally per player (shared pool synced from everyone's holdings).
   Game logic lives in js/sim.js (V._api.mp*); this file only does transport and the pre-game lobby panel. */
(function (TL) {
  'use strict';
  const M = { ws: null, id: null, host: null, room: null, members: [], status: 'off', err: '', started: false, mode: 'p2p' };
  const listeners = [];
  const set = () => TL.state.settings;
  const PREFIX = 'tftlab19-';
  function defaultUrl() {
    const saved = set().mpUrl; if (saved) return saved;
    if (/^https?:$/.test(location.protocol) && !/github\.io$/i.test(location.hostname)) return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
    return '';
  }
  function emit(ev, data) { listeners.forEach(f => { try { f(ev, data); } catch (e) { console.error(e); } }); }
  /* messages from the "room server" (relay or the host's browser) — same protocol for both transports */
  function handle(m) {
    if (m.t === 'welcome') { M.id = m.id; M.host = m.host; M.room = m.room; M.status = 'lobby'; emit('status'); }
    else if (m.t === 'roster') { M.members = m.members; M.host = m.host; emit('roster'); emit('status'); }
    else if (m.t === 'error') { M.err = m.msg; emit('status'); }
    else if (m.t === 'msg') emit('msg', { from: m.from, data: m.data });
  }
  function lost(reason) { const was = M.status; M.status = 'off'; if (was !== 'off') { M.err = M.err || reason || '연결이 끊어졌어.'; emit('closed'); } emit('status'); }

  /* ---------- transport 1 (default): WebRTC P2P — the host's browser is the room server ----------
     Signaling only: PeerJS public broker (0.peerjs.com, free, no account / API key). Game data flows browser ↔ browser. */
  const P = { peer: null, conns: new Map(), conn: null, members: new Map(), seen: 0, hb: null };
  const HB = 3000, DEAD = 12000; // heartbeat: an abruptly closed tab does not always close the data channel
  const peerOpts = () => Object.assign({ debug: 0 }, set().mpPeer || {});
  function p2pHost(room, name) {
    if (!window.Peer) { M.err = 'P2P 라이브러리를 불러오지 못했어.'; return emit('status'); }
    const peer = new window.Peer(PREFIX + room, peerOpts()); P.peer = peer;
    peer.on('open', id => { const me = { id, name, send: handle, self: true }; P.members = new Map([[id, me]]); M.started = false; handle({ t: 'welcome', id, host: id, room }); hostRoster();
      clearInterval(P.hb); P.hb = setInterval(() => { const now = Date.now(); P.members.forEach(m => { if (m.self) return; if (now - m.seen > DEAD) { try { m.conn.close(); } catch {} return hostLeave(m.id); } m.send({ t: 'ping' }); }); }, HB); });
    peer.on('connection', conn => {
      conn.on('data', m => hostMsg(conn, m));
      conn.on('close', () => hostLeave(conn.peer)); conn.on('error', () => hostLeave(conn.peer));
    });
    peer.on('disconnected', () => { try { peer.reconnect(); } catch {} }); // broker link only; open data channels keep working
    peer.on('error', e => {
      if (e.type === 'unavailable-id') { peer.destroy(); P.peer = null; return p2pHost(code(), name); } // room code taken → new code
      if (e.type === 'peer-unavailable') return;
      if (M.status !== 'lobby') { M.err = '방을 만들 수 없어 (' + e.type + '). 인터넷 연결을 확인해.'; lost(); }
    });
  }
  function hostRoster() { const msg = { t: 'roster', room: M.room, host: M.id, members: [...P.members.values()].map(m => ({ id: m.id, name: m.name })) }; P.members.forEach(m => m.send(msg)); }
  function hostMsg(conn, m) {
    if (!m || typeof m !== 'object') return;
    const mem = P.members.get(conn.peer); if (mem) mem.seen = Date.now(); if (m.t === 'ping') return;
    if (m.t === 'join') {
      if (P.members.has(conn.peer)) return;
      if (M.started) { conn.send({ t: 'error', msg: '이미 시작한 게임이야.' }); return setTimeout(() => conn.close(), 300); }
      if (P.members.size >= 8) { conn.send({ t: 'error', msg: '방이 가득 찼어 (8명).' }); return setTimeout(() => conn.close(), 300); }
      P.members.set(conn.peer, { id: conn.peer, name: String(m.name || '').trim().slice(0, 16) || '플레이어', send: x => { try { conn.send(x); } catch {} }, conn, seen: Date.now() });
      conn.send({ t: 'welcome', id: conn.peer, host: M.id, room: M.room }); return hostRoster();
    }
    if (m.t === 'send' && P.members.has(conn.peer)) route(conn.peer, m.to, m.data);
  }
  function route(from, to, data) {
    const out = { t: 'msg', from, data }; const deliver = x => (x.self ? setTimeout(() => handle(out), 0) : x.send(out));
    if (to === 'all') P.members.forEach(deliver);
    else if (to === 'others') P.members.forEach(x => { if (x.id !== from) deliver(x); });
    else if (to === 'host') deliver(P.members.get(M.id));
    else { const x = P.members.get(to); if (x) deliver(x); }
  }
  function hostLeave(id) { if (!P.members.has(id) || id === M.id) return; P.members.delete(id); hostRoster(); }
  function p2pJoin(room, name) {
    if (!window.Peer) { M.err = 'P2P 라이브러리를 불러오지 못했어.'; return emit('status'); }
    const peer = new window.Peer(peerOpts()); P.peer = peer; let opened = false;
    const fail = setTimeout(() => { if (!opened) { M.err = `방 ${room}에 연결하지 못했어. 코드를 확인하거나, 호스트가 방을 열어 두었는지 확인해.`; disconnect(true); emit('status'); } }, 15000);
    peer.on('open', () => {
      const conn = peer.connect(PREFIX + room, { reliable: true, serialization: 'json' }); P.conn = conn;
      conn.on('open', () => { opened = true; clearTimeout(fail); conn.send({ t: 'join', room, name }); });
      conn.on('data', m => { P.seen = Date.now(); if (m && m.t !== 'ping') handle(m); });
      P.seen = Date.now(); clearInterval(P.hb); P.hb = setInterval(() => { if (P.conn !== conn) return clearInterval(P.hb); if (Date.now() - P.seen > DEAD) { P.conn = null; try { conn.close(); } catch {} clearInterval(P.hb); return lost('호스트 응답이 없어 연결이 끊어졌어.'); } try { conn.send({ t: 'ping' }); } catch {} }, HB);
      conn.on('close', () => { if (P.conn === conn) lost('호스트와 연결이 끊어졌어.'); });
      conn.on('error', () => { if (P.conn === conn) lost('호스트와 연결이 끊어졌어.'); });
    });
    peer.on('disconnected', () => { try { peer.reconnect(); } catch {} });
    peer.on('error', e => { if (e.type === 'peer-unavailable') { clearTimeout(fail); M.err = `방 ${room}을 찾을 수 없어. 코드를 확인해.`; disconnect(true); return emit('status'); } if (!opened) { clearTimeout(fail); M.err = '연결 실패 (' + e.type + '). 인터넷 연결을 확인해.'; disconnect(true); emit('status'); } });
  }

  /* ---------- transport 2 (optional): own relay server (node server/relay.mjs) over ws:// or wss:// ---------- */
  function wsConnect(url, room, name) {
    url = String(url || '').trim(); if (!/^wss?:\/\//i.test(url)) { M.err = '서버 주소는 ws:// 또는 wss:// 로 시작해야 해.'; return emit('status'); }
    if (location.protocol === 'https:' && /^ws:\/\//i.test(url)) { M.err = 'https 페이지에서는 ws:// 에 연결할 수 없어(브라우저 혼합 콘텐츠 차단). wss:// 서버를 쓰거나 서버 없이(P2P) 해.'; return emit('status'); }
    set().mpUrl = url; TL.save();
    let ws; try { ws = new WebSocket(url); } catch (e) { M.status = 'off'; M.err = '연결 실패: ' + e.message; return emit('status'); }
    M.ws = ws;
    ws.onopen = () => ws.send(JSON.stringify({ t: 'join', room, name }));
    ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch { return; } handle(m); };
    ws.onclose = () => { if (M.ws !== ws) return; M.ws = null; lost(); };
    ws.onerror = () => { M.err = '서버에 연결할 수 없어 (' + url + ')'; };
  }

  function connect(opt) { // opt: { mode: 'p2p'|'ws', create, room, name, url }
    disconnect(true);
    const name = String(opt.name || '').trim().slice(0, 16) || '플레이어'; set().mpName = name; TL.save();
    M.mode = opt.mode || 'p2p'; M.status = 'connecting'; M.err = ''; M.room = opt.room; M.started = false; emit('status');
    if (M.mode === 'ws') return wsConnect(opt.url, opt.room, name);
    return opt.create ? p2pHost(opt.room, name) : p2pJoin(opt.room, name);
  }
  function disconnect(silent) {
    const ws = M.ws; M.ws = null; if (ws) try { ws.close(); } catch {}
    clearInterval(P.hb); P.hb = null; const pc = P.conn; P.conn = null; if (pc) try { pc.close(); } catch {}
    const peer = P.peer; P.peer = null; P.members = new Map(); if (peer) try { peer.destroy(); } catch {}
    M.status = 'off'; M.members = []; M.id = null; M.host = null; if (!silent) emit('status');
  }
  function send(to, data) {
    if (M.mode === 'ws') { if (M.ws && M.ws.readyState === 1) { M.ws.send(JSON.stringify({ t: 'send', to, data })); return true; } return false; }
    if (!M.id) return false;
    if (M.id === M.host) { if (!P.peer) return false; route(M.id, to, data); return true; }
    if (P.conn && P.conn.open) { P.conn.send({ t: 'send', to, data }); return true; } return false;
  }
  const isHost = () => !!M.id && M.id === M.host;
  const connected = () => !!M.id && (M.mode === 'ws' ? !!M.ws && M.ws.readyState === 1 : M.id === M.host ? !!P.peer : !!(P.conn && P.conn.open));
  function code() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; return Array.from({ length: 5 }, () => A[Math.floor(Math.random() * A.length)]).join(''); }
  function lock() { M.started = true; if (M.mode === 'ws' && M.ws && M.ws.readyState === 1) M.ws.send(JSON.stringify({ t: 'lock' })); }
  window.addEventListener('beforeunload', () => { try { disconnect(true); } catch {} });

  /* ---------- pre-game lobby panel (sim start screen) ---------- */
  function panelHTML() {
    const on = M.status === 'lobby';
    const seats = on ? [...M.members.map(m => ({ name: m.name, human: true, me: m.id === M.id, host: m.id === M.host })), ...Array.from({ length: Math.max(0, 8 - M.members.length) }, (_, k) => ({ name: 'AI ' + (k + 1), human: false }))] : [];
    return `<div class="panel" id="mpPanel"><h3>멀티플레이 <span class="tiny">WebSocket · 빈 자리는 AI</span></h3>
      ${on ? `<div class="row between"><b>방 코드 <span class="gold-t" style="font-size:1.2em;letter-spacing:2px">${TL.esc(M.room)}</span></b><span class="pill">${M.members.length}명 접속 · ${isHost() ? '내가 호스트' : '호스트 대기'}</span></div>
        <div class="grid g2" style="margin-top:6px;gap:4px">${seats.map((x, i) => `<div class="lb-row ${x.me ? 'me' : ''}"><span class="cp cpf xs">${i + 1}</span><span class="lb-n">${TL.esc(x.name)}${x.host ? ' <span class="gold-t">호스트</span>' : ''}${x.human ? '' : ' <span class="tiny dim">(봇)</span>'}</span></div>`).join('')}</div>
        <div class="row" style="margin-top:8px">${isHost() ? `<select id="mpEnc"><option value="random">조우자: 무작위 (실제 확률)</option>${TL.data.encounters().map(e => `<option value="${e.id}">${TL.esc(TL.data.name(e))}</option>`).join('')}</select><button class="primary" id="mpStart">게임 시작 (${M.members.length}명 + AI ${8 - M.members.length})</button>` : '<span class="tiny">호스트가 시작하면 자동으로 게임이 열려.</span>'}<button class="sm ghost" id="mpLeave">나가기</button></div>`
      : `<div class="fgrid"><div class="field"><label>닉네임</label><input id="mpName" maxlength="16" value="${TL.esc(set().mpName || set().playerName || '')}" placeholder="이름"/></div>
          <div class="field"><label>방 코드 (참가할 때)</label><input id="mpRoom" maxlength="12" placeholder="예: K7QX2" style="text-transform:uppercase"/></div></div>
        <div class="row" style="margin-top:6px"><button class="primary" id="mpCreate" ${M.status === 'connecting' ? 'disabled' : ''}>방 만들기</button><button id="mpJoin" ${M.status === 'connecting' ? 'disabled' : ''}>참가</button>${M.status === 'connecting' ? '<span class="tiny">연결 중…</span>' : ''}</div>
        <details style="margin-top:6px" ${set().mpMode === 'ws' ? 'open' : ''}><summary class="tiny">고급: 직접 연 릴레이 서버 쓰기 (선택)</summary><label class="tiny row" style="gap:4px;margin-top:4px"><input type="checkbox" id="mpUseWs" ${set().mpMode === 'ws' ? 'checked' : ''}/> 서버 없이(P2P) 대신 릴레이 서버 사용</label><input id="mpUrl" style="margin-top:4px" placeholder="ws://192.168.0.10:8787/ws 또는 wss://…/ws" value="${TL.esc(defaultUrl())}"/><div class="tiny dim">인터넷이 없는 같은 와이파이에서만 하고 싶을 때: PC에서 node server/relay.mjs 실행 후 그 PC 주소(http://IP:8787)로 앱을 열기.</div></details>`}
      ${M.err ? `<div class="notice tiny" style="margin-top:6px">${TL.esc(M.err)}</div>` : ''}
      <div class="tiny dim" style="margin-top:6px">서버를 따로 열 필요 없어: 방을 만든 사람의 브라우저가 방 서버 역할을 해(WebRTC P2P, 접속 연결만 PeerJS 무료 공개 중계 사용 · 계정/키 없음 · 인터넷 필요). 호스트는 게임 끝까지 창을 열어 둬. 전투는 호스트가 같은 시드로 계산하고, 회전초밥·PvE·증강·상점은 각자 화면에서 진행(풀은 모두의 보유 수로 동기화).</div></div>`;
  }
  function bindPanel(rerender) {
    const q = (s, f) => { const el = TL.$(s); if (el) el.onclick = f; };
    const go = (room, create) => { const ws = !!TL.$('#mpUseWs')?.checked; set().mpMode = ws ? 'ws' : 'p2p'; connect({ mode: ws ? 'ws' : 'p2p', create, room, name: TL.$('#mpName')?.value, url: TL.$('#mpUrl')?.value }); };
    q('#mpCreate', () => go(code(), true));
    q('#mpJoin', () => { const r = (TL.$('#mpRoom')?.value || '').trim().toUpperCase(); if (!r) return TL.toast('방 코드를 입력해.', 'err'); go(r, false); });
    q('#mpLeave', () => { M.err = ''; disconnect(); });
    q('#mpStart', () => { if (!isHost()) return; const enc = TL.$('#mpEnc')?.value || 'random'; TL.views.sim._api.mpHostStart({ enc }); });
  }
  TL.mp = { state: M, connect, disconnect, send, isHost, connected, on: f => listeners.push(f), panelHTML, bindPanel, defaultUrl, lock };
})(window.TL);
