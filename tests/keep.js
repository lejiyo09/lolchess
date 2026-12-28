/* The match history of a Google account, against the Firebase emulators: carried over, merged from two devices, private.
   npx firebase emulators:exec --project demo-tft "node tests/keep.js" with server/firebase/firestore.rules (auth 9099, firestore 8085) */
const { chromium } = require('playwright'), { spawn } = require('child_process'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = 9800 + Math.floor(Math.random() * 100), w = ms => new Promise(r => setTimeout(r, ms));
let n = 0, bad = 0; const ok = (c, t) => { n++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ ') + t); }, kids = []; process.on('exit', () => kids.forEach(k => k.kill()));
(async () => {
  kids.push(spawn('node', [path.join(ROOT, 'server/relay.mjs'), String(PORT)], { stdio: 'ignore' })); await w(900);
  const b = await chromium.launch(), errs = [], on = (p, f, a) => p.evaluate(f, a), wait = (p, f, t = 15000, a) => p.waitForFunction(f, a ?? null, { timeout: t }).then(() => true, () => false);
  const open = async name => {
    const p = await (await b.newContext({ serviceWorkers: 'block' })).newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errs.push(name + ': ' + e.message)); await p.route(u => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), r => r.abort());
    await p.goto(`http://localhost:${PORT}/`); await p.waitForFunction(() => window.TL?.state && TL.online);
    await p.evaluate(name => { TL.FIREBASE = { apiKey: 'demo', projectId: 'demo-tft', emulator: { auth: 'http://127.0.0.1:9099', store: ['127.0.0.1', 8085] } }; TL.state.settings.mpName = name; return TL.online.guest(); }, name); await p.waitForFunction(() => TL.online.state.me); return p;
  };
  const [B, X] = await Promise.all(['브라보', '찰리'].map(open));
  // match history: a Google account keeps it, a guest does not
  ok(await on(X, () => !TL.online.state.kept && localStorage.getItem('tftLab19.kept') === null), 'a guest keeps the match history on the device only');
  const google = (p, who) => on(p, async who => { const F = TL_FB, c = F.GoogleAuthProvider.credential(JSON.stringify({ sub: who, email: who + '@example.com', email_verified: true })), a = F.getAuth(); await F.signOut(a); await F.signInWithCredential(a, c); }, who).then(() => wait(p, () => TL.online.state.me && !TL.online.state.user.isAnonymous && TL.online.state.kept === 'ok', 20000));
  const game = (p, id, place) => on(p, ([id, place]) => TL.history.note({ id, placement: place, stage: 5, round: 2, startedAt: new Date(Date.now() - 18e5).toISOString() }, [{ me: true, name: '나', tac: '1', level: 8, hit: 90, board: [{ champ: 'ahri', star: 2, items: [] }] }]), [id, place]), has = (p, id) => wait(p, id => TL.history.all().some(g => g.id === id), 20000, id);
  await game(B, 'g-old', 2); await on(B, () => { TL.state.records.games = [{ id: 'r1', myPlace: 3, date: '2026-12-01', note: '비밀' }]; TL.state.tour.c = { ahri: { o: 1, m: 0, e: 1, n: 2 } }; TL.saveNow(); });
  ok(await google(B, 'one'), 'signing in with Google carries the records of the device into the account');
  await game(X, 'g-second', 5); await on(X, () => { TL.state.tour.c = { ahri: { o: 1, m: 1, e: 0, n: 3 } }; }); ok(await google(X, 'one') && await has(X, 'g-old') && await has(X, 'g-second') && await has(X, 'r1'), 'on a second device they are there, together with its own');
  ok(await on(X, () => { const m = TL.state.tour.c.ahri; return m.o === 1 && m.m === 1 && m.e === 2 && m.n === 1; }), 'tour progress of both devices adds up'); await on(X, () => TL.online.keep()); await on(X, () => TL.online.keep()); ok(await on(X, () => TL.state.tour.c.ahri.e * 4 + TL.state.tour.c.ahri.n) === 9, 'and is not counted again the next time');
  await on(X, () => { TL.state.records.games = []; return TL.online.keep(); }); await on(B, () => TL.online.keep()); ok(await on(B, () => !TL.state.records.games.length && TL.history.all().some(g => g.id === 'g-second')), 'a record deleted on one is deleted on the other; the new game arrives');
  const own = await on(B, () => TL.online.uid()); ok(await google(B, 'two') && await on(B, () => !TL.history.all().length && !Object.keys(TL.state.tour.c || {}).length), 'another account on the same device does not get them');
  ok(await on(B, u => TL_FB.getDoc(TL_FB.doc(TL_FB.getFirestore(), 'users', u, 'keep', 'main')).then(() => '', e => e.code), own) === 'permission-denied', 'rules: nor can it read them'); ok(await google(B, 'one') && await has(B, 'g-old'), 'back in the first account they are there again');
  ok(!errs.length, 'no JS errors ' + errs.slice(0, 3).join(' | ')); console.log(`keep: ${n - bad}/${n}`); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.slice(0, 600)); process.exit(1); });
