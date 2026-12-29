// Bot strength check (training diagnostic): bots' boards vs a 'real Plat+ player' board of the same Blitz deck and level
// (stars sampled from Blitz final-board star rates — no 3★ at 3-2 — items = the deck's final items, scaled by round; a strong reference). Prints win rate / level / 2★ share. Usage: node tests/bot_strength.js [games]
require('./still');
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage(); await p.goto('file://' + path.resolve('/home/user/lolchess/index.html')); await p.waitForTimeout(600);
  const out = await p.evaluate((GAMES) => {
    const A = TL.views.sim._api; const res = {};
    const decks = TL.data.tierDecks().decks; const parse = x => (typeof x === 'string' ? JSON.parse(x.replace(/'/g, '"').replace(/True/g, 'true').replace(/False/g, 'false').replace(/None/g, 'null')) : x);
    const refBoard = (d, L, budget) => { const lv = parse(d.levels || {}); const k = Object.keys(lv).map(Number).filter(x => x <= L).sort((a, b) => b - a)[0]; const brd = k ? lv[k].board : parse(d.final); const us = parse(d.unitStats || {}); const fin = parse(d.final || []);
      return brd.slice(0, L).map(u => { const st = (us[u.champ] || {}).stars || { 2: 1 }; let r = Math.random(), star = 1; for (const [s2, pr] of Object.entries(st)) { r -= pr; if (r < 0) { star = +s2; break; } } if (budget <= 2) star = Math.min(star, 2); /* 3-2: final-board 3★ rates are not mid-game boards */ const f = fin.find(x => x.champ === u.champ); const it = (f && f.items || []).slice(0, 3).filter(() => budget-- > 0); return { champ: u.champ, pos: u.pos, star, items: it }; }); };
    for (let g = 0; g < GAMES; g++) {
      TL.state.sim = null; A.newGame({ combatMode: 'battle', encounter: 'random' }); TL.go('sim'); const s = TL.state.sim; s.hp = 9999; let guard = 0;
      while (guard++ < 400 && s.stage < 6) {
        const r = `${s.stage}-${s.round}`;
        if (s.phase === 'planning' && ['3-2', '4-2', '5-1', '5-5'].includes(r) && !s['_m' + r]) { s['_m' + r] = 1; res[r] = res[r] || { w: 0, n: 0, lv: 0, st2: 0, u: 0 };
          s.bots.forEach(bt => { if (!bt.alive || !bt.deck) return; const d = decks.find(x => x.id === bt.deck); const mine = A.botBoard(bt); const ref = refBoard(d, bt.level, { '3-2': 2, '4-2': 4, '5-1': 6, '5-5': 7 }[r]); res[r].r2 = (res[r].r2 || 0) + ref.filter(u => u.star >= 2).length; res[r].ru = (res[r].ru || 0) + ref.length;
            const rr = TL.battle.run(mine, ref, { record: false, pLevel: bt.level, eLevel: bt.level }); res[r].n++; if (rr.winner === 'P') res[r].w++; res[r].lv += bt.level; res[r].st2 += mine.filter(u => u.star >= 2).length; res[r].u += mine.length; }); }
        if (s.choices?.length) { s.items.push(s.choices.shift().options[0]); continue; }
        if (s.phase === 'encounter') { TL.views.sim.render(); TL.views.sim._api.timeUp(); continue; }
        if (s.phase === 'carousel') { A.pickCarousel(s.carousel.findIndex(o => !o.takenBy)); continue; }
        if (s.phase === 'augment') { if (!s.augOffer.length) A.genAugOffer(); A.pickAug(s.augOffer[0], ''); continue; }
        if (s.phase === 'combat') { A.finishBattle(); continue; }
        if (s.phase === 'planning') { A.fight(); continue; }
        break;
      }
    }
    return Object.fromEntries(Object.entries(res).map(([k, v]) => [k, `bot win vs real-ref ${(100 * v.w / v.n).toFixed(0)}% (n${v.n}) · avg Lv ${(v.lv / v.n).toFixed(1)} · 2★ share bot ${(100 * v.st2 / Math.max(1, v.u)).toFixed(0)}% / ref ${(100 * v.r2 / Math.max(1, v.ru)).toFixed(0)}%`]));
  }, +(process.argv[2] || 3));
  console.log(out); await b.close();
})();
