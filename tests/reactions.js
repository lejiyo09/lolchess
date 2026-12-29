// What answers at once: gold for a won fight, a spell whose target has died, the shop lock, the burning portrait, a trait turning on, a lost drag, the chosen tactician.
// Usage: node tests/reactions.js
require('./still');
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.route(/^https:/, r => r.abort());
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(600);
  const r = await p.evaluate(async () => {
    const o = {}, A = TL.views.sim._api, POS = [3, 2, 4, 1, 5, 10, 9], mk = (ids, star = 2) => ids.map((id, k) => ({ champ: id, star, items: [], pos: POS[k] })), fresh = (streak = 0) => { TL.state.sim = null; A.newGame({ combatMode: 'battle', scenario: { stage: 4, round: 2, hp: 90, gold: 20, level: 8, xp: 0, streak } }); TL.go('sim'); return TL.state.sim; };
    // Spells: a projectile never leaves for somebody already dead, and one that lost its target still finds another
    let late = 0, shots = 0; for (let i = 1; i <= 12; i++) { const res = TL.battle.seeded(i, () => TL.battle.run(mk(['samira', 'ziggs', 'jinx', 'xayah', 'lux', 'garen'], 3), mk(['katarina', 'nasus', 'kobuko', 'gwen', 'janna'], 1), {})), dead = {}; res.frames.forEach(f => { (f.e || f.ev || []).forEach(e => { if (e[0] === 'v' && e[1] === 'shot' && e[3]?.to) { shots++; if (dead[e[3].to]) late++; } }); f.u.forEach(x => { if (x[3] <= 0) dead[x[0]] = 1; }); }); }
    o.shots = shots; o.late = late;
    // Gold the moment the fight is won
    let s = fresh(); s.board = [{ id: 'm', champ: 'baron-nashor', star: 3, items: [], pos: 3 }, { id: 'g', champ: 'garen', star: 3, items: [], pos: 4 }]; s.phase = 'planning'; A.fight(); const g0 = s.gold, w0 = s.stats.winGold; A.finishBattle(); o.won = s.stats.wins === 1; o.winGold = s.stats.winGold - w0; o.goldNow = s.gold - g0;
    // The lock keeps the shop for one round and opens by itself
    s = fresh(); s.phase = 'planning'; s.shop = ['garen', 'jax', 'lux', 'vayne', 'ahri']; s.locked = true; A.nextRound(); o.kept = TL.state.sim.shop.join() === 'garen,jax,lux,vayne,ahri' || TL.state.sim.phase; o.open = !TL.state.sim.locked;
    // Five wins in a row: the ring around the portrait burns
    s = fresh(4); s.phase = 'planning'; TL.views.sim.render(); s.bots.forEach(x => { x.streak = 0; }); TL.views.sim.render(); o.fire4 = document.querySelectorAll('.hp-fire').length; s.streak = 5; TL.views.sim.render(); o.fire5 = document.querySelectorAll('.hp-fire').length;
    // A trait that turns on shows on every one of its champions, once
    s = fresh(); s.phase = 'planning'; const bg = TL.data.champs().filter(c => c.traits.includes('Bodyguard')).map(c => c.id), calls = [], play = TL.traitOn.play; TL.traitOn.play = (f, v, t, u) => calls.push([t, u.length]);
    s.board = [{ id: 'a', champ: bg[0], star: 1, items: [], pos: 3 }]; TL.views.sim.render(); calls.length = 0; TL.views.sim.render(); o.still = calls.length; s.board.push({ id: 'b', champ: bg[1], star: 1, items: [], pos: 4 }); TL.views.sim.render(); o.on = calls.find(c => c[0] === 'Bodyguard')?.[1]; const n = calls.length; TL.views.sim.render(); o.once = calls.length === n; TL.traitOn.play = play;
    o.allTraits = TL.data.traits().filter(t => { try { play(document.querySelector('.ar-field'), TL.ingame.home(document.querySelector('.ig-home'), false).view, t.name, [{ id: 'a', at: [2000, 2000] }]); return !TL.traitOn.playing.includes(t.name); } catch (e) { return true; } }).map(t => t.name);
    // An open trait window marks its champions
    document.querySelector('.ht[data-trait="Bodyguard"]').click(); o.lit = [...document.querySelectorAll('#sBoard .hex[data-wear]')].filter(h => /svg/.test(getComputedStyle(h.querySelector('.ig-hit')).backgroundImage)).length;
    document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); o.unlit = document.getElementById('trLight').textContent === '';
    // A drag whose end was lost leaves nothing behind
    s.items = ['b-f-sword']; TL.views.sim.render(); const it = document.querySelector('[data-item="b-f-sword"][draggable=true],[data-item][draggable=true]'), dt = new DataTransfer(); it?.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt, clientX: 50, clientY: 50 })); o.held = document.querySelectorAll('.ig-ghost').length; dispatchEvent(new PointerEvent('pointermove', { buttons: 0, clientX: 60, clientY: 60 })); o.ghost = document.querySelectorAll('.ig-ghost').length;
    // The tactician chosen in the collection plays
    const all = TL.tactician.list(); o.tacs = all.length; TL.state.settings.tactician = all[all.length - 1]; o.mine = TL.tactician.mine() === all[all.length - 1]; o.face = !!TL.tactician.face(); TL.state.settings.tactician = '99999999'; o.unknown = TL.tactician.mine() === '1';
    // Unlock conditions count one by one: Rakan's two streaks as they stand, a met one stays full
    { s.level = 8; const T = TL.state.sim.trk, R = TL.data.champ('rakan'), cnt = () => TL.traitTip.game.unlock(R).lines.map(l => l.count).join(); Object.assign(T, { l8w: 2, l8l: 0, l8wDone: false, l8lDone: false }); o.rakan = [cnt()]; Object.assign(T, { l8w: 0, l8l: 1 }); o.rakan.push(cnt()); Object.assign(T, { l8wDone: true, l8l: 2 }); o.rakan.push(cnt());
      o.noCount = TL.data.champs().filter(c => c.unlock && !TL.state.sim.unlocked[c.id] && !TL.traitTip.game.unlock(c).lines.every(l => /^\d+\/\d+$/.test(l.count))).map(c => c.id); o.pcts = TL.data.champs().filter(c => c.unlock).every(c => { const x = TL.traitTip.game.unlock(c).pct; return x >= 0 && x <= 100; }); }
    // The last hits: it falls when the last Health is gone and nothing makes it get up again
    { const acts = [], me = TL.ingame.TAC.me, B = TL.tactician.boom; TL.tactician.boom = x => { [1, 2, 3, 9].forEach((n, i) => x.onHit(n, i === 3)); }; const V = TL.arena.view(false); s.phase = 'planning'; TL.views.sim.render(); TL.ingame.tacticians({ act: (...q) => acts.push(q), put() {} }, V, document.querySelector('.ig-home .ar-field'), { name: 'a', level: 3, hp: 2, tac: '1' }, { name: 'b', level: 3, hp: 9, tac: '1' }); TL.ingame.boom(false, [], 5, null, 2); TL.tactician.boom = B;
      const mine = acts.filter(a => a[0] === 'tac:me').map(a => a[1]), d = TL.tactician.who(me.tac); o.fall = mine.join() === [d.hurt, d.death].join() ? true : mine.join() || 'nothing';
      const V2 = TL.arena.view(false), put = []; TL.ingame.tacticians({ act() {}, put: (id, x) => put.push([id, x.y]) }, V2, document.querySelector('.ig-home .ar-field'), null, null); s.hp = 0; s.phase = 'over'; TL.views.sim.render(); o.gone = !document.querySelector('.ig-home [data-tac=me]:not([style*="hidden"])'); s.hp = 80; s.phase = 'planning'; TL.views.sim.render(); }
    // R&B: a ribbon between Mel and Rell while both stand
    { const V = TL.arena.view(false), F = document.createElement('div'); F.className = 'ar-field'; F.style.cssText = 'position:fixed;left:0;top:0;width:1000px;height:600px'; document.body.append(F); const fx = TL.traitFx.battle(F, V, { units: [], link: [['m', 'r']] }), seen = () => { const n = F.querySelector('.fx-tie'); return !!n && !n.hidden && parseFloat(n.style.width) > 100; }; fx.frame({ u: [['m', 7, 3, 1, 0, 0, 1], ['r', 4, 1, 1, 0, 0, 1]] }); const a = seen(); fx.frame({ u: [['m', 7, 3, 1, 0, 0, 1], ['r', 4, 1, 0, 0, 0, 0]] }); o.tie = a && !seen(); F.remove(); }
    // A redraw keeps what is the same
    s.phase = 'planning'; s.gold = 50; s.items = ['b-f-sword', 'recurve-bow']; TL.views.sim.render(); const all0 = [...document.querySelectorAll('#view-sim *')]; TL.views.sim.render(); o.redrawn = all0.filter(n => !n.isConnected).length; const imgs = [...document.querySelectorAll('#view-sim img')], items = [...document.querySelectorAll('.hud-inv [data-item]')], hexes = [...document.querySelectorAll('#sBoard .hex')]; document.querySelector('[data-buy]')?.click(); o.kept = items.every(n => n.isConnected) && hexes.every(n => n.isConnected); o.lost = imgs.filter(n => !n.isConnected).length;
    const c = document.querySelector('.ig-count'); o.count = !c.hidden && c.classList.contains('free');
    return o;
  });
  const checks = [
    [`no projectile leaves for a champion that is already dead (${r.late} of ${r.shots})`, r.shots > 50 && r.late === 0],
    ['one gold the moment a fight against a player is won', r.won && r.winGold === 1 && r.goldNow >= 1],
    ['a locked shop stays for one round and then opens', r.kept === true && r.open],
    ['Rakan: both streaks are counted, a met one stays full', r.rakan.join(' ') === '2/4,0/3 0/4,1/3 4/4,2/3'], ['every unlock condition shows its count', !r.noCount.length && r.pcts],
    ['the portrait burns from five wins in a row', r.fire4 === 0 && r.fire5 >= 1],
    ['a trait turning on shows on each of its champions, once', r.still === 0 && r.on === 2 && r.once],
    ['every trait has an effect ' + r.allTraits.join(), r.allTraits.length === 0],
    ['an open trait window marks its champions', r.lit === 2 && r.unlit],
    ['a drag whose end was lost leaves no picture', r.held === 1 && r.ghost === 0],
    ['the chosen tactician is used; an unknown one is the River Sprite', r.mine && r.face && r.unknown],
    [`a redraw replaces nothing that is the same (${r.redrawn}); buying changes the card and the bench only (${r.lost} pictures)`, r.redrawn === 0 && r.kept && r.lost < 14],
    ['the loser falls with the hit that takes the last Health, once ' + r.fall, r.fall === true], ['R&B: Mel and Rell are tied while both stand', r.tie],
    ['the count on the field shines while places are free', r.count],
    ['no JS errors ' + (errs[0] || ''), !errs.length],
  ];
  checks.forEach(([n, ok]) => console.log(`  ${ok ? '✓' : '✗'} ${n}`)); const pass = checks.filter(c => c[1]).length; if (pass < checks.length) console.log(JSON.stringify(r)); console.log(`reactions: ${pass}/${checks.length}`); await b.close(); process.exit(pass === checks.length ? 0 : 1);
})().catch(e => { console.log('✗', e.message); process.exit(1); });
