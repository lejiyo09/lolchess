// Multiplayer end-to-end: relay server + 2 human browsers + 6 AI seats.
// Checks: lobby/roster, start (same encounter + augment tier order), ready barrier, host-computed battles replayed
// with the same seed on the guest, HP sync both ways, shared-pool holdings, disconnect → local AI fallback.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const PORT = 8799 + Math.floor(Math.random() * 100);
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };

process.on('exit', () => { try { srv && srv.kill(); } catch {} });
let srv;
(async () => {
  srv = spawn(process.execPath, [path.resolve(__dirname, '../server/relay.mjs'), String(PORT)], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise(r => srv.stdout.once('data', r));
  const b = await chromium.launch();
  const errs = [];
  const open = async () => {
    const ctx = await b.newContext({ serviceWorkers: 'block' }); const p = await ctx.newPage();
    p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errs.push('console: ' + m.text()); });
    await p.goto(`http://localhost:${PORT}/`); await p.waitForTimeout(600);
    await p.evaluate(() => { TL.state.sim = null; TL.go('sim'); }); await p.waitForTimeout(150);
    return p;
  };
  let H, G;
  try {
    H = await open(); G = await open();
    ok(await H.$eval('#mpUrl', e => e.value) === `ws://localhost:${PORT}/ws`, 'server URL auto-filled from the relay origin');
    await H.fill('#mpName', 'Host'); await H.click('#mpCreate'); await H.waitForSelector('#mpStart');
    const room = await H.evaluate(() => TL.mp.state.room); ok(/^[A-Z0-9]{5}$/.test(room), 'room created: ' + room);
    await G.fill('#mpName', 'Guest'); await G.fill('#mpRoom', room); await G.click('#mpJoin');
    await H.waitForFunction(() => TL.mp.state.members.length === 2);
    ok(await G.evaluate(() => TL.mp.state.members.length === 2 && !TL.mp.isHost()), 'guest joined, host is first member');
    ok((await H.$eval('#mpStart', e => e.textContent)).includes('AI 6'), 'start button: 2 humans + 6 AI');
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
      if (s.phase === 'encounter') { document.querySelector('#sEncGo').click(); return 'enc'; }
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
    const pvps = p => p.evaluate(() => TL.state.sim.history.filter(h => h.type === 'pvp').length);
    let guard = 0;
    while (guard++ < 600) {
      const [a, c] = [await H.evaluate(stepFn), await G.evaluate(stepFn)];
      if (a === 'wait' && c === 'wait') await H.waitForTimeout(60);
      if ((await pvps(H)) >= 4 && (await pvps(G)) >= 4) break;
      if (a === 'over' || c === 'over') break;
    }
    const hp = await pvps(H), gp = await pvps(G);
    ok(hp >= 4 && gp >= 4, `both played 4+ synced PvP rounds (host ${hp}, guest ${gp})`);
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

    // host leaves → guest continues locally with AI
    await H.close();
    await G.waitForFunction(() => TL.state.sim.mp.ended, null, { timeout: 5000 });
    ok(await G.evaluate(() => TL.state.sim.bots.every(b => !b.mirror) && TL.state.sim.phase !== 'mpwait'), 'host left → guest converts mirrors to AI and keeps playing');
    let g2 = 0; while (g2++ < 80) { const c = await G.evaluate(stepFn); if (c === 'over' || (await pvps(G)) >= gp + 2) break; }
    ok((await pvps(G)) >= gp + 2 || (await G.evaluate(() => TL.state.sim.phase)) === 'over', 'local play continues after fallback');
  } catch (e) { fail++; console.log('  ✗ exception', e.message); }
  ok(!errs.length, 'no JS errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); srv.kill();
  console.log(`multiplayer: ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
})();
