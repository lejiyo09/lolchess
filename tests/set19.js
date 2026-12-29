// Set 19 unique mechanics added in v2.12: summons (Infernal Idol, ghouls, Rakan clones), K/DA 4-star, Collab, contracts,
// instruments, 8-Bit prizes, Indie, Gu Feng scrolls, Bias, Illbeats mixer, 7-cost unlocks / Baron slots.
// Usage: node tests/set19.js
require('./still');
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.waitForTimeout(600);
  const r = await p.evaluate(() => {
    const POS = [3, 2, 4, 1, 5, 10, 9, 11, 8, 12]; const o = {};
    const mk = (ids, star = 2, fx) => ids.map((id, k) => ({ champ: id, star, items: [], pos: POS[k], fx: fx ? fx(id) : undefined }));
    const of = t => TL.data.champs().filter(c => c.traits.includes(t) && c.cost <= 5).map(c => c.id).slice(0, 7);
    const E = mk(['katarina', 'nasus', 'kobuko', 'ziggs', 'garen', 'gwen', 'janna']);
    const run = (A, opts = {}) => TL.battle.seeded(3, () => TL.battle.run(A, E, { pLevel: 8, eLevel: 8, ...opts }));
    const rock = run(mk(of('Rock'))); o.idol = rock.units.some(u => u.summon && u.side === 'P' && u.name === '지옥의 우상');
    o.idolHidden = (() => { const id = rock.units.find(u => u.summon).id; return rock.frames[0].u.some(x => x[0] === id); })();
    const pk = run(mk(of('Pentakill'))); o.ghouls = pk.stats.P.ghouls;
    o.clones = run(mk(['rakan', 'lulu'])).units.filter(u => u.clone && u.side === 'P').length;
    o.kda4 = run(mk(of('K/DA'), 3)).units.filter(u => u.side === 'P').every(u => u.star === 4);
    o.inspire = run(mk(['garen', 'janna', 'gwen']), { collab: ['garen', 'janna', 'gwen'] }).stats.P.inspire;
    const hp = id => (r => r.units.find(u => u.champ === id && u.side === 'P').maxHp);
    o.permHp = hp('dr-mundo')(run(mk(['dr-mundo'], 2, () => ({ permHp: 500 })))) - hp('dr-mundo')(run(mk(['dr-mundo'])));
    o.synthNoHp = TL.battle.teamTraitFx(mk(of('Synthwave')), 8).every(t => !t.member.hpPct);
    // simulator
    TL.state.sim = null; TL.views.sim._api.newGame({ combatMode: 'battle', scenario: { stage: 4, round: 2, hp: 90, gold: 60, level: 8, xp: 0, streak: 0 }, encounter: 'random' }); TL.go('sim');
    const s = TL.state.sim; o.collabSet = (s.collab || []).length;
    s.board = [{ id: 'm', champ: 'dr-mundo', star: 2, items: [], pos: 3 }, { id: 'g', champ: 'garen', star: 2, items: [], pos: 4 }];
    TL.views.sim._api.startPlanning(); o.contract = s.cons.contract === 1;
    s.board.push({ id: 'z', champ: 'malzahar', star: 2, items: [], pos: 5 }); s.trk.instruments = [1, 2, 3, 4, 5]; s.trk.malzDmg = 60000; TL.views.sim.render(); o.baron = !!s.unlocked['baron-nashor'];
    s.board.push({ id: 'b', champ: 'baron-nashor', star: 1, items: [], pos: 10 }); TL.views.sim.render(); o.baronSlots = TL.views.sim._api.usedTeamSlots(s.board) - s.board.length === 1;
    s.board = [{ id: 'mf', champ: 'miss-fortune', star: 2, items: [], pos: 3 }]; s.trk.score8 = 49990; const g0 = s.gold;
    s.phase = 'planning'; s.stage = 4; s.round = 2; TL.views.sim._api.fight(); TL.views.sim._api.finishBattle(); o.prize8 = s.trk.prizes8 >= 1;
    s.board = [{ id: 's', champ: 'seraphine', star: 2, items: [], pos: 3 }, { id: 'a', champ: 'garen', star: 2, items: [], pos: 4 }]; s.bench = Array(9).fill(null);
    s.bench[0] = { id: 'x1', champ: 'garen', star: 2, items: [] }; s.bench[1] = { id: 'x2', champ: 'garen', star: 2, items: [] }; TL.views.sim._api.merge(); o.risingStar = s.board.some(u => u.champ === 'seraphine-rising-star');
    // bot difficulty: default 'max' (training handicap), 'normal' = no bonus
    // Consumables are dragged onto the champion, as in the game
    const drag = (a, b) => { const A = document.querySelector(a), B = document.querySelector(b); if (!A || !B) return false; const d = new DataTransfer(), r = B.getBoundingClientRect(), at = { bubbles: true, cancelable: true, dataTransfer: d, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }; A.dispatchEvent(new DragEvent('dragstart', at)); B.dispatchEvent(new DragEvent('dragover', at)); B.dispatchEvent(new DragEvent('drop', at)); return true; };
    s.board = [{ id: 'rm', champ: 'miss-fortune', star: 2, items: ['b-f-sword'], pos: 3 }]; s.bench = Array(9).fill(null);
    s.cons.remover = 1; s.cons.bias = 0; TL.views.sim.render();
    const removerArmed = drag('[data-cons="remover"]', '#sBoard [data-uid="rm"]');
    o.removerUse = removerArmed && s.cons.remover === 0 && s.board[0].items.length === 0 && s.items.includes('b-f-sword');
    // Heartsteel 3 must grant one bias selector, and applying it must empower the chosen unit.
    s.board = [
      { id: 'hs1', champ: 'kayn', star: 2, items: [], pos: 3 },
      { id: 'hs2', champ: 'sett', star: 2, items: [], pos: 4 },
      { id: 'hs3', champ: 'ezreal', star: 2, items: [], pos: 5 }
    ];
    s.cons.remover = 0; TL.views.sim.render();
    o.biasAvailable = s.cons.bias === 1 && !!document.querySelector('[data-cons="bias"]');
    drag('[data-cons="bias"]', '#sBoard [data-uid="hs1"]');
    o.biasUse = o.biasAvailable && s.board.find(u => u.id === 'hs1')?.bias === true;
    TL.state.sim = null; TL.views.sim._api.newGame({ combatMode: 'battle', encounter: 'random' }); o.diffDefault = TL.state.sim.botDiff;
    TL.state.sim = null; TL.views.sim._api.newGame({ combatMode: 'battle', encounter: 'random', botDiff: 'normal' }); o.diffNormal = TL.state.sim.botDiff;
    o.noErr = true; return o;
  });
  const checks = [['Infernal Idol summoned', r.idol], ['Pentakill ghouls', r.ghouls >= 1], ['Boy Band clones', r.clones === 2], ['K/DA GIRLS → 4-star', r.kda4],
    ['Collab inspiration', r.inspire >= 1], ["Mundo permanent Health", Math.round(r.permHp) === 500], ['Synthwave threshold not a flat HP bonus', r.synthNoHp], ['Collab set per game', r.collabSet > 0],
    ['Record Contract granted', r.contract], ['Remover works when Heartsteel is inactive', r.removerUse], ['3 Heartsteel grants and applies Bias', r.biasAvailable && r.biasUse], ['Baron unlock (5 instruments + 60000)', r.baron], ['Baron takes 2 slots', r.baronSlots], ['8-Bit prize at 50,000', r.prize8], ['Indie Rising Star on 3-star', r.risingStar], ['bot difficulty default max / normal selectable', r.diffDefault === 'max' && r.diffNormal === 'normal'], ['no JS errors', !errs.length]];
  let ok = 0; checks.forEach(([n, v]) => { console.log((v ? '  ✓ ' : '  ✗ ') + n); if (v) ok++; }); if (errs.length) console.log(errs);
  console.log(`set19: ${ok}/${checks.length}`); await b.close(); process.exit(ok === checks.length ? 0 : 1);
})();
