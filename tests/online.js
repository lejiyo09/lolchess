/* Online play against the Firebase emulators: accounts, party, friends, queue, accept, a game for two, ranked results, rules.
   npx firebase emulators:exec --project demo-tft "node tests/online.js" with server/firebase/firestore.rules (auth 9099, firestore 8085); PEER_BIN: the peerjs broker */
const { chromium } = require('playwright'), { spawn } = require('child_process'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 9700 + Math.floor(Math.random() * 100), w = ms => new Promise(r => setTimeout(r, ms));
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ ') + t); }, kids = []; process.on('exit', () => kids.forEach(k => k.kill()));
(async () => {
  kids.push(spawn('node', [path.join(ROOT, 'server/relay.mjs'), String(PORT)], { stdio: 'ignore' }), spawn(process.env.PEER_BIN || 'peerjs', ['--host', '127.0.0.1', '--port', String(PORT + 1), '--path', '/'], { stdio: 'ignore' })); await w(1200);
  const b = await chromium.launch(), errs = [];
  const open = async name => {
    const p = await (await b.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', e => errs.push(name + ': ' + e.message));
    await p.addInitScript(() => { if (window.TL) return; let fb; Object.defineProperty(window, '__fb', { get: () => ({ apiKey: 'demo', projectId: 'demo-tft', emulator: { auth: 'http://127.0.0.1:9099', store: ['127.0.0.1', 8085] } }) }); });
    // the leader's word to the party is slow, so that a match found at once reaches the member first
    if (name === '알파') await p.route('**/js/online.js*', async r => { const x = await r.fetch(), s = await x.text(), f = "if (O.code) await F.updateDoc(D('parties', O.code), { ticket: s.data().at"; if (!s.includes(f)) throw new Error('queue() changed'); await r.fulfill({ response: x, body: s.replace(f, 'if (O.code) await new Promise(k => setTimeout(k, 4000)); ' + f) }); });
    await p.goto(`http://localhost:${PORT}/`); await p.waitForFunction(() => window.TL?.state && TL.online);
    await p.evaluate(([port, name]) => { TL.FIREBASE = __fb; Object.assign(TL.state.settings, { battle3d: false, mpName: name, mpPeer: { host: '127.0.0.1', port, path: '/', secure: false, config: { iceServers: [] } } }); return TL.online.guest(); }, [PORT + 1, name]);
    await p.waitForFunction(() => TL.online.state.me, null, { timeout: 15000 }); return p;
  };
  const on = (p, f, a) => p.evaluate(f, a), wait = (p, f, t = 15000, a) => p.waitForFunction(f, a ?? null, { timeout: t }).then(() => true, () => false);
  const [A, B, X] = await Promise.all(['알파', '브라보', '찰리'].map(open));
  const id = await Promise.all([A, B, X].map(p => on(p, () => ({ uid: TL.online.uid(), key: TL.online.state.me.name + '#' + TL.online.state.me.tag }))));
  ok(id.every(i => i.uid) && id[0].key.startsWith('알파#'), 'three guests are signed in, each with a name and a number: ' + id.map(i => i.key).join(', '));
  ok(await on(A, () => TL.online.rank().rankIndex === 2 && TL.online.rank().placementsPlayed === 0), 'a new account starts its placement games at Iron II');
  // friends, invitation, party
  ok(await on(A, k => TL.online.befriend(k), id[1].key) && await wait(B, () => TL.online.state.asks.length === 1), 'a friend request arrives'); await on(B, () => TL.online.agree(TL.online.state.asks[0].id));
  ok(await wait(A, () => TL.online.state.friends[0]?.name === '브라보' && TL.online.state.friends[0].here), 'accepted: both are friends, and seen as online');
  await on(A, () => TL.online.create('normal')); await on(A, u => TL.online.invite(u), id[1].uid); ok(await wait(B, () => TL.online.state.invites.length === 1), 'an invitation into the party arrives');
  await on(B, () => TL.online.answer(TL.online.state.invites[0], true)); ok(await wait(A, () => TL.online.state.party?.uids.length === 2), 'and brings the friend into it');
  await on(B, () => TL.online.say('안녕')); ok(await wait(A, () => TL.online.state.party.chat[0]?.t === '안녕'), 'party chat');
  await on(B, () => { TL.state.settings.tactician = TL.tactician.list()[5]; return TL.online.wear(); }); ok(await wait(A, t => TL.online.state.party.people[t.uid].tac === t.tac, 15000, { uid: id[1].uid, tac: await on(B, () => TL.tactician.mine()) }) && await on(B, () => TL.tactician.mine() !== '1'), 'a member changes the tactician: the leader sees the new one');
  ok(await on(X, c => TL.online.join(c), await on(A, () => TL.online.state.code)) && await wait(A, () => TL.online.state.party.uids.length === 3), 'a third one comes in with the code'); await on(X, () => TL.online.leave()); ok(await wait(A, () => TL.online.state.party.uids.length === 2), 'and goes again');
  ok(await on(B, async () => { await TL.online.queue('normal'); return !TL.online.state.ticket && /파티장/.test(TL.online.state.err); }), 'only the leader may look for a game');
  // queue: a party of two and a single player; the minute is made short for the test
  for (const p of [A, B, X]) await on(p, () => { TL.online._wait(6); });
  await on(X, () => TL.online.queue('normal')); await w(300); await on(A, () => TL.online.queue('normal')); ok(await wait(B, () => TL.online.state.ticket?.member), 'the member of the party sees the queue, too');
  const found = await Promise.all([A, B, X].map(p => wait(p, () => TL.online.state.match, 20000))); ok(found.every(Boolean), 'a match is found for all three'); ok(await on(A, () => TL.online.state.match.uids.length) === 3, 'the party and the single player are in one match');
  await on(B, () => TL.online.accept()); await on(X, () => TL.online.accept()); await on(X, () => TL.online._wait(999)); await on(A, () => TL.online.decline());
  ok(await wait(X, () => !TL.online.state.match && TL.online.state.ticket) && await wait(A, () => !TL.online.state.match && !TL.online.state.ticket) && await wait(B, () => !TL.online.state.match && !TL.online.state.ticket), 'one does not accept: that party leaves the queue, the other goes on waiting');
  // the single player has waited long enough already: the party is in a match as soon as its ticket is there
  await on(A, () => { TL.online.queue('normal'); }); await on(X, async u => { const F = TL_FB; for (let i = 0; i < 100 && !(await F.getDoc(F.doc(F.getFirestore(), 'queue', u))).exists(); i++) await new Promise(r => setTimeout(r, 100)); }, id[0].uid); await w(900); await on(X, () => TL.online._wait(0)); await Promise.all([A, B, X].map(p => wait(p, () => TL.online.state.match, 20000))); await Promise.all([A, B, X].map(p => on(p, () => TL.online.accept())));
  const started = await Promise.all([A, B, X].map(p => wait(p, () => TL.state.sim?.mp && TL.state.sim.online, 30000))); ok(started.every(Boolean), 'everybody accepted: the game begins for all three'); ok(await on(A, () => TL.state.sim.mp.seats.map(s => s.kind[0]).join('')) === 'hhhaaaaa', 'five AI take the empty seats');
  ok(new Set(await Promise.all([A, B, X].map(p => on(p, () => TL.state.sim.online.match)))).size === 1, 'and it is the same game');
  // ranked, nobody else there: seven AI
  const Y = X; await on(Y, () => { TL.mp.disconnect(true); TL.state.sim.placement = 3; TL.state.sim.phase = 'over'; TL.online.done(TL.state.sim); }); ok(await wait(Y, () => TL.online.state.me.open === null), 'a normal game is closed with its place, without rank');
  const play = async place => { await on(Y, () => TL.online.queue('ranked')); if (!await wait(Y, () => TL.online.state.match, 20000)) return 'no match'; await on(Y, () => TL.online.accept()); if (!await wait(Y, () => TL.state.sim?.online?.mode === 'ranked' && !TL.state.sim.rankedSession.applied && TL.online.state.me.open, 15000)) return 'no game'; await on(Y, p => { const s = TL.state.sim; s.placement = p; s.phase = 'over'; TL.views.ranked.recordResult(s); }, place); return wait(Y, () => TL.online.state.me.open === null); };
  ok(await play(1) === true && await on(Y, () => { const r = TL.online.state.me.rank; return r.placementsPlayed === 1 && r.stats.wins === 1; }), 'alone in the ranked queue: a game with AI after the wait; the win is written');
  for (let i = 0; i < 4; i++) await play(1);
  ok(await on(Y, () => { const r = TL.online.state.me.rank; return r.placementsPlayed === 5 && r.rankIndex === 12 && TL.online.state.me.sort === 12000; }), 'five wins: the placement games end in Gold IV');
  await on(Y, () => TL.online._wait(999)); await on(Y, () => TL.online.queue('normal', true)); ok(await wait(Y, () => TL.current === 'sim' && TL.state.sim?.phase !== 'over' && TL.state.sim?.online?.mode === 'normal' && TL.online.state.me.open, 15000), 'AI chosen: the game begins at once, without a wait or a ready check'); await on(Y, () => { const s = TL.state.sim; s.placement = 4; s.phase = 'over'; TL.online.done(s); TL.online._wait(0); }); await wait(Y, () => TL.online.state.me.open === null);
  ok((await on(A, () => TL.online.top()))[0]?.name === '찰리', 'the leaderboard shows it to others');
  await on(Y, () => TL.online.queue('ranked')); await wait(Y, () => TL.online.state.match, 20000); await on(Y, () => TL.online.accept()); await wait(Y, () => TL.online.state.me.open); await on(Y, () => { TL.state.sim = null; }); await on(Y, () => TL.online.queue('ranked'));
  ok(await wait(Y, () => TL.online.state.me.rank.stats.games === 6 && TL.online.state.me.rank.lp === 0), 'a ranked game left for good counts as 8th'); await on(Y, () => TL.online.cancel()); ok(await on(Y, () => !TL.online.state.ticket), 'the queue can be left');
  // rules
  const no = (p, f, a) => p.evaluate(f, a).then(() => false, e => /permission|PERMISSION/.test(e.message)); await on(Y, () => { window.DB = TL_FB.getFirestore(); });
  await on(A, () => { window.DB = TL_FB.getFirestore(); });
  ok(await no(Y, () => TL_FB.updateDoc(TL_FB.doc(DB, 'users', TL.online.uid()), { 'rank.rankIndex': 30, sort: 30000 })), 'rules: nobody gives themselves a rank');
  ok(await no(A, u => TL_FB.updateDoc(TL_FB.doc(DB, 'users', u), { name: '바보' }), id[2].uid), 'rules: nor changes somebody else');
  ok(await no(A, u => TL_FB.setDoc(TL_FB.doc(DB, 'users', u, 'games', 'x'), { place: 1 }), id[2].uid), 'rules: nor writes games of others');
  await w(300); ok(!errs.length, 'no JS errors ' + errs.slice(0, 3).join(' | ')); console.log(`online: ${n - bad}/${n}`); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.slice(0, 600)); process.exit(1); });
