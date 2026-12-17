/* Multiplayer transport + lobby (WebSocket relay: server/relay.mjs).
   - Connects to a relay room; the first member is host. Empty seats (up to 8) are filled by AI bots.
   - The host's browser is authoritative for PvP: everyone sends their board at fight time, the host pairs all 8 seats,
     runs every battle with a shared seed and broadcasts results; each client replays its own battle with the same seed.
   - PvE, carousel, augments, shop and encounter run locally per player (shared pool synced from everyone's holdings).
   Game logic lives in js/sim.js (V._api.mp*); this file only does transport and the pre-game lobby panel. */
(function (TL) {
  'use strict';
  const M = { ws: null, id: null, host: null, room: null, members: [], status: 'off', err: '', started: false, hostPid: null };
  const listeners = [];
  const set = () => TL.state.settings;
  function defaultUrl() {
    const saved = set().mpUrl; if (saved) return saved;
    if (/^https?:$/.test(location.protocol) && !/github\.io$/i.test(location.hostname)) return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
    return '';
  }
  function emit(ev, data) { listeners.forEach(f => { try { f(ev, data); } catch (e) { console.error(e); } }); }
  function connect(url, room, name) {
    disconnect(true);
    url = String(url || '').trim(); if (!/^wss?:\/\//i.test(url)) { M.err = '서버 주소는 ws:// 또는 wss:// 로 시작해야 해.'; return emit('status'); }
    if (location.protocol === 'https:' && /^ws:\/\//i.test(url)) { M.err = 'https 페이지(GitHub Pages)에서는 ws:// 에 연결할 수 없어(브라우저 혼합 콘텐츠 차단). 릴레이 PC의 http 주소로 앱을 열거나 wss:// 서버를 써.'; return emit('status'); }
    set().mpUrl = url; set().mpName = name; TL.save();
    M.status = 'connecting'; M.err = ''; M.room = room; M.started = false; emit('status');
    let ws; try { ws = new WebSocket(url); } catch (e) { M.status = 'off'; M.err = '연결 실패: ' + e.message; return emit('status'); }
    M.ws = ws;
    ws.onopen = () => ws.send(JSON.stringify({ t: 'join', room, name }));
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'welcome') { M.id = m.id; M.host = m.host; M.room = m.room; M.status = 'lobby'; emit('status'); }
      else if (m.t === 'roster') { const prevHost = M.host; M.members = m.members; M.host = m.host; emit('roster', { prevHost }); emit('status'); }
      else if (m.t === 'error') { M.err = m.msg; emit('status'); }
      else if (m.t === 'msg') emit('msg', { from: m.from, data: m.data });
    };
    ws.onclose = () => { if (M.ws !== ws) return; M.ws = null; const was = M.status; M.status = 'off'; if (was !== 'off') { M.err = M.err || '연결이 끊어졌어.'; emit('closed'); } emit('status'); };
    ws.onerror = () => { M.err = '서버에 연결할 수 없어 (' + url + ')'; };
  }
  function disconnect(silent) { const ws = M.ws; M.ws = null; M.status = 'off'; M.members = []; M.id = null; M.host = null; if (ws) try { ws.close(); } catch {} if (!silent) emit('status'); }
  function send(to, data) { if (M.ws && M.ws.readyState === 1) { M.ws.send(JSON.stringify({ t: 'send', to, data })); return true; } return false; }
  const isHost = () => !!M.id && M.id === M.host;
  const connected = () => !!M.ws && M.ws.readyState === 1 && !!M.id;
  function code() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; return Array.from({ length: 5 }, () => A[Math.floor(Math.random() * A.length)]).join(''); }

  /* ---------- pre-game lobby panel (sim start screen) ---------- */
  function panelHTML() {
    const on = M.status === 'lobby';
    const seats = on ? [...M.members.map(m => ({ name: m.name, human: true, me: m.id === M.id, host: m.id === M.host })), ...Array.from({ length: Math.max(0, 8 - M.members.length) }, (_, k) => ({ name: 'AI ' + (k + 1), human: false }))] : [];
    return `<div class="panel" id="mpPanel"><h3>멀티플레이 <span class="tiny">WebSocket · 빈 자리는 AI</span></h3>
      ${on ? `<div class="row between"><b>방 코드 <span class="gold-t" style="font-size:1.2em;letter-spacing:2px">${TL.esc(M.room)}</span></b><span class="pill">${M.members.length}명 접속 · ${isHost() ? '내가 호스트' : '호스트 대기'}</span></div>
        <div class="grid g2" style="margin-top:6px;gap:4px">${seats.map((x, i) => `<div class="lb-row ${x.me ? 'me' : ''}"><span class="cp cpf xs">${i + 1}</span><span class="lb-n">${TL.esc(x.name)}${x.host ? ' <span class="gold-t">호스트</span>' : ''}${x.human ? '' : ' <span class="tiny dim">(봇)</span>'}</span></div>`).join('')}</div>
        <div class="row" style="margin-top:8px">${isHost() ? `<select id="mpEnc"><option value="random">조우자: 무작위 (실제 확률)</option>${TL.data.encounters().map(e => `<option value="${e.id}">${TL.esc(TL.data.name(e))}</option>`).join('')}</select><button class="primary" id="mpStart">게임 시작 (${M.members.length}명 + AI ${8 - M.members.length})</button>` : '<span class="tiny">호스트가 시작하면 자동으로 게임이 열려.</span>'}<button class="sm ghost" id="mpLeave">나가기</button></div>`
      : `<div class="fgrid"><div class="field" style="grid-column:1/-1"><label>릴레이 서버 주소</label><input id="mpUrl" placeholder="ws://192.168.0.10:8787/ws 또는 wss://…/ws" value="${TL.esc(defaultUrl())}"/></div>
          <div class="field"><label>닉네임</label><input id="mpName" maxlength="16" value="${TL.esc(set().mpName || set().playerName || '')}" placeholder="이름"/></div>
          <div class="field"><label>방 코드</label><input id="mpRoom" maxlength="12" placeholder="참가할 코드" style="text-transform:uppercase"/></div></div>
        <div class="row" style="margin-top:6px"><button class="primary" id="mpCreate" ${M.status === 'connecting' ? 'disabled' : ''}>방 만들기</button><button id="mpJoin" ${M.status === 'connecting' ? 'disabled' : ''}>참가</button>${M.status === 'connecting' ? '<span class="tiny">연결 중…</span>' : ''}</div>`}
      ${M.err ? `<div class="notice tiny" style="margin-top:6px">${TL.esc(M.err)}</div>` : ''}
      <details style="margin-top:6px"><summary class="tiny">서버 여는 법</summary><div class="tiny">PC 한 대에서 <span class="kbd">node server/relay.mjs</span> 실행 → 같은 와이파이의 모두가 화면에 나온 <b>http://(PC IP):8787</b> 로 앱을 열면 서버 주소가 자동으로 채워져. GitHub Pages(https)에서는 wss:// 서버(TLS 호스팅)만 연결돼. 전투는 호스트 브라우저가 같은 시드로 계산하고, 회전초밥·PvE·증강·상점은 각자 화면에서 진행(풀은 모두의 보유 수로 동기화).</div></details></div>`;
  }
  function bindPanel(rerender) {
    const q = (s, f) => { const el = TL.$(s); if (el) el.onclick = f; };
    const go = room => { const name = (TL.$('#mpName')?.value || '').trim() || '플레이어'; connect(TL.$('#mpUrl')?.value, room, name); };
    q('#mpCreate', () => go(code()));
    q('#mpJoin', () => { const r = (TL.$('#mpRoom')?.value || '').trim().toUpperCase(); if (!r) return TL.toast('방 코드를 입력해.', 'err'); go(r); });
    q('#mpLeave', () => { M.err = ''; disconnect(); });
    q('#mpStart', () => { if (!isHost()) return; const enc = TL.$('#mpEnc')?.value || 'random'; TL.views.sim._api.mpHostStart({ enc }); });
  }
  TL.mp = { state: M, connect, disconnect, send, isHost, connected, on: f => listeners.push(f), panelHTML, bindPanel, defaultUrl,
    lock() { if (M.ws && M.ws.readyState === 1) M.ws.send(JSON.stringify({ t: 'lock' })); M.started = true; } };
})(window.TL);
