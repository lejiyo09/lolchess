// Multiplayer end-to-end: 2 human browsers + 6 AI seats.
// MODE=p2p (default): WebRTC P2P, host browser = room server; signaling via a local PeerJS server
//   (PEER_BIN = path to the `peerjs` CLI from the npm package `peer`; the app uses the public broker by default).
// MODE=ws: own relay (server/relay.mjs).
// Checks: lobby/roster, start (same encounter + augment tier order), ready barrier, host-computed battles replayed
// with the same seed on the guest, HP sync both ways, shared-pool holdings, disconnect → local AI fallback.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const PORT = 8799 + Math.floor(Math.random() * 100);
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };

process.on('exit', () => { try { srv && srv.kill(); sig && sig.kill(); } catch {} });
let srv, sig; const MODE = process.env.MODE || 'p2p';
(async () => {
  srv = spawn(process.execPath, [path.resolve(__dirname, '../server/relay.mjs'), String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise(r => srv.stdout.once('data', r)); // relay also serves the app over http
  if (MODE === 'p2p') {
    if (!process.env.PEER_BIN) { console.log('set PEER_BIN to the peerjs server CLI (npm i peer)'); process.exit(2); }
    sig = spawn(process.env.PEER_BIN, ['--host', '127.0.0.1', '--port', String(PORT + 1), '--path', '/'], { stdio: ['ignore', 'pipe', 'inherit'] });
    await new Promise(r => sig.stdout.once('data', r)); await new Promise(r => setTimeout(r, 300));
  }
  const b = await chromium.launch();
  const errs = [];
  const open = async () => {
    const ctx = await b.newContext({ serviceWorkers: 'block' }); const p = await ctx.newPage();
    p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errs.push('console: ' + m.text()); });
    await p.goto(`http://localhost:${PORT}/`); await p.waitForTimeout(600);
    await p.evaluate(([mode, port]) => { TL.state.sim = null; TL.state.settings.mpMode = mode; TL.state.settings.mpPeer = { host: '127.0.0.1', port, path: '/', secure: false, config: { iceServers: [] } }; TL.go('sim'); }, [MODE, PORT + 1]); await p.waitForTimeout(150);
    return p;
  };
  let H, G; const PART = process.env.PART || 'all', NEED = PART === 'scout' || PART === 'quit' ? 1 : 4; // PART=base | scout | quit: a third of it each, to run side by side
  try {
    H = await open(); G = await open();
    console.log('mode:', MODE);
    const det = await H.evaluate(() => { const ch = TL.data.champs().filter(c => c.cost <= 5); const its = TL.data.items().filter(i => i.type === 'completed').map(i => i.id);
      const mk = row => Array.from({ length: 7 }, (_, i) => ({ champ: TL.pick(ch).id, star: 1 + TL.rand(3), items: Array.from({ length: TL.rand(4) }, () => TL.pick(its)), pos: row * 7 + i }));
      const bs = Array.from({ length: 25 }, () => [mk(3), mk(0)]); const go = i => { const r = TL.battle.seeded(99 + i, () => TL.battle.run(TL.clone(bs[i][0]), TL.clone(bs[i][1]), { pLevel: 8, eLevel: 8 })); return r.winner + r.time + '#' + r.frames.length + JSON.stringify(r.frames[r.frames.length - 1]); };
      const a = bs.map((_, i) => go(i)), b = bs.map((_, i) => go(bs.length - 1 - i)).reverse(); return a.filter((x, i) => x !== b[i]).length; });
    ok(det === 0, 'battle engine is deterministic for a seed (25 battles, any order): ' + det + ' diffs');
    if (MODE === 'ws') ok(await H.$eval('#mpUrl', e => e.value) === `ws://localhost:${PORT}/ws` && await H.$eval('#mpUseWs', e => e.checked), 'relay URL auto-filled from the relay origin');
    else ok(!(await H.$eval('#mpUseWs', e => e.checked)), 'default = no server (P2P)');
    await H.fill('#mpName', 'Host'); await H.click('#mpCreate'); await H.waitForSelector('#mpStart');
    const room = await H.evaluate(() => TL.mp.state.room); ok(/^[A-Z0-9]{5}$/.test(room), 'room created: ' + room);
    await G.fill('#mpName', 'Guest'); await G.fill('#mpRoom', room); await G.click('#mpJoin');
    await H.waitForFunction(() => TL.mp.state.members.length === 2);
    ok(await G.evaluate(() => TL.mp.state.members.length === 2 && !TL.mp.isHost()), 'guest joined, host is first member');
    ok((await H.$eval('#mpStart', e => e.textContent)).includes('AI 6'), 'start button: 2 humans + 6 AI');
    const fast = () => { Object.assign(TL.data.rules().timers, { planning: 3, augmentRounds: [3, 3, 3], carouselPick: 1, carouselFinalBonus: 1, encounter: 2, combatScale: 0.15 }); };
    await H.evaluate(fast); await G.evaluate(fast); // short timers for the test (real values: 30 s / 43-58 s / 6 s)
    await H.click('#mpStart');
    await G.waitForFunction(() => TL.state.sim && TL.state.sim.mp); await H.waitForFunction(() => TL.state.sim && TL.state.sim.mp);
    const st = p => p.evaluate(() => { const s = TL.state.sim; return { enc: s.enc.id, plan: s.augPlan.join(), bots: s.bots.length, mirrors: s.bots.filter(b => b.mirror).length, seat: s.mp.seat, host: s.mp.host }; });
    const hs = await st(H), gs = await st(G);
    ok(hs.enc === gs.enc && hs.plan === gs.plan, `same encounter (${hs.enc}) and augment tiers (${hs.plan}) for the lobby`);
    ok(hs.bots === 7 && gs.bots === 7, '7 opponents each');
    ok(hs.mirrors === 1 && gs.mirrors === 7, 'host runs 6 real AI + 1 mirror, guest mirrors all 7');

    // auto-player: advance one action per call
    const stepFn = () => {
      const s = TL.state.sim, A = TL.views.sim._api; if (!s) return 'none';
      if (s.phase === 'over') return 'over';
      if (s.choices && s.choices.length) { const c = s.choices[0]; document.querySelector(`[data-pickc="${c.options[0]}"]`)?.click(); return 'choice'; }
      if (s.phase === 'encounter') { TL.views.sim._api.timeUp(); return 'enc'; }
      if (s.phase === 'carousel') { A.pickCarousel(s.carousel.findIndex(o => !o.takenBy)); return 'car'; }
      if (s.phase === 'augment') { if (!s.augOffer.length) A.genAugOffer(); A.pickAug(s.augOffer[0], 'test'); return 'aug'; }
      if (s.phase === 'combat') { A.finishBattle(); return 'fin'; }
      if (s.phase === 'mpwait') return 'wait';
      if (s.phase === 'planning') {
        for (let i = 0; i < 5; i++) if (s.shop[i] && s.gold >= 6 && s.bench.some(x => !x)) A.buy(i);
        // field units up to cap
        const cap = TL.engine.cap(s.level, s.board); const free = [21, 22, 23, 24, 25, 26, 27, 14, 15, 16].filter(p => !s.board.some(u => u.pos === p));
        s.bench.filter(Boolean).slice(0, Math.max(0, cap - s.board.length)).forEach((u, k) => A.moveUnit(u.id, { zone: 'board', pos: free[k] }));
        A.fight(); return 'fight';
      }
      return s.phase;
    };
    // multiplayer: no fight / skip — the lobby clock drives every phase
    const stepMP = () => {
      const s = TL.state.sim, A = TL.views.sim._api; if (!s) return 'none'; if (s.phase === 'over') return 'over';
      if (s.choices && s.choices.length) { const c = s.choices[0]; document.querySelector(`[data-pickc="${c.options[0]}"]`)?.click(); return 'choice'; }
      if (s.phase === 'augment') { if (!s.augOffer.length) A.genAugOffer(); A.pickAug(s.augOffer[0], 'test'); return 'aug'; }
      if (s.phase === 'planning') { for (let i = 0; i < 5; i++) if (s.shop[i] && s.gold >= 6 && s.bench.some(x => !x)) A.buy(i);
        const cap = TL.engine.cap(s.level, s.board); const free = [21, 22, 23, 24, 25, 26, 27, 14, 15, 16].filter(p => !s.board.some(u => u.pos === p));
        s.bench.filter(Boolean).slice(0, Math.max(0, cap - s.board.length)).forEach((u, k) => A.moveUnit(u.id, { zone: 'board', pos: free[k] })); }
      return s.phase;
    };
    ok(await G.evaluate(() => !document.querySelector('#sFight') && !document.querySelector('#sEncGo')), 'no fight / skip buttons in multiplayer');
    ok(await H.evaluate(() => !document.querySelector('#mpForce')), 'host has no force/skip button');
    await G.waitForFunction(() => TL.state.sim.stage === 1 && TL.state.sim.round === 2, null, { timeout: 20000 });
    ok(await G.evaluate(() => TL.state.sim.board.length >= 1), '1-2: starting champion placed on the board automatically');
    const pvps = p => p.evaluate(() => TL.state.sim.history.filter(h => h.type === 'pvp').length);
    let guard = 0;
    while (guard++ < 1600) {
      const [a, c] = [await H.evaluate(stepMP), await G.evaluate(stepMP)];
      await H.waitForTimeout(150);
      if ((await pvps(H)) >= NEED && (await pvps(G)) >= NEED) break;
      if (a === 'over' || c === 'over') break;
    }
    const hp = await pvps(H), gp = await pvps(G);
    ok(hp >= NEED && gp >= NEED, `both played ${NEED}+ synced PvP rounds (host ${hp}, guest ${gp})`);
    await H.waitForTimeout(300);
    const v = async p => p.evaluate(() => { const s = TL.state.sim; return { me: s.hp, seat: s.mp.seat, r: `${s.stage}-${s.round}`, others: Object.fromEntries(s.bots.map(b => [b.seat, b.hp])), held: s.mp.held }; });
    const hv = await v(H), gv = await v(G);
    ok(hv.others[gv.seat] === gv.me, `host sees guest HP ${hv.others[gv.seat]} = guest's own ${gv.me}`);
    ok(gv.others[hv.seat] === hv.me, `guest sees host HP ${gv.others[hv.seat]} = host's own ${hv.me}`);
    const aiSame = Object.keys(gv.others).filter(k => +k !== hv.seat).every(k => gv.others[k] === hv.others[k]);
    ok(aiSame, 'AI seat HP identical on both clients');
    ok(Object.keys(gv.held).length >= 7, 'guest tracks holdings of all 7 other seats (shared pool)');
    const lastPvp = await G.evaluate(() => TL.state.sim.history.filter(h => h.type === 'pvp').slice(-1)[0]);
    ok(lastPvp && lastPvp.battle && lastPvp.vs, 'guest PvP result recorded vs ' + (lastPvp && lastPvp.vs));
    const replayMismatch = await G.evaluate(() => TL.state.sim.log.some(l => /호스트 계산과 달라/.test(l.t)));
    ok(!replayMismatch, 'guest replays every battle identically to the host (seeded)');

    if (PART === 'all' || PART === 'scout') {
    /* ---- scouting: what the others do is there at once ---- */
    const until = (p, f, arg, ms = 12000) => p.waitForFunction(f, arg, { timeout: ms, polling: 60 }).then(() => true, () => false);
    const calm = p => until(p, () => TL.state.sim.phase === 'planning' && TL.engine.roundType(TL.state.sim.stage, TL.state.sim.round) !== 'carousel' && !document.querySelector('.choose'), null, 60000);
    const slow = p => p.evaluate(() => { Object.assign(TL.data.rules().timers, { planning: 12, augmentRounds: [12, 12, 12] }); }); await slow(H); await slow(G);
    const drive = async f => { for (let i = 0; i < 500; i++) { const [a, c] = [await H.evaluate(stepMP), await G.evaluate(stepMP)]; if (a === 'over' || c === 'over') return false; if (await f()) return true; await H.waitForTimeout(120); } return false; };
    const fresh = async () => { const r = await G.evaluate(() => TL.state.sim.stage + '-' + TL.state.sim.round); return drive(async () => (await G.evaluate(r => { const s = TL.state.sim; return s.phase === 'planning' && s.stage + '-' + s.round !== r; }, r)) && (await H.evaluate(() => TL.state.sim.phase === 'planning'))); };
    ok(await fresh(), 'a new planning phase'); const seats = { h: hs.seat, g: gs.seat };
    const look = (p, seat) => p.evaluate(seat => document.querySelector(`[data-scout="${TL.state.sim.bots.findIndex(b => b.seat === seat)}"]`).click(), seat);
    await look(G, seats.h);
    const own = p => p.evaluate(() => { const s = TL.state.sim, k = u => u.champ + u.star; return [s.board.map(u => k(u) + '@' + u.pos).sort().join(), s.bench.map(u => u ? k(u) : '-').join(), s.items.join(), s.gold, s.level].join('|'); });
    const seen = (p, seat) => p.evaluate(seat => { const s = TL.state.sim, b = s.bots.find(b => b.seat === seat), k = u => u.champ + u.star, L = b.live; return L && [L.board.map(u => k(u) + '@' + u.pos).sort().join(), L.bench.map(u => u ? k(u) : '-').join(), L.items.join(), b.gold, b.level].join('|'); }, seat);
    const same = async (p, q, seat) => { let a, b; for (let i = 0; i < 20; i++) { [a, b] = [await own(p), await seen(q, seat)]; if (a === b) return true; await p.waitForTimeout(60); } console.log('   ', a, '\n   ', b); return false; };
    ok(await same(H, G, seats.h) && await same(G, H, seats.g), 'board, bench, items, gold and level of the other human are known on both sides');
    await H.evaluate(() => { const s = TL.state.sim, A = TL.views.sim._api, u = s.board[0], free = [0, 7, 8, 9, 13].find(p => !s.board.some(x => x.pos === p)); A.moveUnit(u.id, { zone: 'board', pos: free }); s.gold += 7; TL.views.sim.render(); });
    ok(await same(H, G, seats.h), 'a unit moved while planning is seen at once');
    ok(await G.evaluate(seat => { const b = TL.state.sim.bots.find(b => b.seat === seat); return document.querySelectorAll('#sBoard .hex.occ[data-uid]').length >= b.live.board.length && document.querySelectorAll('#sBench .slot.occ').length === b.live.bench.filter(Boolean).length + b.live.anvils.length; }, seats.h), 'they stand on the field that is looked at, bench included');
    ok(await G.evaluate(() => TL.state.sim.bots.filter(b => b.alive).every(b => b.live && b.live.board.length)), 'the AI seats are known, too');
    // tacticians: the host's walks on its own field, the guest looks on; the guest's is a visitor there
    await H.evaluate(() => { TL.ingame.TAC.me.at = [1300, 1500]; TL.ingame.TAC.me.to = null; });
    await H.waitForTimeout(400); await H.evaluate(() => { const b = document.querySelector('.ig-home .ar-field').getBoundingClientRect(); document.querySelector('.ig').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: b.x + b.width * .62, clientY: b.y + b.height * .6 })); });
    await G.waitForTimeout(500); const walk1 = await G.evaluate(() => ({ at: TL.ingame.TAC.op.at.slice(), run: TL.ingame.TAC.op.run })); await G.waitForTimeout(5000);
    const walk2 = await G.evaluate(() => TL.ingame.TAC.op.at.slice()), there = await H.evaluate(() => TL.ingame.TAC.me.at.slice());
    ok(walk1.run && Math.hypot(walk1.at[0] - walk2[0], walk1.at[1] - walk2[1]) > 100, 'the opponent\'s tactician is seen walking'); ok(Math.hypot(4000 - walk2[0] - there[0], 4000 - walk2[1] - there[1]) < 8, 'and stops where it stands on its own screen');
    ok(await H.evaluate(seat => !!document.querySelector(`[data-tac="v${seat}"]`), seats.g), 'a visitor\'s tactician is on the field it visits');
    // the fights of the others
    await G.evaluate(() => document.querySelector('#sGoField').click());
    ok(await drive(() => G.evaluate(() => TL.state.sim.phase === 'combat' && TL.state.sim.pendingBattle.kind === 'pvp' && TL.state.sim.pendingBattle.go < Date.now())), 'a PvP fight runs');
    // put on during the fight: it is in the fight on the own screen at once, and the host works the pair out again for everybody
    const wear = p => p.evaluate(() => { const s = TL.state.sim, A = TL.views.sim._api, F = A.fightNow(), u = s.board.find(u => (u.items || []).length < 3 && F.res.units.some(x => x.side === 'P' && x.startPos === u.pos && x.champ === u.champ && !x.clone) && !F.dead(u.pos)); if (!u) return null; s.items.unshift('gargoyle-stoneplate'); A.equipFromBench(0, u.id); const x = A.fightNow().res.units.find(x => x.side === 'P' && x.startPos === u.pos); return { on: x.items.includes('gargoyle-stoneplate'), pos: u.pos, seat: s.mp.seat }; });
    const wh = await wear(H), wg = await wear(G); /* the host first: what the guest puts on after that must come to the host's screen, too */ ok(wg?.on && wh?.on, 'an item put on during an online fight is in the fight at once ' + JSON.stringify([wg, wh]));
    const pairOf = (p, seat) => p.evaluate(seat => { const d = TL.views.sim._api.fightNow().duels, q = d?.pairs.find(q => q.a === seat || q.b === seat && !q.ghost); return q && JSON.stringify([q.equips, q.winner, q.sP, q.sE, q.time, d.seats.map(x => [x.seat, x.hp, x.win])]); }, seat);
    let eq = false; for (let i = 0; i < 40 && !eq; i++) { const l = await Promise.all([G, H].flatMap(p => [wg, wh].map(w => pairOf(p, w.seat)))); eq = l.every(x => /gargoyle/.test(x)) && l[0] === l[2] && l[1] === l[3]; if (!eq) await G.waitForTimeout(150); }
    ok(eq, 'host and guest have the same items, results and Health in both fights');
    ok((await Promise.all([G, H].map(p => p.evaluate(() => { const F = TL.views.sim._api.fightNow(), b = TL.state.sim.pendingBattle; return F.res.winner === b.winner && F.res.survivors.E === b.surv && F.res.time === b.time; })))).every(Boolean), 'and the fight on the screen ends that way');
    const other = await G.evaluate(() => { const s = TL.state.sim, i = s.bots.findIndex((b, i) => b.alive && i !== s.pendingBattle.opp && TL.views.sim._api.boutOf(i)); document.querySelector(`[data-scout="${i}"]`).click(); return i; });
    ok(other >= 0 && await until(G, () => document.querySelectorAll('#wArena .ar-u').length > 1 && document.querySelector('.ig-watch')), 'somebody else\'s fight can be watched');
    ok(await G.evaluate(() => { const s = TL.state.sim, w = TL.views.sim._api.watched(); return w.res.winner === (w.w.flip ? { P: 'E', E: 'P' }[w.w.won] : w.w.won); }), 'it ends as the host worked it out');
    await G.evaluate(() => document.querySelector('#sGoField').click()); ok(await G.evaluate(() => !document.querySelector('#wArena') && !!document.querySelector('#sArena .ar-field') && !TL.views.sim._api.watched()), 'and back to the own fight');
    await H.evaluate(fast); await G.evaluate(fast);
    if (PART === 'scout') { // out of the game: the guest goes on watching
      await G.evaluate(() => { TL.state.sim.hp = 0; TL.views.sim._api.gameOver(); }); await G.waitForSelector('#sWatch'); await G.click('#sWatch');
      const r0 = await H.evaluate(() => TL.state.sim.stage + '-' + TL.state.sim.round); let seenIt = false, step = false;
      for (let i = 0; i < 260 && !seenIt; i++) { await H.evaluate(stepMP); await H.waitForTimeout(100); step ||= await G.evaluate(r => TL.state.sim.stage + '-' + TL.state.sim.round !== r, r0);
        seenIt = step && await G.evaluate(() => { const s = TL.state.sim, i = s.bots.findIndex((b, i) => b.alive && TL.views.sim._api.boutOf(i)?.foe != null); if (i < 0) return false; if (!document.querySelector('#wArena')) document.querySelector(`[data-scout="${i}"]`).click(); return document.querySelectorAll('#wArena .ar-u').length > 1; }); }
      ok(step, 'who is out keeps up with the rounds of the lobby'); ok(seenIt, 'and can watch the fights'); ok(await H.evaluate(seat => !TL.state.sim.bots.find(b => b.seat === seat).alive, seats.g), 'the host has them out');
    }
    }
    if (PART === 'all' || PART === 'base') {
    // dropped data channel mid-game → guest rejoins the same seat, no fallback to local AI
    const pv0 = await pvps(G), seat0 = await G.evaluate(() => TL.state.sim.mp.seat);
    await G.evaluate(() => TL.mp._drop());
    await G.waitForFunction(() => TL.mp.reconnecting(), null, { timeout: 5000 }).catch(() => {});
    await G.waitForFunction(() => !TL.mp.reconnecting() && TL.mp.connected(), null, { timeout: 30000 });
    ok(await G.evaluate(s0 => !TL.state.sim.mp.ended && TL.state.sim.mp.seat === s0, seat0), 'dropped connection → guest rejoins the same seat and stays in multiplayer');
    ok(await H.evaluate(() => TL.mp.state.members.length >= 2), 'host kept the guest in the room after the drop');
    guard = 0;
    while (guard++ < 800) { await H.evaluate(stepMP); await G.evaluate(stepMP); await H.waitForTimeout(150); if ((await pvps(G)) > pv0) break; }
    ok((await pvps(G)) > pv0 && !(await G.evaluate(() => TL.state.sim.log.some(l => /호스트 계산과 달라/.test(l.t)))), 'game keeps going in sync after the rejoin');

    }
    if (PART === 'all' || PART === 'quit') {
    // host gives up in the middle of a fight: out with no Health on both screens, and the clock goes on
    guard = 0; while (guard++ < 400) { await H.evaluate(stepMP); await G.evaluate(stepMP); if (await H.evaluate(() => TL.state.sim.phase === 'combat' && TL.state.sim.pendingBattle.kind === 'pvp')) break; await H.waitForTimeout(100); }
    await H.evaluate(() => TL.views.sim._api.surrenderNow()); await G.waitForTimeout(500); const seatOf = (p, seat) => p.evaluate(q => { const b = TL.state.sim.bots.find(b => b.seat === q); return [b.hp, b.alive]; }, seat);
    ok(await H.evaluate(() => TL.state.sim.phase === 'over' && TL.state.sim.hp === 0) && (await seatOf(G, hs.seat)).join() === '0,false', 'the host gives up during a fight: 0 Health for the other one, too');
    const pv1 = await pvps(G); guard = 0; while (guard++ < 400 && (await pvps(G)) < pv1 + 2) { if (await G.evaluate(stepMP) === 'over') break; await G.waitForTimeout(100); }
    ok(((await pvps(G)) >= pv1 + 2 || await G.evaluate(() => TL.state.sim.phase === 'over')) && !(await G.evaluate(() => TL.state.sim.mp.ended)) && (await seatOf(G, hs.seat)).join() === '0,false', 'the lobby plays on by its clock');
    // host leaves → guest continues locally with AI, by the same clock: nothing to press
    await H.close();
    await G.waitForFunction(() => TL.state.sim.mp.ended, null, { timeout: 30000 });
    if (await G.evaluate(() => TL.state.sim.phase !== 'over')) { const r1 = await G.evaluate(() => TL.state.sim.stage + '-' + TL.state.sim.round); let on = false; for (let i = 0; i < 300 && !on; i++) { await G.waitForTimeout(100); on = await G.evaluate(r => TL.state.sim.stage + '-' + TL.state.sim.round !== r || TL.state.sim.phase === 'over', r1); } ok(on && !(await G.evaluate(() => document.querySelector('#sFight,#sBattleDone'))), 'rounds go on by the clock, no button'); }
    ok(await G.evaluate(() => TL.state.sim.bots.every(b => !b.mirror) && TL.state.sim.phase !== 'mpwait'), 'host left → guest converts mirrors to AI and keeps playing');
    let g2 = 0; while (g2++ < 80) { const c = await G.evaluate(stepFn); if (c === 'over' || (await pvps(G)) >= gp + 2) break; }
    ok((await pvps(G)) >= gp + 2 || (await G.evaluate(() => TL.state.sim.phase)) === 'over', 'local play continues after fallback');
    }
  } catch (e) { fail++; console.log('  ✗ exception', e.message); }
  ok(!errs.length, 'no JS errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); srv.kill(); if (sig) sig.kill();
  console.log(`multiplayer: ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
})();
