/* Online play on Firebase, without a server of our own: accounts, rank, friends, parties and the queue live in Firestore; the game itself runs from browser to browser as before (js/mp.js).
   - A leader puts a ticket into queue/. The oldest ticket of those that fit together makes the match: at once when eight people are there, else after WAIT, and AI takes the empty seats. A ticket with `ai` wants no strangers: it is a match of its own at once.
   - Everybody accepts within ACCEPT seconds. The maker of the match is the host of the game: opens the room and writes its code into the match.
   - A finished ranked game is written once (users/<uid>/games/<match>) together with the new rank. Leaving a ranked game for good counts as 8th. */
'use strict';
(function (TL) {
  const ACCEPT = 10, BEAT = 20000, STALE = 50000, LIMIT = { ranked: 3, normal: 8 };
  let WAIT = 20; // seconds in the queue after which AI fills up
  const O = { on: false, busy: '', err: '', user: null, me: null, party: null, code: null, ticket: null, match: null, friends: [], asks: [], invites: [], found: null };
  let F = null, db = null, auth = null, offs = [], partyOff = null, queueOff = null, matchOff = null, skew = 0, tickets = [], making = false, entered = {}, ticker = 0;
  const ears = [], emit = () => ears.forEach(f => { try { f(O); } catch (e) { console.error(e); } });
  const now = () => Date.now() + skew, ms = t => t?.toMillis ? t.toMillis() : now();
  const D = (...p) => F.doc(db, ...p), C = (...p) => F.collection(db, ...p), uid = () => O.user?.uid;
  const fail = e => { console.warn('online', e); O.err = ({ 'permission-denied': '권한이 없어요. Firestore 규칙을 확인해 주세요.', unavailable: '서버에 연결하지 못했어요. 인터넷을 확인해 주세요.', 'resource-exhausted': '오늘 무료 사용량을 다 썼어요.', 'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '', 'auth/popup-blocked': '로그인 창이 막혔어요. 팝업을 허용해 주세요.', 'auth/unauthorized-domain': '이 주소는 Firebase에 등록되지 않았어요.', 'auth/operation-not-allowed': '이 로그인 방식이 Firebase에서 꺼져 있어요.' })[e?.code] ?? (e?.message || String(e)); emit(); };
  const act = f => async (...a) => { O.err = ''; try { return await f(...a); } catch (e) { fail(e); return null; } };

  /* ---------- account ---------- */
  const FRESH = () => ({ rankIndex: 2, lp: 0, placementsPlayed: 0, provisionalPoints: 0, provisionalScoreVersion: 3, mmr: 650, stats: { games: 0, top4: 0, wins: 0, placeSum: 0 } });
  const four = () => String(1000 + Math.floor(Math.random() * 9000)), clean = n => String(n || '').replace(/[\u0000-\u001f#<>]/g, '').trim().slice(0, 16);
  let opening = null;
  const open = () => opening ||= (async () => {
    const conf = TL.FIREBASE; if (!conf) throw new Error('온라인 서버가 아직 연결되지 않았어요.');
    if (!window.TL_FB) await new Promise((ok, no) => { const el = document.createElement('script'); el.src = 'js/vendor/firebase.min.js?v=' + TL.APP_VERSION; el.onload = ok; el.onerror = () => { el.remove(); no(new Error('인터넷에 연결되지 않았어요.')); }; document.head.append(el); });
    F = window.TL_FB; const app = F.initializeApp(conf); auth = F.getAuth(app); db = F.getFirestore(app);
    if (conf.emulator) { F.connectAuthEmulator(auth, conf.emulator.auth, { disableWarnings: true }); F.connectFirestoreEmulator(db, ...conf.emulator.store); }
    await new Promise(ok => F.onAuthStateChanged(auth, u => { came(u).catch(fail).then(ok); }));
  })().catch(e => { opening = null; throw e; });
  async function came(u) {
    offs.splice(0).forEach(f => f()); partyOff?.(); queueOff?.(); matchOff?.(); partyOff = queueOff = matchOff = null; clearInterval(ticker);
    Object.assign(O, { on: !!u, user: u, me: null, party: null, code: null, ticket: null, match: null, friends: [], asks: [], invites: [] }); set('online', !!u);
    if (!u) return emit();
    const ref = D('users', u.uid); let s = await F.getDoc(ref);
    if (!s.exists()) { const name = clean(TL.state.settings.mpName || TL.state.settings.playerName || u.displayName?.split(' ')[0]), n = name.length >= 2 ? name : '전략가' + four(), tag = four(); await F.setDoc(ref, { name: n, tag, key: n.toLowerCase() + '#' + tag, tac: String(TL.tactician.mine()), rank: FRESH(), sort: -1, open: null, seen: F.serverTimestamp() }); s = await F.getDoc(ref); }
    O.me = s.data(); O.history = []; owed = TL.state.owed || []; O.kept = ''; emit(); games(); keep();
    offs.push(F.onSnapshot(ref, x => { if (x.exists()) { O.me = x.data(); emit(); } }, fail),
      F.onSnapshot(F.query(C('friends'), F.where('uids', 'array-contains', u.uid)), l => people(l.docs.map(d => ({ id: d.id, ...d.data() }))).catch(fail), fail),
      F.onSnapshot(F.query(C('invites'), F.where('to', '==', u.uid)), l => { O.invites = l.docs.map(d => ({ id: d.id, ...d.data() })).filter(i => now() - ms(i.at) < 180000); emit(); }, fail),
      F.onSnapshot(F.query(C('matches'), F.where('wait', 'array-contains', u.uid)), l => l.docs.forEach(d => called(d.id, d.data()).catch(fail)), fail));
    F.deleteDoc(D('queue', u.uid)).catch(() => {}); // left over from a page that was closed
    let last = 0, look = 0; ticker = setInterval(() => { if (++look % 2 && (TL.current !== 'sim' || TL.state.sim?.phase === 'over') && !u.isAnonymous && TL.history.account.due()) keep(); if (document.hidden && !O.ticket || Date.now() - last < 120000) return; last = Date.now(); F.updateDoc(ref, { seen: F.serverTimestamp(), tac: String(TL.tactician.mine()) }).catch(() => {}); }, 5000);
  }
  const set = (k, v) => { if (TL.state.settings[k] !== v) { TL.state.settings[k] = v; TL.save(); } };
  const google = act(async () => { O.busy = 'login'; emit(); try { await open(); const p = new F.GoogleAuthProvider(); try { O.user?.isAnonymous ? await F.linkWithPopup(O.user, p) : await F.signInWithPopup(auth, p); } catch (e) { if (e.code !== 'auth/credential-already-in-use') throw e; await F.signInWithPopup(auth, p); } keep(); /* a linked guest stays the same user: nothing else tells */ } finally { O.busy = ''; emit(); } });
  const guest = act(async () => { O.busy = 'login'; emit(); try { await open(); if (!O.user) await F.signInAnonymously(auth); } finally { O.busy = ''; emit(); } });
  const out = act(async () => { await cancel(); await leave(); await F.signOut(auth); });
  const rename = act(async n => { n = clean(n); if (n.length < 2) throw new Error('이름은 2~16자로 지어 주세요.'); await F.updateDoc(D('users', uid()), { name: n, key: n.toLowerCase() + '#' + O.me.tag }); set('mpName', n); return true; });

  /* ---------- friends ---------- */
  async function people(list) {
    const other = f => f.uids.find(x => x !== uid()), who = await Promise.all(list.map(f => F.getDoc(D('users', other(f))).then(s => ({ id: f.id, uid: other(f), state: f.state, by: f.by, ...(s.data() || { name: '?' }) }))));
    O.friends = who.filter(f => f.state === 'yes').map(f => ({ ...f, here: now() - ms(f.seen) < 270000 })).sort((a, b) => b.here - a.here || a.name.localeCompare(b.name)); O.asks = who.filter(f => f.state === 'ask'); emit();
  }
  const refresh = act(async () => people((await F.getDocs(F.query(C('friends'), F.where('uids', 'array-contains', uid())))).docs.map(d => ({ id: d.id, ...d.data() }))));
  const pair = x => [uid(), x].sort();
  const befriend = act(async text => {
    const m = /^(.{2,16}?)\s*#\s*(\d{4})$/.exec(String(text).trim()); if (!m) throw new Error('이름#0000 형식으로 적어 주세요.');
    const l = await F.getDocs(F.query(C('users'), F.where('key', '==', m[1].toLowerCase() + '#' + m[2]), F.limit(1))); if (l.empty) throw new Error('그런 플레이어가 없어요.'); const x = l.docs[0].id; if (x === uid()) throw new Error('나에게는 친구 신청을 보낼 수 없어요.');
    const p = pair(x), ref = D('friends', p.join('_')), was = await F.getDoc(ref); if (was.exists()) { if (was.data().state === 'ask' && was.data().by !== uid()) await F.updateDoc(ref, { state: 'yes' }); return true; }
    await F.setDoc(ref, { uids: p, by: uid(), state: 'ask', at: F.serverTimestamp() }); return true;
  });
  const agree = act(id => F.updateDoc(D('friends', id), { state: 'yes' })), drop = act(id => F.deleteDoc(D('friends', id)));

  /* ---------- party ---------- */
  // The match history of a Google account: keep/games holds the finished games, keep/main the rest. Only its owner may read it.
  let keeping = false;
  async function keep() {
    if (keeping || !O.me || O.user.isAnonymous || O.kept === 'no') return; keeping = true; const u = uid();
    try { TL.history.account.owner(u);
      const refs = ['main', 'games'].map(k => D('users', u, 'keep', k)); let then;
      await F.runTransaction(db, async t => {
        const [main, games] = (await Promise.all(refs.map(r => t.get(r)))).map(s => s.exists() ? JSON.parse(s.data().json) : null), [x, after] = TL.history.account.plan(u, { ...(main || {}), ...(games ? { m: games } : {}) }); then = after;
        const { m, ...rest } = x; t.set(refs[0], { json: JSON.stringify(rest), at: F.serverTimestamp() }); t.set(refs[1], { json: JSON.stringify(m), at: F.serverTimestamp() });
      });
      if (uid() !== u) return; then(); O.kept = 'ok';
    } catch (e) { console.warn('match history', e.code || e); O.kept = e.code === 'permission-denied' ? 'no' : 'wait'; } finally { keeping = false; emit(); }
  }
  // Another tactician was chosen: the party and the friends see it, too
  const wear = act(async () => { if (!O.me) return; const tac = String(TL.tactician.mine()); if (O.party?.people[uid()]) O.party.people[uid()].tac = tac; await Promise.all([F.updateDoc(D('users', uid()), { tac }), O.code && F.updateDoc(D('parties', O.code), { [`people.${uid()}.tac`]: tac })]); });
  const card = () => ({ name: O.me.name, tac: String(TL.tactician.mine()), sort: O.me.sort, ver: TL.APP_VERSION });
  function follow(code) {
    partyOff?.(); O.code = code; partyOff = F.onSnapshot(D('parties', code), s => {
      const p = s.data(); if (!p || !p.uids.includes(uid())) { partyOff?.(); partyOff = null; const had = O.party; O.party = O.code = null; if (had && O.ticket) O.ticket = null; if (had && !leaving) O.err = p ? '파티에서 나왔어요.' : '파티가 해산됐어요.'; return emit(); }
      O.party = p; if (p.leader !== uid()) O.ticket = p.ticket ? { mode: p.mode, at: ms(p.ticket), member: true } : null; emit();
    }, fail);
  }
  let leaving = false;
  const create = act(async (mode = 'normal') => { if (O.party) return O.code; const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', code = Array.from({ length: 6 }, () => A[Math.floor(Math.random() * A.length)]).join(''); await F.setDoc(D('parties', code), { leader: uid(), mode, uids: [uid()], people: { [uid()]: card() }, chat: [], ticket: null, at: F.serverTimestamp() }); follow(code); return code; });
  const join = act(async code => {
    code = String(code || '').trim().toUpperCase(); if (!/^[A-Z2-9]{6}$/.test(code)) throw new Error('파티 코드는 6자리예요.'); if (O.code === code) return true; await cancel(); await leave();
    await F.runTransaction(db, async t => { const ref = D('parties', code), s = await t.get(ref), p = s.data(); if (!p) throw new Error('그 파티는 없어요.'); if (p.ticket) throw new Error('그 파티는 게임을 찾는 중이에요.'); if (p.uids.length >= 8) throw new Error('파티가 가득 찼어요.'); if (!p.uids.includes(uid())) t.update(ref, { uids: [...p.uids, uid()], people: { ...p.people, [uid()]: card() } }); });
    follow(code); return true;
  });
  const leave = act(async () => {
    const code = O.code; if (!code) return; leaving = true; try { await cancel(); await F.runTransaction(db, async t => {
      const ref = D('parties', code), p = (await t.get(ref)).data(); if (!p || !p.uids.includes(uid())) return; const uids = p.uids.filter(x => x !== uid()), people = { ...p.people }; delete people[uid()];
      if (!uids.length) t.delete(ref); else t.update(ref, { uids, people, ...(p.leader === uid() ? { leader: uids[0] } : {}) });
    }); partyOff?.(); partyOff = null; O.party = O.code = null; } finally { leaving = false; emit(); }
  });
  const boss = () => !O.party || O.party.leader === uid();
  const kick = act(x => { const people = { ...O.party.people }; delete people[x]; return F.updateDoc(D('parties', O.code), { uids: O.party.uids.filter(y => y !== x), people }); });
  const promote = act(x => F.updateDoc(D('parties', O.code), { leader: x }));
  const mode = act(m => O.party && boss() && F.updateDoc(D('parties', O.code), { mode: m }));
  const say = act(async text => { text = String(text).trim().slice(0, 120); if (!text || !O.code) return; await F.runTransaction(db, async t => { const ref = D('parties', O.code), p = (await t.get(ref)).data(); if (p) t.update(ref, { chat: [...p.chat, { u: uid(), n: O.me.name, t: text }].slice(-20) }); }); });
  const invite = act(async x => { const code = O.code || await create(O.mode); if (code) await F.setDoc(D('invites', x + '_' + uid()), { to: x, from: uid(), name: O.me.name, pair: pair(x).join('_'), code, at: F.serverTimestamp() }); return true; });
  const answer = act(async (i, yes) => { await F.deleteDoc(D('invites', i.id)); if (yes) await join(i.code); });

  /* ---------- queue ---------- */
  const local = () => { const s = TL.state.sim; return s?.online && s.phase !== 'over' ? s : null; }; // an online game this browser is still in
  const queue = act(async (m, ai = false) => {
    if (!boss()) throw new Error('파티장만 게임을 찾을 수 있어요.'); if (O.ticket) return; const uids = O.party ? O.party.uids : [uid()]; if (uids.length > LIMIT[m]) throw new Error(`이 모드는 ${LIMIT[m]}명까지 함께할 수 있어요.`);
    if (O.me.open) { if (local()?.online.match === O.me.open.match) throw new Error('진행 중인 게임이 있어요.'); await gone(); }
    const known = Object.values(O.party?.people || {}).map(p => p.sort).filter(x => x >= 0), sort = known.length ? Math.max(...known) : Math.max(0, O.me.sort) || 2000;
    O.ticket = { mode: m, at: now(), ai }; emit();
    try {
      const ref = D('queue', uid()); await F.setDoc(ref, { mode: m, uids, people: O.party ? O.party.people : { [uid()]: card() }, party: O.code, level: Math.floor(sort / 1000), state: 'wait', ai, match: null, at: F.serverTimestamp(), seen: F.serverTimestamp() });
      const s = await F.getDoc(ref); skew = ms(s.data().at) - Date.now(); if (!O.ticket) return F.deleteDoc(ref); if (O.code) await F.updateDoc(D('parties', O.code), { ticket: s.data().at, mode: m }); O.ticket.at = ms(s.data().at); watch(m); emit();
    } catch (e) { O.ticket = null; throw e; }
  });
  let beat = 0, pulse = 0;
  function watch(m) {
    queueOff?.(); clearInterval(pulse); beat = Date.now();
    const stop = F.onSnapshot(F.query(C('queue'), F.where('mode', '==', m), F.where('state', '==', 'wait'), F.limit(24)), l => { tickets = l.docs.map(d => ({ id: d.id, ...d.data() })); form(); }, fail);
    pulse = setInterval(() => { if (Date.now() - beat > BEAT) { beat = Date.now(); F.updateDoc(D('queue', uid()), { seen: F.serverTimestamp() }).catch(() => {}); } form(); }, 2000);
    queueOff = () => { stop(); clearInterval(pulse); tickets = []; queueOff = null; };
  }
  // Everybody works out the same groups from the same list; only the head of a group makes its match
  const verOf = x => [...new Set(Object.values(x.people || {}).map(p => p.ver))].join(); // only people with the same version of the app come together
  function groups(list, t = now()) {
    const rest = list.filter(x => t - ms(x.seen) < STALE).sort((a, b) => ms(a.at) - ms(b.at) || (a.id < b.id ? -1 : 1)), out = [];
    while (rest.length) { const h = rest.shift(), g = [h]; if (h.ai) { out.push({ g, n: h.uids.length, ready: true }); continue; } const wait = (t - ms(h.at)) / 1000, reach = h.mode === 'ranked' ? 4 + wait / 5 : 99; let n = h.uids.length; for (let i = 0; i < rest.length;) { const x = rest[i]; if (!x.ai && verOf(x) === verOf(h) && n + x.uids.length <= 8 && Math.abs(x.level - h.level) <= reach && !x.uids.some(u => g.some(y => y.uids.includes(u)))) { g.push(x); n += x.uids.length; rest.splice(i, 1); } else i++; } out.push({ g, n, ready: n === 8 || wait >= WAIT }); }
    return out;
  }
  async function form() {
    if (making || !O.ticket || O.match) return; const mine = groups(tickets).find(x => x.g[0].id === uid()); if (!mine?.ready) return; making = true;
    try {
      const id = TL.uid('m').replace(/[^\w]/g, '') + uid().slice(0, 6), refs = mine.g.map(x => D('queue', x.id));
      await F.runTransaction(db, async t => {
        const now = (await Promise.all(refs.map(r => t.get(r)))).map(s => s.data()), l = now.filter(x => x?.state === 'wait'); if (now[0]?.state !== 'wait') return; if (l.length < now.length && now.length > 1 && l.reduce((n, x) => n + x.uids.length, 0) < 8 && mine.n === 8) return; // somebody went: look again
        const uids = l.flatMap(x => x.uids); t.set(D('matches', id), { mode: O.ticket.mode, host: uid(), uids, wait: uids, ok: [], no: [], people: Object.assign({}, ...l.map(x => x.people)), level: Math.round(l.reduce((n, x) => n + x.level * x.uids.length, 0) / uids.length), state: 'accept', room: null, at: F.serverTimestamp() });
        now.forEach((x, i) => { if (x?.state === 'wait') t.update(refs[i], { state: 'taken', match: id }); });
      });
    } catch (e) { if (!/aborted|failed-precondition|not-found/.test(e.code)) fail(e); } finally { making = false; }
  }
  const cancel = act(async () => { if (O.ticket?.member || O.match) return; const had = O.ticket; O.ticket = null; queueOff?.(); if (had) { emit(); await Promise.all([F.deleteDoc(D('queue', uid())), O.code && O.party?.leader === uid() ? F.updateDoc(D('parties', O.code), { ticket: null }) : null]); } });

  /* ---------- a match was found ---------- */
  async function called(id, m) {
    if (entered[id]) return; const ref = D('matches', id), mine = x => F.updateDoc(ref, x);
    if (!O.match) {
      const old = () => { entered[id] = true; return void mine({ wait: F.arrayRemove(uid()) }).catch(() => {}); };
      if (m.state !== 'accept' || now() - ms(m.at) > 30000) return old(); // from another time
      const q = (await F.getDoc(D('queue', O.party ? O.party.leader : uid()))).data(); if (O.match || entered[id]) return;
      if (q?.match !== id) return O.ticket ? undefined : old(); // only the match one's own ticket is in
      O.ticket ||= { mode: m.mode, at: ms(q.at), member: !boss() }; // found at once: the match can be here before the leader's word that the party is looking
      O.match = { id, ...m, end: Date.now() + ACCEPT * 1000 }; matchOff = F.onSnapshot(ref, s => s.exists() && called(id, s.data()).catch(fail), fail);
      O.match.timer = setTimeout(() => { if (O.match?.id !== id) return; if (m.host === uid()) mine({ state: 'cancel' }).catch(fail); else O.match.timer = setTimeout(() => over(id, true), 5000); }, ACCEPT * 1000 + 1500);
      return emit();
    }
    if (O.match.id !== id) return; Object.assign(O.match, m); emit();
    if (m.host === uid() && m.state === 'accept') { if (m.no.length) return mine({ state: 'cancel' }); if (m.ok.length === m.uids.length && !O.match.go) { O.match.go = true; await host(id, m); } return; }
    if (m.state === 'cancel') return over(id); if (m.state === 'go' && m.host !== uid() && !O.match.go) { O.match.go = true; guestIn(id, m); }
  }
  const accept = act(() => F.updateDoc(D('matches', O.match.id), { ok: F.arrayUnion(uid()) })), decline = act(() => F.updateDoc(D('matches', O.match.id), { no: F.arrayUnion(uid()) }));
  async function over(id, lost) { // not everybody accepted: those who did go on waiting at their old place
    if (entered[id]) return; entered[id] = true; const m = O.match; clearTimeout(m.timer); matchOff?.(); matchOff = null; O.match = null; F.updateDoc(D('matches', id), { wait: F.arrayRemove(uid()) }).catch(() => {});
    const us = O.party ? O.party.uids : [uid()], good = us.every(x => m.ok.includes(x)) && !lost || lost && m.ok.includes(uid());
    if (boss()) { if (good) { await F.updateDoc(D('queue', uid()), { state: 'wait', match: null, seen: F.serverTimestamp() }).catch(fail); } else await cancel(); }
    O.err = good ? '수락하지 않은 플레이어가 있어 다시 찾는 중이에요.' : '게임을 수락하지 않아 대기열에서 나왔어요.'; emit();
  }
  function enter(id) { // into the game: the queue is over
    entered[id] = true; clearTimeout(O.match?.timer); matchOff?.(); matchOff = null; queueOff?.(); O.ticket = null; F.updateDoc(D('matches', id), { wait: F.arrayRemove(uid()) }).catch(() => {});
    if (boss()) { F.deleteDoc(D('queue', uid())).catch(() => {}); if (O.code) F.updateDoc(D('parties', O.code), { ticket: null }).catch(() => {}); }
  }
  const until = (f, ms) => new Promise(ok => { const t0 = Date.now(), t = setInterval(() => { if (f() || Date.now() - t0 > ms) { clearInterval(t); ok(!!f()); } }, 150); });
  async function host(id, m) {
    clearTimeout(O.match.timer);
    if (m.uids.length === 1) { await F.updateDoc(D('matches', id), { state: 'go' }); enter(id); return begin(id, m); } // nobody else was looking: seven AI
    TL.mp.disconnect(true); TL.mp.connect({ mode: 'p2p', create: true, room: TL.uid('r').replace(/[^a-z0-9]/gi, '').slice(-8).toUpperCase(), name: O.me.name });
    if (!await until(() => TL.mp.state.status === 'lobby', 12000)) { await F.updateDoc(D('matches', id), { state: 'cancel' }); throw new Error('방을 열지 못했어요: ' + (TL.mp.state.err || '연결 실패')); }
    await F.updateDoc(D('matches', id), { state: 'go', room: TL.mp.state.room }); await until(() => TL.mp.state.members.length >= m.uids.length, 20000); // whoever does not arrive is replaced by AI
    enter(id); pending = { id, m }; TL.views.sim._api.mpHostStart({ enc: 'random' });
  }
  async function guestIn(id, m) { clearTimeout(O.match.timer); enter(id); pending = { id, m }; TL.mp.disconnect(true); TL.mp.connect({ mode: 'p2p', create: false, room: m.room, name: O.me.name }); if (!await until(() => !pending, 45000)) { pending = null; O.match = null; TL.mp.disconnect(true); O.err = '게임에 들어가지 못했어요. 순위에는 반영되지 않아요.'; emit(); } }
  let pending = null; TL.mp.on((ev, d) => { if (ev === 'msg' && d.data?.k === 'start' && pending) { const { id, m } = pending; pending = null; setTimeout(() => begun(id, m), 0); } });
  function begin(id, m) { TL.views.sim._api.newGame({ combatMode: 'battle', encounter: 'random', ranked: m.mode === 'ranked', botDiff: 'normal', online: true }); TL.state.sim.timerOn = true; begun(id, m); TL.go('sim'); }
  function begun(id, m) {
    const s = TL.state.sim; s.online = { match: id, mode: m.mode, uid: uid() }; O.match = null;
    if (m.mode === 'ranked') { s.rankedSession = { ...(s.rankedSession || { startedAt: new Date().toISOString(), applied: false }), online: true, matchRankIndex: m.level }; if (s.mp?.host) s.bots.forEach(b => { if (!b.mirror) { b.skill = TL.views.ranked._api.skillForRank(m.level); b.rankIndex = m.level; } }); }
    TL.save(); F.updateDoc(D('users', uid()), { open: { match: id, mode: m.mode } }).catch(fail); emit();
  }

  /* ---------- results ---------- */
  const rankOf = r => ({ rankIndex: r.rankIndex, lp: r.lp, placementsPlayed: r.placementsPlayed, provisionalPoints: r.provisionalPoints, provisionalScoreVersion: 3, mmr: r.mmr, stats: { ...r.stats } });
  async function write(id, game, r) { // the game and the rank it leads to, both or neither
    const b = F.writeBatch(db); b.set(D('users', uid(), 'games', id), { ...game, at: F.serverTimestamp() }); b.update(D('users', uid()), { open: null, ...(r ? { rank: rankOf(r), sort: r.placementsPlayed < 5 ? -1 : r.rankIndex * 1000 + r.lp } : {}) }); await b.commit();
  }
  const rank = () => { const last = owed.filter(x => x.rank && x.uid === uid()).pop(); return O.me ? { ...rankOf(last ? last.rank : O.me.rank), history: O.history || [] } : null; };
  let owed = []; // results that could not be sent yet
  async function pay() { while (owed.length && O.me) { const x = owed[0]; if (x.uid !== uid()) return; if ((await F.getDoc(D('users', uid(), 'games', x.id))).exists()) { owed.shift(); continue; } await write(x.id, x.game, x.rank); owed.shift(); } TL.state.owed = owed; TL.save(); }
  function done(s, entry, rank) { // called at the end of every game (js/sim.js, js/ranked.js)
    const o = s.online; if (!o || o.sent) return; o.sent = true; owed = [...(TL.state.owed || []), { uid: o.uid, id: o.match, game: { mode: o.mode, place: s.placement, ...(entry ? { lp: entry.lpDelta, before: entry.beforeIndex, after: entry.afterIndex, provisional: entry.provisional } : {}) }, rank: rank ? rankOf(rank) : null }]; TL.state.owed = owed; TL.save(); if (O.me) pay().catch(fail);
  }
  async function gone() { const o = O.me.open, s = { placement: 8, online: { match: o.match, mode: o.mode, uid: uid() }, rankedSession: { applied: false, online: true } }; if (o.mode === 'ranked') TL.views.ranked.recordResult(s); else done(s); await until(() => !O.me.open, 5000); }
  const top = act(async () => (await F.getDocs(F.query(C('users'), F.where('sort', '>=', 0), F.orderBy('sort', 'desc'), F.limit(50)))).docs.map(d => ({ uid: d.id, ...d.data() })));
  const games = act(async () => { const l = (await F.getDocs(F.query(C('users', uid(), 'games'), F.orderBy('at', 'desc'), F.limit(20)))).docs.map(d => ({ id: d.id, ...d.data() })); O.history = l.filter(g => g.mode === 'ranked').map(g => ({ id: g.id, date: new Date(ms(g.at)).toISOString(), place: g.place, provisional: g.provisional, lpDelta: g.lp, beforeIndex: g.before, afterIndex: g.after })); emit(); return l; });

  TL.online = { state: O, get WAIT() { return WAIT; }, _wait: n => { WAIT = n; }, ACCEPT, LIMIT, rank, get can() { return !!TL.FIREBASE; }, uid, boss, now, wake: act(async () => { if (TL.FIREBASE && TL.state.settings.online) { await open(); owed = TL.state.owed || []; if (O.me) await pay(); } }), google, guest, out, rename, refresh, befriend, wear, keep, agree, drop, create, join, leave, kick, promote, mode, say, invite, answer, queue, cancel, accept, decline, done, top, games, on: f => ears.push(f), _groups: groups };
})(window.TL);
