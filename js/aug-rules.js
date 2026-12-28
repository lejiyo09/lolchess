/* What the augments do that the reader of their texts (TL.augGrant, js/core.js) cannot express: rewards that come later or by chance, what happens inside a fight, and what grows with a game.
   The player and the AI opponents use the same rules; js/sim.js hands every rule a holder H (its own gold, units, items …) and tells it what has happened.
   Numbers and reward tables: the official texts and the tables of littlebuddybot.com / tftips.app for patch 19.2. "model" marks what nobody has published.

   R[id] = { parse(p)       corrects what the text reader made of it (p.grants, p.triggers, p.buffs, p.flags)
             take(H, a)     the moment it is chosen; a.v keeps what the rule remembers
             round, stage, combat({ win, pvp, T }), buy(unit, cost), orb, anvil(kind), star(champ, star), income(interest), levelup(level), chosen(item) …
             facts(H, a)    numbers a fight needs (taken from the state of the game just before it)
             buffs(v)       stat buffs out of those numbers
             board(H, a, units) changes the copy of the board that goes into the fight }
   C[id] = what it does during the fight, called by js/battle.js: start, second(sec), cast, fall (own unit), down (enemy), over (excess healing), struck, strike, harm, exec, spot, end */
'use strict';
(function (TL) {
  const pick = l => l[Math.floor(Math.random() * l.length)], roll = n => 1 + Math.floor(Math.random() * n), st = (l, s) => l[TL.clamp(s, 1, l.length) - 1];
  const odds = l => { let r = Math.random() * TL.sum(l.map(x => x[0])); for (const x of l) if ((r -= x[0]) < 0) return x[1]; return l[l.length - 1][1]; };
  const G = n => ({ k: 'gold', n }), XP = n => ({ k: 'xp', n }), IT = (id, n = 1) => ({ k: 'item', id, n }), CO = (type, n = 1) => ({ k: 'cons', type, n }), RR = n => ({ k: 'reroll', n }), CH = (id, n = 1, star = 1) => ({ k: 'champ', id, n, star });
  const RC = (cost, n = 1, star = 1, o = {}) => ({ k: 'randChamp', cost, n, star, tank: null, ...o }), COMP = (n = 1, o = {}) => ({ k: 'randComp', n, ...o }), DONE = (n = 1) => ({ k: 'randDone', n, from: null }), EMB = (n = 1) => ({ k: 'randEmblem', n }), RAD = (n = 1) => ({ k: 'randItem', pool: 'radiant', n }), ART = (n = 1) => ({ k: 'randItem', pool: 'artifact', n });
  const CROWN = 'tacticians-crown', CAPE = 'tacticians-cape', THIEF = 'thiefs-gloves', RTHIEF = 'radiant-thiefs-gloves';
  /* A pack of champions: "2c2" two 2-costs … written cost, * for each star above one, x how many */
  const pack = s => s.split(' ').map(w => { const m = w.match(/^(\d)(\**)(?:x(\d))?$/); return RC(+m[1], +(m[3] || 1), 1 + m[2].length); });
  const packs = l => odds(l.map(([p, s]) => [p, pack(s)]));
  const PACK = {
    'booster-pack': [[13.5, '3x3 1 2'], [13.5, '1x2 2x2 3 1*x2'], [13.5, '1x2 2x2 3x2'], [13.5, '1x3 3x2 1*x2'], [13.5, '1x2 3x2 2x2'], [13.5, '3 1 1*x2 2'], [16, '3 1 2*x2 2'], [1.5, '1 3*x2 2'], [1.5, '1x3 3 4 2']],
    'booster-pack-plus': [[11, '2x2 4x2 2*x2'], [11, '2 3x2 4 2*x2'], [11, '2 4 1*x4'], [11, '1 3x3 4x2'], [11, '2x2 4x2 1*x2'], [11, '2 3x2 4 2*x2'], [10, '2 3 4 1**'], [8, '1 2x2 4 3*x2'], [8, '2 3 4 3*x2'], [5, '2x3 4x3'], [3, '3x3 4 5']],
    'booster-pack-plus-plus': [[12, '3 5 2**'], [12, '1 2 5 3*x2'], [12, '5 1*x2 2* 3*x2'], [12, '4 5x2 2*x2'], [12, '4x4 5x2'], [12, '4x3 5 1* 2*x2'], [12, '1 3x2 5x2 1**'], [4, '5 3* 4*x2'], [4, '3 5 1**x2 2'], [4, '3x2 5x4'], [3, '3 5 2* 4*x2'], [1, '1 3x2 4 5*x2']],
    box2: [[13.5, '3x3 1'], [13.5, '2x2 3 1*x2'], [13.5, '1x2 2 3x2'], [13.5, '1 3x2 1*x2'], [13.5, '1x2 3x2 2x2'], [13.5, '1x2 1*x2 2'], [16, '3 1 2*x2'], [1.5, '1 3*x2'], [1.5, '1 3 4 2']],
    box3: [[11, '2 4x2 2*x2'], [11, '3x2 4 2*x2'], [11, '4 1*x4'], [11, '1x2 3x2 4x2'], [11, '2 4x2 1*x2'], [11, '3x2 4 2*x2'], [10, '3 4 1**'], [8, '1 2 4 3*x2'], [8, '3 4 3*x2'], [5, '2x2 4x3'], [3, '3x3 4 5']],
    box4: [[12, '5 2**'], [12, '1x2 2x2 5 3*x2'], [12, '5 1*x2 3*x2'], [12, '4 5x2 2*x2'], [12, '4x2 5x2 1x2'], [12, '4x2 5 1 2*x2'], [12, '1 5x2 1**'], [4, '5 3 4*x2'], [4, '3x2 5 1**'], [4, '5x4'], [3, '3 5 4*x2'], [1, '1 4 5*x2']],
  };
  const EGG = [[15, [G(88), IT(CROWN)]], [15, [IT(CROWN, 2), IT(THIEF), G(30)]], [15, [IT(CROWN), IT(RTHIEF), IT(THIEF), G(25)]], [15, [RAD(2), IT(CROWN), G(10)]], [10, [IT('infinity-force'), IT('zhonyas-paradox'), IT('the-indomitable'), CO('dup'), CO('remover', 2), G(25)]],
    [10, [DONE(), ART(), G(10), CO('remover'), IT(CROWN), RAD()]], [10, [IT(CROWN), CO('dup', 2), RC(5, 4), G(30)]], [10, [IT('infinity-edge'), IT('jeweled-gauntlet'), IT('strikers-flail'), IT(CROWN), IT('hand-of-justice'), IT('quicksilver'), CO('remover'), G(10)]]];
  const HUGE = (v, hp) => { v.huge = (v.huge || 0) + hp; }; // "Hugeify! Your team grows larger and gains Health."
  const three = () => { const d = [roll(6), roll(6), roll(6)]; return { d, sum: d[0] + d[1] + d[2], same: d[0] === d[1] && d[1] === d[2] }; };
  const say = (H, a, t) => H.log(`${TL.data.name(TL.data.aug(a.id))}: ${t}`);
  const hugeBuff = v => v.huge ? [{ cond: {}, fx: { hp: v.huge } }] : [];
  const none = p => { p.buffs = []; }, all = fx => [{ cond: {}, fx }];

  /* ---------- Pandora ---------- */
  const shuffleBench = H => { // items lying on the bench turn into others of their kind; Tactician's items, the Spatula and the Frying Pan stay as they are
    let n = 0; H.items.forEach((id, i) => { const x = H.reforged(id); if (x !== id) { H.items[i] = x; n++; } }); return n;
  };
  const PANDORA = { round(H, a) { if (shuffleBench(H)) say(H, a, '대기석 아이템이 무작위로 변경'); } };
  /* Champions on the board become others that cost one more */
  const upCost = (H, a) => { const l = H.board().map(u => { const c = TL.data.champ(u.champ), n = c && H.turn(u, Math.min(5, c.cost + 1)); return n && `${TL.data.name(c)}→${TL.data.name(n)}`; }).filter(Boolean); if (l.length) say(H, a, l.join(', ')); };

  /* ---------- counters that pay once a number is reached ---------- */
  const count = (what, goal, pay, max = 1) => ({ combat(H, a, x) { const v = a.v, was = v.n || 0; v.n = was + Math.round(what(x.T)); while ((v.paid || 0) < max && v.n >= (Array.isArray(goal) ? goal[v.paid || 0] : goal * ((v.paid || 0) + 1))) { v.paid = (v.paid || 0) + 1; H.give(pay(), '목표 달성'); } } });
  const hold = (id, g) => ({ take(H) { H.give([IT(id)]); }, ...g });
  const fielded = (H, trait) => new Set(H.board().filter(u => H.is(u, trait)).map(u => u.champ)).size;
  const emblems = H => TL.sum(H.board().map(u => (u.items || []).filter(i => TL.data.item(i)?.type === 'emblem').length));
  const bronze = H => H.traits().filter(t => t.active >= 0 && t.trait && t.trait.type !== 'unique' && t.style === 'bronze').length;
  const fromPan = i => ['spatula', 'frying-pan'].includes(i) || (TL.data.item(i)?.recipe || []).some(x => x === 'spatula' || x === 'frying-pan');

  /* ---------- quests of the Prismatic Tours: which champions they give ---------- */
  const tour = l => ({ parse(p) { p.grants = [...l.map(id => CH(id)), ...p.grants.filter(g => g.k !== 'traitChamps')]; } });

  const R = {
    'pandora-s-items': PANDORA, 'pandoras-items-ii': PANDORA, 'pandora-s-items-ii-plus': PANDORA, 'pandoras-items-ii-2': PANDORA, 'pandora-s-items-iii': PANDORA,
    'pandora-s-bench': { round(H, a) { const n = H.bench().slice(-3).filter(Boolean).map(u => { const c = TL.data.champ(u.champ), x = c && H.turn(u, c.cost); return x && `${TL.data.name(c)}→${TL.data.name(x)}`; }).filter(Boolean); if (n.length) say(H, a, n.join(', ')); } },
    'pandora-s-box': { take(H, a) { upCost(H, a); H.everyItem(H.reforged); H.give([{ k: 'randAug', tier: 'Gold' }, DONE()]); } },
    recombobulator: { take(H, a) { upCost(H, a); } },

    /* streaks and what a round is worth */
    'called-shot': { take(H) { H.streak = 4; } },
    'quick-streaks': {}, // twice the progress: resolvePvp / botResult in js/sim.js ask TL.augRules.streakStep
    'hedge-fund': { flags: { maxInterest: 10 } },
    'investment-strategy': { income(H, a, n) { if (n) { H.units().forEach(u => H.perm(u, { hp: 8 * n })); say(H, a, `아군 체력 +${8 * n}`); } } },
    'investment-strategy-ii': { flags: { moreInterest: 2 }, income(H, a, n) { if (n) { H.units().forEach(u => H.perm(u, { hp: 10 * n })); say(H, a, `아군 체력 +${10 * n}`); } } },
    'advanced-loan': { flags: { nextAugTierDown: true } }, 'advanced-loan-plus': { flags: { nextAugTierDown: true } },
    'birthday-present': { parse(p) { p.triggers = []; }, levelup(H, a, L) { H.give([...(L > 4 ? [RC(Math.min(5, L - 4), 1, 2)] : []), G(1)], '레벨 업'); } },
    'reroll-exe': { take(H) { R['reroll-exe'].stage(H); }, stage(H) { H.give([RR(2 + Math.floor((H.trk.hype || 0) / 250))], '스테이지 시작'); } },
    'pyramid-scheme': {
      take(H, a) { a.v.in = []; }, combat(H, a, x) { const o = x.pvp && x.foe; if (o == null || !x.pvp || a.v.in.includes(o)) return; a.v.in.push(o); H.rob(o, 1); H.give([G(1)], '동참'); },
      round(H, a) { const n = a.v.in.length + 1; H.give([G(n >= H.players() ? 10 : n)], `${n}명 참여`); } },
    'malicious-monetization': { take(H, a) { a.v.left = 2; }, combat(H, a) { if (a.v.left > 0) a.v.left--; } },
    'dance-party': {}, 'management-track': { goal: 35 }, 'management-track-2': { goal: 20 },
    warpath: { combat(H, a, x) { const v = a.v; if (v.done || !x.pvp || !x.win) return; v.n = (v.n || 0) + (x.hit || 0); if (v.n >= 80) { v.done = true; H.give([RC(5, 3), CO('doneAnvil', 2), RC(4, 1, 2)], '플레이어 피해 80 달성'); } } },
    pilfer: { combat(H, a, x) { const id = x.pvp && x.T?.aug?.pilfer, c = id && TL.data.champ(id); if (!c) return; H.give([CH(id)], '가장 먼저 처치한 챔피언'); const v = a.v; v.n = (v.n || 0) + c.cost; if (v.n >= 21 && !v.done) { v.done = true; H.give([IT(THIEF)], '21골드 달성'); } } },
    'high-rolling': { combat(H, a, x) { // a counter filled by Renegade kills; every time it is full, loot worth 1-7 gold
      const v = a.v, S = Math.min(5, Math.max(2, H.stage)) - 2, T = [[80, 20, 0, 0, 0], [30, 60, 5, 5, 0], [30, 48, 15, 5, 2], [20, 45, 25, 8, 2]][S]; v.goal ||= roll(6); v.n = v.n || 0;
      (x.T?.aug?.renegade || []).forEach(k => { v.n += k; if (v.n < v.goal) return; v.n = 0; v.goal = roll(12); const base = 1 + T.indexOf(odds(T.map((p, i) => [p, p]).filter(p => p[0]))), worth = (k > 1 ? base * k : base) + (v.rest || 0), w = Math.min(7, Math.floor(worth)); v.rest = k > 1 ? worth - Math.floor(worth) : v.rest || 0;
        H.give(w >= 7 ? odds([[78, (v.comp || 0) < 2 ? (v.comp = (v.comp || 0) + 1, [COMP()]) : [G(7)]], [11, [RC(5)]], [11, [G(7)]]]) : w >= 3 && Math.random() < .5 ? [RC(Math.min(5, w))] : [G(w)], '전리품'); }); } },
    'unearthed-treasure': { combat(H, a, x) { if (!x.pvp) return; const n = x.T?.aug?.beach || 0, s = Math.min(6, Math.max(2, H.stage)) - 2, silver = [.45, .4275, .405, .405, .36][s], blue = [0, .0225, .045, .045, .09][s]; let left = [0, 1, 2, 2, 2][s];
      for (let i = 0; i < n; i++) { const r = Math.random(); if (r < blue && left-- > 0) H.give(TREASURE.blue(s), '보물'); else if (r < blue + silver) H.give(TREASURE.silver(s), '보물'); } } },

    /* things that count up */
    'backup-bows': count(T => T?.aug?.attacks || 0, 1000, () => [IT('recurve-bow', 2)]), 'extra-buckles': count(T => TL.sum((T?.units || []).map(u => u.taken || 0)), 75000, () => [IT('giants-belt', 2)]),
    'carve-a-path': count(T => T?.physicalDamage || 0, 65000, () => [IT('b-f-sword', 2)]), 'flowing-tears': count(T => T?.manaSpent || 0, 7000, () => [IT('tear-of-the-goddess', 2)]), 'woven-magic': count(T => T?.manaSpent || 0, 2200, () => [COMP()], 3),
    'death-by-a-thousand-cuts': count(T => T?.swiftstrikerAttacks || 0, [250, 1000], () => [CO('doneAnvil'), G(7)], 2),
    'forever-burning-brighter': { combat(H, a, x) { a.v.n = (a.v.n || 0) + (x.T?.aug?.gifts || 0); }, buffs: v => [{ cond: { traits: ['Ionic Spark'] }, fx: { adap: 5 + Math.floor((v.n || 0) / 50) } }] },
    deathbringer: { combat(H, a, x) { a.v.n = (a.v.n || 0) + (x.T?.aug?.rock || 0); } },
    'early-learnings': { parse: none, combat(H, a, x) { if (x.pvp) a.v.n = (a.v.n || 0) + 1; }, buffs: v => [{ cond: {}, fx: { adap: 3 + (v.n || 0) } }, { cond: { cost: 1 }, fx: { adap: 3 + (v.n || 0) } }] },
    'champion-airdrop': { parse(p) { p.triggers = []; }, take(H, a) { Object.assign(a.v, { wait: 5, delay: 5, n: 3 }); }, round(H, a) { const v = a.v; if (--v.wait > 0) return; H.give([RC(2, v.n)], '공중 보급'); v.delay++; v.n++; v.wait = v.delay; } },
    'the-golden-egg': { take(H, a) { a.v.egg = 11; }, round: hatch, combat(H, a, x) { if (x.pvp && x.win) hatch(H, a); } },
    'call-to-chaos': { take(H, a) { const r = pick([[G(58)], [XP(64)], [RR(40)], [IT(THIEF, 3), CO('remover')], [CO('radiantChest'), G(8), CO('remover')], [CO('luckyChest', 3), CO('remover')], [COMP(6, { different: true })], [IT('spatula'), IT('frying-pan'), CO('compAnvil', 2)], 'egg']);
      if (r === 'egg') { a.v.egg = 11; say(H, a, '황금 알'); H.give([CO('doneAnvil')]); } else H.give(r, '무작위 보상'); }, round: hatch, combat(H, a, x) { if (x.pvp && x.win) hatch(H, a); } },
    expedition: { round(H, a) { const v = a.v; if (v.done) return; const u = H.bench()[8]; if (!u) return; const g = TL.data.champ(u.champ).cost * TL.engine.copies(u.star); v.n = (v.n || 0) + g; say(H, a, `${TL.data.name(TL.data.champ(u.champ))} 원정 (${Math.min(33, v.n)}/33)`); H.lose(u); if (v.n >= 33) { v.done = true; H.give([G(15), CO('compAnvil'), CO('masterwork')], '원정 완료'); } } },
    'star-of-the-show': { take(H, a) { a.v.c = H.last; }, round(H, a) { if (a.v.c && H.rid === '3-1') { H.give([CH(a.v.c, 6)], '3-1'); a.v.c = null; } } },
    replication: { take(H, a) { a.v.left = 2; if (!H.me) a.v.item = H.lastItem; }, chosen(H, a, id) { a.v.item ||= id; }, round(H, a) { const v = a.v; if (v.item && v.left-- > 0) H.give([IT(v.item)], '복제'); } },
    'trait-ladder': { take(H, a) { a.v.n = 2; }, combat(H, a, x) { const v = a.v; if (!x.pvp) return; const n = H.traits().filter(t => t.active >= 0 && t.trait && t.trait.type !== 'unique').length; if (n < v.n) return;
      const L = { 2: [G(1), CO('reforger')], 3: [G(3)], 4: [G(5)], 5: [COMP()], 6: Math.random() < .5 ? [G(7)] : [RC(3, 2)], 7: [CO('compAnvil'), G(2)], 8: Math.random() < .5714 ? [COMP(2, { different: true })] : [CO('doneAnvil')], 9: [RC(5, 2), G(10), CO('luckyChest')], 13: [G(15), CO('remover'), IT(RTHIEF), CO('dup')], 14: [CO('masterwork'), G(10)] }[v.n]; // 10-12 have not been published: they only count
      if (L) H.give(L, `특성 ${v.n}개`); v.n++; } },
    'pain-into-passion': { combat(H, a, x) { if (x.pvp && !x.win && H.tdSide === 'B') a.v.owe = 3; }, round(H, a) { if (a.v.owe) { H.give([G(a.v.owe)], '패배 보상'); a.v.owe = 0; } }, facts: (H, a) => ({ k: H.tdSide === 'B' ? 0 : Math.floor((H.trk.blingEarned || 0) / 30) }), buffs: v => v.k ? [{ cond: { traits: ['True Damage'] }, fx: { as: v.k, hp: 10 * v.k } }] : [] },
    'star-power': { star(H, a, champ, star) { if (star === 2 && H.is({ champ, items: [] }, 'K/DA')) H.give([{ k: 'traitChamps', trait: 'K/DA', n: 1 }], 'K/DA 2성'); } },
    'heart-of-steel': {}, 'gathering-storm': {},

    /* packs, dice and chests */
    'booster-pack': { parse(p) { p.grants = packs(PACK['booster-pack']); } }, 'booster-pack-plus': { parse(p) { p.grants = packs(PACK['booster-pack-plus']); } }, 'booster-pack-plus-plus': { parse(p) { p.grants = packs(PACK['booster-pack-plus-plus']); } },
    'booster-box': { take(H, a) { a.v.left = 2; H.give(packs(PACK['box' + TL.clamp(H.stage, 2, 4)]), '챔피언 팩'); }, stage(H, a) { if (a.v.left-- > 0) H.give(packs(PACK['box' + TL.clamp(H.stage, 2, 4)]), '챔피언 팩'); } },
    'slightly-magic-roll': { buffs: hugeBuff, take(H, a) { const n = roll(6); if (n === 5) HUGE(a.v, 160); H.give([null, [RR(6)], [G(10)], [G(3), RC(2, 1, 2)], [DONE(), CO('reforger')], [], [EMB()]][n], `주사위 ${n}`); if (n === 5) say(H, a, '주사위 5 → 거대화! 아군 체력 +160'); } },
    'magic-roll': { buffs: hugeBuff, take(H, a) { const { d, sum, same } = three(), t = `주사위 ${d.join('·')}`;
      if (d.join('') === '626') { a.v.egg = 11; H.give([G(5), RC(5, 2), IT(CROWN)], t + ' 비밀 보상'); say(H, a, '황금 알'); } else if (same) H.give(d[0] <= 3 ? [CO('lesser', 3), G(3 + roll(3))] : [IT(CAPE)], t);
      else if (sum <= 8) { HUGE(a.v, 250); say(H, a, t + ' → 거대화! 아군 체력 +250'); } else H.give(sum <= 11 ? [RC(1, 1, 2), RC(3, 1, 2), RC(2, 2, 2)] : sum <= 15 ? [COMP(2, { same: true }), CO('reforger')] : [IT('frying-pan'), COMP(2)], t); }, round: hatch, combat(H, a, x) { if (x.pvp && x.win) hatch(H, a); } },
    'expected-unexpectedness': { take(H, a) { a.v.left = 2; dice(H, a); }, stage(H, a) { if (a.v.left-- > 0) dice(H, a); } },
    'loaded-dice': { parse(p) { p.grants = [G(Math.max(roll(6), roll(6))), ...(Math.random() < .75 ? [G(1)] : [])]; } }, // luckier: the better of two throws (model)
    'bonus-gifts': { orb: gray }, 'bonus-gifts-plus': { orb: gray },
    'nesting-anvils': { anvil: nest(6) }, 'nesting-anvils-plus': { anvil: nest(8) },
    'forge-a-friend': { buy: forge }, 'construct-a-companion': { buy: forge },
    'duplicator-deal': { flags: { noThreeStar: true } }, 'component-buffet': { flags: { buffet: true } }, 'young-and-wild-and-free': { flags: { freeWalk: true } }, 'hard-bargain': { flags: { noPick: true } }, 'know-your-enemy': { flags: { seeNext: true } },
    'salvage-bin': { flags: { salvage: true } }, 'salvage-bin-plus': { flags: { salvage: true } },
    'good-fourtune': { take(H) { H.fortune(); } },
    'cooking-pot': { round(H, a) { const B = H.board(), xy = p => [p % 7 + (Math.floor(p / 7) & 1) / 2, Math.floor(p / 7) * .866], far = (u, v) => { const [a, b] = [xy(u.pos), xy(v.pos)]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }; B.filter(u => (u.items || []).some(fromPan)).forEach(u => { const v = B.filter(x => x !== u).sort((x, y) => far(u, x) - far(u, y))[0]; if (v) { H.perm(v, { hp: 70 }); say(H, a, `${TL.data.name(TL.data.champ(v.champ))} 체력 +70`); } }); } },
    'solo-leveling': { take(H, a) { a.v.left = 5; H.sizeOne(5); }, combat(H, a, x) { const v = a.v; if (!(v.left > 0)) return; const k = TL.sum((x.T?.units || []).map(u => u.kills || 0)); if (k) H.give([XP(k)], '처치'); if (!--v.left) { H.sizeOne(0); H.give([COMP(2)], '완료'); } } },
    dummify: { take(H, a) { const L = H.units(); a.v.hp = Math.round(.75 * TL.sum(L.map(u => (TL.data.champ(u.champ).stats?.hp || 500) * [1, 1, 1.8, 3.24, 5.8][u.star]))); a.v.st = H.stage; L.forEach(u => H.lose(u, true)); H.give([RC(2, 1, 2, { tank: 'non-tank' })]); say(H, a, `훈련 봇 체력 ${a.v.hp}`); }, facts: (H, a) => ({ size: (a.v.hp || 1500) + 1150 * Math.max(0, H.stage - (a.v.st || H.stage)) }) },
    'jeweled-lotus': {}, 'jeweled-lotus-ii': {},

    /* what a fight reads off the game */
    'bronze-for-life': { parse: none, facts: H => ({ k: bronze(H) }), buffs: v => all({ amp: 2.5 * (v.k || 0) }) }, 'bronze-for-life-ii': { parse: none, facts: H => ({ k: bronze(H) }), buffs: v => all({ amp: 2.5 * (v.k || 0), armor: 2.5 * (v.k || 0), mr: 2.5 * (v.k || 0) }) },
    'comeback-story': { parse: none, facts: H => ({ k: Math.max(0, 100 - H.hp) }), buffs: v => all({ hp: 4 * (v.k || 0), as: .4 * (v.k || 0) }) },
    flexible: { parse: none, facts: H => ({ k: emblems(H) }), buffs: v => all({ hp: 18 * (v.k || 0) }) }, 'sweet-treats': { parse: none, facts: H => ({ k: TL.sum(H.board().map(u => (u.items || []).length)) }), buffs: v => all({ hp: 16 * (v.k || 0) }) },
    fourcing: { take(H, a) { a.v.c = H.last; }, facts: (H, a) => ({ k: Math.max(0, ...H.board().filter(u => u.champ === a.v.c).map(u => (u.items || []).length)) }), buffs: v => all({ hp: 100 * (v.k || 0) }) },
    'we-stick-together': { parse(p) { p.grants = p.grants.filter(g => g.k !== 'randEmblem'); }, take(H, a) { const e = pick(TL.data.items().filter(i => i.type === 'emblem' && i.grantsTrait)); a.v.t = e.grantsTrait; H.give([IT(e.id)]); }, buffs: v => v.t ? [{ cond: { traits: [v.t] }, fx: { as: 25 } }] : [] },
    'light-up-the-sky': { facts: H => ({ k: fielded(H, 'Ionic Spark') }) },
    'clockwork-accelerator': { parse: none }, 'submit-to-the-pit': { parse: none }, 'fighter-flight': { parse: none }, 'fighter-flight-ii': { parse: none },
    'running-wild': { board(H, a, L) { L.filter(u => H.is(u, 'K/DA') && (u.items || []).length < 3).sort((x, y) => y.star * 10 + TL.data.champ(y.champ).cost - x.star * 10 - TL.data.champ(x.champ).cost).slice(0, 2).forEach(u => { const id = H.suited(u.champ).find(i => !u.items.includes(i)); if (id) u.items = [...u.items, id]; u.fx = { ...u.fx, extraHp: 30 }; }); } },
    'lucky-gloves': { board: ideal }, 'lucky-gloves-plus': { board: ideal },
    'heartsteel-prismatic-tour': tour(['kayn', 'sett', 'ezreal']), 'heartsteel-prismatic-tour-2': tour(['ezreal', 'sett', 'k-sante']), 'ionic-spark-prismatic-tour': tour(['yunara', 'elise', 'annie']), 'ionic-spark-prismatic-tour-2': tour(['annie', 'lux', 'briar']),
    'k-da-prismatic-tour': tour(['lillia', 'neeko', 'gragas']), 'k-da-prismatic-tour-2': tour(['lillia', 'neeko', 'gragas']), 'pentakill-prismatic-tour': tour(['olaf', 'gnar', 'karthus']), 'pentakill-prismatic-tour-2': tour(['olaf', 'gnar', 'viego']), 'true-damage-prismatic-tour': tour(['kennen', 'qiyana', 'ekko']),
  };
  ['management-track', 'management-track-2'].forEach(id => { const r = R[id]; r.combat = (H, a, x) => { const v = a.v; if (v.done) return; v.n = (v.n || 0) + (x.T?.mgrGold || 0) + (x.T?.aug?.spot || 0); if (v.n >= r.goal) { v.done = true; H.give([CH('dr-mundo'), IT('warmogs-armor')], `매니저 골드 ${r.goal}`); } }; });
  const HERO = { 'bite-marks': 'elise', 'hes-electric': 'kennen', 'dancin-n-prancin': 'lillia', 'axe-crescendo': 'olaf', 'punch-line': 'sett', 'tibbers-i-cant-see-the-stage': 'annie', 'lifeguard-on-duty': 'renekton' };
  for (const [id, champ] of Object.entries(HERO)) R[id] = { board(H, a, L) { const u = L.filter(x => x.champ === champ).sort((x, y) => y.star - x.star || (y.items || []).length - (x.items || []).length)[0]; if (u) u.fx = { ...u.fx, hero: true, ...(champ === 'kennen' ? { heroKills: a.v.n || 0 } : {}) }; }, ...(champ === 'kennen' ? { combat(H, a, x) { const u = (x.T?.units || []).filter(y => y.champ === champ).sort((y, z) => z.star - y.star)[0]; if (u) a.v.n = (a.v.n || 0) + (u.kills || 0); } } : {}), ...(champ === 'annie' ? { take(H) { H.unlock('tibbers'); } } : {}) };

  function hatch(H, a) { const v = a.v; if (!(v.egg > 0)) return; if (--v.egg > 0) return; H.give(odds(EGG), '황금 알 부화'); }
  function gray(H, a) { const v = a.v; if (Math.random() < .35 || (v.miss || 0) >= 3) { v.miss = 0; H.give([CO('grayOrb')], '추가 구슬'); } else v.miss = (v.miss || 0) + 1; }
  function nest(g) { return (H, a, kind) => { const v = a.v; if (!v.s && kind === 'artifact') { v.s = 1; H.give([CO('compAnvil')], '모루 속 모루'); } else if (v.s === 1 && kind === 'component') { v.s = 2; H.give([G(g)], '모루 속 골드'); } }; }
  function forge(H, a, u, cost) { if (a.v.done || cost !== 1) return; a.v.done = true; H.makeStar(u, 3); say(H, a, `${TL.data.name(TL.data.champ(u.champ))} 3성`); }
  function ideal(H, a, L) { L.filter(u => (u.items || []).some(i => i === THIEF || i === RTHIEF)).forEach(u => { u.fx = { ...u.fx, ideal: H.suited(u.champ).slice(0, 2) }; }); }
  function dice(H, a) {
    const { d, sum, same } = three(), s = TL.clamp(H.stage, 2, 4) - 2, row = [[[G(9)], [G(15)], [G(18)]], [[RC(4, 2)], [CO('lesser', 2), G(5)], [RC(5, 2), G(3)]], [[CO('compAnvil', 2), CO('reforger', 3)], [CO('doneAnvil'), G(3)], [CO('luckyChest'), G(5)]], [[CO('artAnvil')], [COMP(3)], [COMP(2), DONE()]], [[IT(CROWN)], [EMB(2)], [RC(5, 3), CO('dup')]]];
    H.give(row[same ? 4 : sum <= 8 ? 0 : sum <= 11 ? 1 : sum <= 15 ? 2 : 3][s], `주사위 ${d.join('·')}`);
  }
  const TREASURE = {
    silver: s => odds([[[75, [G(1)]], [10, [CH('taric')]], [10, [CH('zoe')]], [5, [CO('tiny')]]], [[65, [G(1)]], [10, [CH('ashe')]], [10, [CH('renekton')]], [10, [G(2)]], [5, [CO('lesser')]]], [[50, [G(1)]], [20, [G(2)]], [15, [RC(2)]], [5, [CH('syndra')]], [5, [CO('lesser')]], [5, [RC(3)]]],
      [[40, [G(2)]], [20, [G(1)]], [15, [RC(3)]], [10, [CH('graves')]], [10, [RC(4)]], [5, [CO('lesser')]]], [[50, [G(2)]], [15, [G(3)]], [10, [CH('graves')]], [10, [G(1)]], [10, [RC(4)]], [5, [CO('lesser')]]]][s]),
    blue: s => odds([null, [[1, [COMP()]]], [[40, [COMP()]], [40, [CH('graves')]], [20, [RC(4)]]], [[44, [COMP()]], [17, [CO('compAnvil')]], [17, [RC(5)]], [11, [CO('dup')]], [11, [G(5)]]], [[40, [CO('compAnvil')]], [20, [COMP()]], [20, [RC(5)]], [20, [G(8)]]]][s] || [[1, [COMP()]]]),
  };

  /* ---------- during the fight ---------- */
  const has = (X, S, id) => X.champs(S).filter(u => X.nIt(u, id)), own = (X, S, t) => X.champs(S).filter(u => u.isT(t)), best = (X, S, id) => X.champs(S).filter(u => u.champ === id).sort((a, b) => b.star - a.star || b.items.length - a.items.length)[0];
  const mem = (X, S, id) => (((X.SIDE[S].$ ||= {})[id]) ||= {}), store = (X, S) => (X.stats[S].aug ||= {}), up = (X, u, f) => { X.addFx(u, f); X.setAs(u); X.setAd(u); };
  const raw = (u, id) => u.items.filter(i => i === id).length, DUMMY = '훈련 봇';
  /* A Training Dummy: it stands where the player has put it, does not strike, and draws the enemies on itself */
  const dummy = (X, S, id, hp, o = {}) => { const at = X.spotOf(S, 'dummy', id) || { r: S === 'P' ? 4 : 3, c: 3 }, u = X.summon(S, { name: DUMMY, hp, ad: 0, as: .5, armor: 40, mr: 40, range: 1, cost: 1, ...o.m }, at, { stand: true, noAttack: true, dummy: true, ...o.x }); return u; };
  const blessing = max => ({ over(X, S, p, u, n) { if (!u.champ) return; const s = u.blest; if (s && u.shields.includes(s)) s.v = Math.min(max, s.v + n); else u.shields.push(u.blest = { v: Math.min(max, n), v0: max, until: 999, decay: 0 }); } });
  const electro = l => ({ struck(X, S, p, u) { if (!u.champ || X.t < (u.ecAt || 0)) { u.ecN = (u.ecN || 0) + 1; return; } if ((u.ecN = (u.ecN || 0) + 1) < 4) return; u.ecN = 0; u.ecAt = X.t + 1; X.foes(u).filter(v => X.dist(u, v) <= 1).forEach(v => X.hit(u, v, st(l, X.opts.stage || 2), 'magic', false, true)); } });
  const flight = n => ({ start(X, S) { X.champs(S).filter(u => /^(Fighter|Assassin)$/.test(u.role)).forEach(u => { u.flight = n; u.quick = 1; up(X, u, { as: n }); }); }, second(X, S) { X.champs(S).forEach(u => { if (!u.flight) return; const low = X.hpPct(u) < .5; if (low === !!u.flightLow) return; u.flightLow = low; u.quick = low ? 2 : 1; up(X, u, { as: low ? n : -n }); }); } });
  const at = (sec, f) => ({ second(X, S, p, s) { if (s === sec) X.units(S).forEach(u => up(X, u, f)); } }), start = f => ({ start(X, S, p) { X.champs(S).forEach(u => { const g = f(u, X, S, p); if (g) up(X, u, g); }); } });
  const heartsteel = (k, who) => ({ start(X, S) { const t = X.SIDE[S].tf.find(x => x.id === 'heartsteel'), L = own(X, S, 'Heartsteel'); if (!t?.team || new Set(L.map(u => u.champ)).size > (who === 'few' ? 3 : 99)) return; L.filter(u => who === 'few' || u.bias).forEach(u => { const f = {}; for (const i in t.team) f[i] = t.team[i] * k; up(X, u, { ...f, ad: f.adp }); }); } });
  const track = { spot(X, S, p, u) { if (Math.random() < .5) { const q = store(X, S); q.spot = (q.spot || 0) + 1; X.coin(u, 1); } } };

  const C = {
    'celestial-blessing': blessing(200), 'celestial-blessing-ii': blessing(400), 'celestial-blessing-iii': blessing(1000),
    electrocharge: electro([25, 40, 60, 80]), 'electrocharge-ii': electro([55, 55, 85, 110]), 'fighter-flight': flight(10), 'fighter-flight-ii': flight(18),
    'clockwork-accelerator': { second(X, S, p, s) { if (s % 3 === 0) X.units(S).forEach(u => up(X, u, { as: 12 })); } }, 'cry-me-a-river': at(12, { manaRegen: 2 }), espresso: at(12, { as: 20 }),
    'baron-s-lair': { second(X, S, p, s) { if (s >= 8) X.units(S).forEach(u => up(X, u, { adap: 4 })); } },
    'plot-armor': { second(X, S) { X.units(S).forEach(u => { if (!u.plot && X.hpPct(u) < .5) { u.plot = true; up(X, u, { armor: 30, mr: 30 }); } }); } },
    'submit-to-the-pit': { second(X, S) { X.units(S).forEach(u => { if (u.r >= 2 && u.r <= 5) up(X, u, { adap: 2.5 }); }); } },
    'light-up-the-sky': { second(X, S, p, s) { const by = own(X, S, 'Ionic Spark')[0] || X.champs(S)[0]; if (s % 3 || !by) return; X.foes(by).slice().sort((a, b) => b.hp - a.hp).slice(0, 3).forEach(v => X.hit(by, v, v.maxHp * (5 + (p.v?.k || 0)) / 100, 'magic', true, true)); } },
    'our-hearts-aligned': { cast(X, S, p, u, spent) { if (!u.champ || !u.isT('Ionic Spark')) return; const m = mem(X, S, 'oha'); m.n = (m.n || 0) + (spent || 0); while (m.n >= 650) { m.n -= 650; own(X, S, 'Ionic Spark').forEach(x => X.addShield(x, x.maxHp * .1, 6)); } } },
    'heart-of-steel': { second(X, S, p, s) { if (s % 10 === 0) has(X, S, 'steadfast-heart').forEach(u => X.gain(u, { hp: 18 })); } },
    'promised-protection': start((u, X) => { if (!X.nIt(u, 'protectors-vow')) return; u.manaMult = (u.manaMult || 1) + .15; return { hp: 175 }; }),
    'seraphim-s-staff': { start(X, S) { C['seraphim-s-staff'].second(X, S); }, second(X, S) { has(X, S, 'archangels-staff').forEach(u => { if (!u.seraph && u.ap >= 110) { u.seraph = true; u.manaRegen += 2; } }); } },
    'solo-plate': start((u, X, S) => X.nIt(u, 'gargoyle-stoneplate') && X.champs(S).filter(v => v.r === u.r).length === 1 ? { hpPct: 17 } : null),
    'spirit-of-redemption': { second(X, S, p, s) { if (s % 5 === 0) has(X, S, 'spirit-visage').forEach(u => X.allies(u).filter(v => X.dist(u, v) <= 1).forEach(v => X.heal(v, (v.maxHp - v.hp) * .08))); } },
    'the-golden-dragon': start((u, X) => X.nIt(u, 'moguls-mail') ? { hp: 600, dr: 15 } : null), 'u-r-f': start(u => { const n = u.items.filter(fromPan).length; return n ? { as: 20 * n, manaRegen: 3 * n } : null; }),
    'belt-overflow': start(u => { const n = raw(u, 'giants-belt'); return n ? { hp: 85 * n } : null; }), 'sword-overflow': start(u => { const n = raw(u, 'b-f-sword'); return n ? { as: 4 * n } : null; }), 'wand-overflow': start(u => { const n = raw(u, 'needlessly-large-rod'); return n ? { as: 5 * n } : null; }),
    'deadlier-blades': { down(X, S, p, v, src, L) { if (v.champ) L.forEach(u => { const n = raw(u, 'deathblade'); if (n) X.gain(u, { ad: n }); }); } },
    'deadlier-caps': { start(X, S) { X.champs(S).forEach(u => { u.manaRegen += raw(u, 'rabadons-deathcap'); }); }, down(X, S, p, v, src, L) { if (v.champ) L.forEach(u => { const n = raw(u, 'rabadons-deathcap'); if (n) X.gain(u, { ap: n }); }); } },
    '100-chance-of-slay': { start(X, S) { const m = mem(X, S, 'slay'); m.k = best(X, S, 'kai-sa'); m.e = best(X, S, 'evelynn'); }, strike(X, S, p, u) { const m = mem(X, S, 'slay'); if (u !== m.k) return; [m.k, m.e].forEach(x => { if (x?.alive) x.crit = Math.min(100, x.crit + 3); }); },
      harm(X, S, p, u, v) { const m = mem(X, S, 'slay'); if (u !== m.e || u.crit < 100 || !v.alive || X.hpPct(v) >= .12) return; X.executed(v); v.revive = null; v.hp = 0; X.kill(v, u); } },
    deathbringer: { start(X, S, p) { const i = X.units(S).find(u => u.idol), k = Math.floor((p.v?.n || 0) / 2); if (i && k) up(X, i, { hp: 15 * k, adap: 2 * k }); }, down(X, S, p, v, src, L) { if (!v.champ) return; const q = store(X, S), n = L.filter(u => u.idol || u.champ && u.isT('Rock')).length, was = (p.v?.n || 0) + (q.rock || 0); if (!n) return; q.rock = (q.rock || 0) + n; const k = Math.floor((was + n) / 2) - Math.floor(was / 2), i = X.units(S).find(u => u.idol); if (i && k) up(X, i, { hp: 15 * k, adap: 2 * k }); } },
    'immortalized-in-theater': { fall(X, S, p, u) { const m = mem(X, S, 'statues'); if (u.statue) { X.foes(u).filter(v => X.dist(u, v) <= 1).forEach(v => X.captivate(u, v, 4)); return; } if (!u.champ || u.clone || (m.n = (m.n || 0) + 1) > 3) return; const h = { r: u.r, c: u.c }; X.later(.1, u, () => X.summon(S, { name: '조각상', hp: Math.round(u.maxHp * .4) /* model */, ad: 0, as: .5, armor: 40, mr: 40, range: 1, cost: 1 }, h, { stand: true, noAttack: true, statue: true, face: u.champ })); } },
    'big-solo': heartsteel(1.5, 'bias'), 'small-squad': heartsteel(1.4, 'few'),
    'dig-on-this': { start(X, S) { const t = X.SIDE[S].tf.find(x => x.id === 'jazz'); if (t) own(X, S, 'Jazz').forEach(u => { const k = 2.2 * (1 + (t.special?.jazzChampionBonus || 0)); up(X, u, { hpPct: (t.team?.hpPct || 0) * k, amp: (t.team?.amp || 0) * k }); }); } },
    'jeweled-lotus': start(u => u.items.some(i => /infinity-edge|jeweled-gauntlet/.test(i)) ? { critDmg: 10 } : null), 'jeweled-lotus-ii': start(u => u.items.some(i => /infinity-edge|jeweled-gauntlet/.test(i)) ? { critDmg: 10 } : null),
    'know-your-enemy': { start(X, S) { const on = s => X.SIDE[s].tf.filter(t => t.trait?.type !== 'unique').map(t => t.id), b = on(X.foe(S)); if (on(S).some(i => b.includes(i))) X.champs(S).forEach(u => up(X, u, { amp: 7 })); } },
    'malicious-monetization': { down(X, S, p, v) { if (v.champ && !v.clone && (p.v?.left ?? 2) > 0) X.coin(v, 2, null, S); } },
    pilfer: { down(X, S, p, v) { const q = store(X, S); if (v.champ && !v.clone) q.pilfer ||= v.champ; } },
    'high-rolling': { down(X, S, p, v, src) { if (v.champ && src?.champ && src.isT('Renegade')) (store(X, S).renegade ||= []).push(Math.random() * 100 < src.crit ? src.critDmg / 100 : 1); } },
    'gathering-storm': { exec(X, S) { own(X, S, 'Pentakill').forEach(u => X.gain(u, { hp: 6 })); } },
    'dance-party': { end(X, S, p, win) { if (!win || X.opts.pve) return; const L = X.champs(S), k = 5 + 15 * new Set(L.filter(u => u.isT('Choreographer')).map(u => u.champ)).size; L.forEach(u => { if (Math.random() * 100 < k) X.coin(u, 1); }); } },
    'management-track': track, 'management-track-2': track, 'stakeholder-management': { start: hexes }, 'stakeholder-management-plus': { start: hexes },
    'unearthed-treasure': { start(X, S) { const I = X.SIDE[S].inst; if (I) store(X, S).beach = new Set(own(X, S, 'Beach Pop').filter(u => I.some(h => X.dist(u, h) <= 1)).map(u => u.champ)).size; } },
    'backup-bows': { strike(X, S, p, u) { if (u.champ) { const q = store(X, S); q.attacks = (q.attacks || 0) + 1; } } },
    'solo-leveling': { start(X, S, p) { if (!(p.v?.left > 0)) return; const u = X.champs(S)[0]; if (u) { up(X, u, { hp: 525, adap: 50, crit: 10, amp: 30, dr: 80, vamp: 20 }); u.baseAs *= 1.5; X.setAs(u); } } },
    /* Training Dummies. How much Health a plain one has is not published for this set: data/game-rules.json trainingDummyHp (model); the others by stage */
    'sacrificial-dummy': { start(X, S, p) { const u = dummy(X, S, 'sacrificial-dummy', st([550, 550, 750, 1000, 1500, 2000], X.opts.stage || 2), { x: { drBase0: 60, shield: true } }); if (u) X.SIDE[S].dummy = u; } },
    'the-tower': { start(X, S) { dummy(X, S, 'the-tower', st([450, 450, 700, 1250, 1600], X.opts.stage || 2), { x: { tower: true } }); }, second(X, S, p, s) { const u = s % 4 === 0 && X.units(S).find(x => x.tower); if (u) X.foes(u).slice().sort((a, b) => X.dist(u, a) - X.dist(u, b)).slice(0, 3).forEach(v => { X.fx('zap', u, { to: v.id, ids: [v.id] }); X.hit(u, v, v.maxHp * .05, 'true', true, true); }); } },
    'pi-ata': { start(X, S) { dummy(X, S, 'pi-ata', (TL.data.rules().trainingDummyHp || 650) + 450 + st([0, 0, 100, 100, 200, 200, 300], X.opts.stage || 2), { x: { items: ['giants-belt', 'giants-belt', 'giants-belt'] } }); }, second(X, S) { X.SIDE[S].units.filter(u => u.dummy).forEach(paid); function paid(u) { while (u.taken >= 700 * ((u.paid || 0) + 1)) { u.paid = (u.paid || 0) + 1; X.coin(u, 1); } } }, end(X, S) { C['pi-ata'].second(X, S); } },
    'armor-stand': { start(X, S) { const L = TL.shuffle(['warmogs-armor', 'bramble-vest', 'dragons-claw', 'gargoyle-stoneplate', 'sunfire-cape', 'evenshroud', 'steadfast-heart'].filter(i => TL.data.item(i))).slice(0, 2), f = L.map(X.itemFx), sum = k => TL.sum(f.map(x => x[k] || 0)); dummy(X, S, 'armor-stand', ((TL.data.rules().trainingDummyHp || 650) + sum('hp')) * (1 + sum('hpPct') / 100), { m: { armor: 40 + sum('armor'), mr: 40 + sum('mr') }, x: { items: [THIEF, ...L] } }); } },
    dummify: { start(X, S, p) { dummy(X, S, 'dummify', p.v?.size || 1500); } },
  };
  /* ---------- Hero Augments: another ability for the strongest copy (numbers: its text in data/champions.json heroVariant) ----------
     mana: only where the usual ability has none (Kennen, Olaf), and Olaf's and Annie's range: not published → model */
  const heroes = {
    elise: { lock: 1, cast(X, u, T, k = 1) { if (!T?.alive) return; X.fx('hit', u, { ids: [T.id] }); X.hit(u, T, X.nv(u, 0) * k * (T.role === 'Tank' ? 1.4 : 1), 'magic', true); if (T.alive || !u.alive) return;
      const n = X.foes(u).filter(v => X.dist(u, v) <= 4).sort((a, b) => a.hp - b.hp)[0]; if (!n) return; u.untarg = X.t + .6; u.castLock = Math.max(u.castLock || 0, .7); X.later(.6, u, () => { if (!u.alive || !n.alive) return; X.place(u, X.freeHex(h => X.dist(h, n) <= 1, h => X.dist(h, u)), 'dash'); u.target = n; heroes.elise.cast(X, u, n, .7); }); } },
    kennen: { mana: [0, 60], lock: .9, cast(X, u) { const far = X.foes(u).filter(v => X.dist(u, v) <= 3).sort((a, b) => X.dist(u, b) - X.dist(u, a))[0]; if (far && X.dist(u, far) > 1) X.place(u, X.freeHex(h => X.dist(h, far) <= 1, h => X.dist(h, u)), 'dash'); const L = X.foes(u).filter(v => X.dist(u, v) <= 1); L.forEach(v => X.hit(u, v, X.nv(u, 0), 'magic', true));
      X.later(.4, u, () => { if (!u.alive) return; const n = (u.fx.heroKills || 0) + (u.kills || 0); L.filter(v => v.alive).forEach(v => { X.fx('zap', u, { to: v.id, ids: [v.id] }); X.hit(u, v, X.nv(u, 1), 'magic', true); if (n && v.alive) X.hit(u, v, 2 * n, 'true', true, true); }); }); } },
    lillia: { lock: .7, start(X, u) { u.vamp += 18; }, cast(X, u) { const dust = v => v.dust || 0, F = X.foes(u); if (!F.length) return; const h = X.freeHex(h => X.dist(h, u) <= 3 && F.some(v => X.dist(h, v) <= 1), h => TL.sum(F.filter(v => X.dist(h, v) <= 1).map(v => dust(v) - 1.5))); if (h) X.place(u, h, 'dash'); X.fx('swirl', u, {});
      X.foes(u).filter(v => X.dist(u, v) <= 1).forEach(v => { v.dust = dust(v) + 1; X.exec(u, [{ op: 'dmg', n: 0, sel: 'tgt' }, { op: 'dot', n: 1, sel: 'tgt', dur: 16 }], v); }); } },
    olaf: { mana: [0, 40], range: 4, lock: .3, cast(X, u, T) { X.exec(u, [{ op: 'next', k: 2 + u.st.casts, ops: [{ op: 'dmg', n: 0, sel: 'tgt', t: 'p' }] }], T); } },
    sett: { lock: .6, cast(X, u, T) { if (!T?.alive) return; const up = T.role === 'Tank' && X.SIDE[u.side].tf.some(t => t.id === 'heartsteel') ? 45 : 0; if (up) { u.adp += up; X.setAd(u); } X.fx('hit', u, { ids: [T.id] }); X.hit(u, T, X.nv(u, 0), 'physical', true); fly(T, 0); if (up) { u.adp -= up; X.setAd(u); }
      function fly(v, deep) { if (v.alive) { if (X.hpPct(v) >= .14) return; X.executed(v); v.revive = null; v.hp = 0; X.kill(v, u); } else if (deep) return; const xy = h => [h.c + (h.r & 1) / 2, h.r * .866], a = xy(u), b = xy(v), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
        X.foes(u).filter(w => w !== v).forEach(w => { const c = xy(w), x = c[0] - b[0], y = c[1] - b[1], on = x * d[0] + y * d[1]; if (on <= 0 || Math.abs(x * d[1] - y * d[0]) > .5) return; X.hit(u, w, X.nv(u, 1), 'physical', true); if (deep < 6 && w.alive && X.hpPct(w) < .14) fly(w, deep + 1); }); } } },
    annie: { range: 4, lock: .5, start(X, u, S) { const b = best(X, S, 'tibbers'); if (!b) return; u.ride = b; u.invuln = u.untarg = 999; X.place(u, X.freeHex(h => X.dist(h, b) <= 1, h => X.dist(h, u)), 'dash'); }, second(X, u) { const b = u.ride; if (!b) return; if (!b.alive) return heroes.annie.off(X, u); up(X, u, { ap: 4 }); if (X.dist(u, b) > 1) X.place(u, X.freeHex(h => X.dist(h, b) <= 1, h => X.dist(h, u)), 'dash'); },
      off(X, u) { u.ride = null; u.invuln = u.untarg = 0; const F = X.foes(u); X.place(u, X.freeHex(h => X.dist(h, u) <= 3, h => -Math.min(9, ...F.map(v => X.dist(h, v)))), 'dash'); }, fall(X, u, dead) { if (u.ride === dead) heroes.annie.off(X, u); },
      cast(X, u, T) { if (!T?.alive) return; const L = X.foes(u).filter(v => v !== T && X.dist(v, T) <= 2).sort((a, b) => X.dist(a, T) - X.dist(b, T)).slice(0, 2); X.fx('hit', u, { ids: [T.id, ...L.map(v => v.id)] }); X.hit(u, T, X.nv(u, 0), 'magic', true); L.forEach(v => X.hit(u, v, X.nv(u, 1), 'magic', true)); } },
    renekton: { lock: 1.1, start(X, u) { u.stand = u.sun = true; }, second(X, u) { if (u.sun) up(X, u, { ad: 9 }); }, struck(X, u, v) { if (!u.sun || !v.alive || X.hpPct(v) >= .6) return; u.sun = u.stand = false; X.addShield(v, X.nv(u, 0), 6); const n = X.foes(u).sort((a, b) => X.dist(a, v) - X.dist(b, v))[0]; if (!n) return; X.place(u, X.freeHex(h => X.dist(h, n) <= 1, h => X.dist(h, v)), 'dash'); u.target = n;
      X.foes(u).filter(w => X.dist(u, w) <= 3).forEach(w => X.hit(u, w, X.nv(u, 1), 'physical', true)); }, ops: [{ op: 'times', k: 6, gap: .16, ops: [{ op: 'dmg', n: 2, sel: 'tgt', t: 'p' }] }] },
  };
  Object.entries(HERO).forEach(([id, champ]) => { const h = heroes[champ], of = (X, S) => X.champs(S).find(u => u.champ === champ && u.fx.hero); C[id] = {
    start(X, S) { const u = of(X, S); if (u) h.start?.(X, u, S); }, second(X, S) { const u = of(X, S); if (u) h.second?.(X, u); }, fall(X, S, p, v) { const u = of(X, S); if (u) h.fall?.(X, u, v); }, struck(X, S, p, v) { const u = of(X, S); if (u) h.struck?.(X, u, v); } }; });
  /* Two more hexes for the Manager. Which ones the game adds is not published: the two next to it (model). Managers on a hex: 10% maximum Health, and half as much again of what the hex gives */
  function hexes(X, S) { const sd = X.SIDE[S], h = sd.spotAt; if (!h) return; const row = S === 'P' ? -1 : 1, more = [{ r: h.r, c: h.c + (S === 'P' ? -1 : 1) }, { r: h.r + row, c: h.c }], L = X.champs(S); sd.spots2 = more; sd.more = [sd.spot, ...more.map(q => L.find(u => u.r === q.r && u.c === q.c))].filter(Boolean); sd.more.forEach(u => { if (u.isT('Manager')) { u.mgrPlus = 1.5; up(X, u, { hpPct: 10 }); } }); }
  const DUMMIES = { 'sacrificial-dummy': 1, 'the-tower': 1, 'pi-ata': 1, 'armor-stand': 1, dummify: 1 };
  Object.keys(DUMMIES).forEach(id => { R[id] ||= {}; });

  /* The sentences the text reader cannot turn into numbers and a rule in this file, battle.js or sim.js carries out. Only these are taken
     off the "not applied" list: a sentence that is new or reworded in the data stays on it and is reported. */
  const HANDLED = {
    "100-chance-of-slay": ["When your strongest Kai'Sa attacks, she and your strongest Evelynn gain 3% Critical Strike Chance."],
    "armed-and-generous": ["Your Gunblades' ally heal is now granted to a second target at 75% effectiveness."],
    "armor-stand": ["Gain a Training Dummy with a Thief's Gloves."],
    "baron-s-lair": ["After 8 seconds of combat, your team gains 4% bonus Attack Damage and Ability Power every second for the rest of combat."],
    "belt-overflow": ["Your Giant's Belts grant +85 bonus Health."],
    "big-solo": ["Your Heartsteel Biases gain 150% more of all active Heartsteel bonuses."],
    "bonus-gifts": ["Whenever you open a loot orb, you have a 35% chance to gain a gray loot orb."],
    "bonus-gifts-plus": ["Whenever you open a loot orb, you have a 35% chance to gain a gray loot orb."],
    "booster-box": ["Now and at the start of the next 2 stages, gain a pack of champions."],
    "bundle-o-shrooms-gold": ["Mushrooms have a small chance to be HUGE and grant double loot."],
    "bundle-o-shrooms-ii": ["Mushrooms have a small chance to be HUGE and grant double loot."],
    "call-to-chaos": ["Gain a powerful and random reward."],
    "cheat-code": ["The first time you perform that exact sequence of actions, gain a reward."],
    "cheat-code-ii": ["The first time you perform that exact sequence of actions, gain a reward."],
    "cheat-code-iii": ["The first time you perform that exact sequence of actions, gain a reward."],
    "cloning": ["If you have fewer than 3 unique champions, you may instead gain gold."],
    "component-buffet": ["Whenever you would get a component, gain a component anvil instead."],
    "cooking-pot": ["At the start of each round, all allies holding a Frying Pan or Spatula item grant the nearest champion 70 permanent Health."],
    "cursed-crown": ["Gain +2 max team size, but you take double player damage when you lose a player combat."],
    "dancin-n-prancin": ["Your strongest Lillia becomes a Magic Fighter that prances around the board and deals stacking magic damage over time."],
    "deadlier-blades": ["Deathblades permanently gain 1% Attack Damage whenever their holders score a takedown."],
    "deadlier-caps": ["Rabadon's Deathcaps grant 1 Mana Regen and permanently gain 1% Ability Power whenever their holders score a takedown."],
    "deathbringer": ["Every 2 takedowns by Rock champions or the Infernal Idol permanently grants him 15 Health and 2% Attack Damage and Ability Power."],
    "dig-on-this": ["Your Jazz champions gain 220% increased Health and Damage Amp from the Jazz trait."],
    "dummify": ["Gain a Training Dummy with 75% of their combined health.", "The dummy gains 1150 Health per stage.", "Gain a random non-tank 2-star 2 cost champion."],
    "electrocharge": ["Every 4 attacks an ally takes, they deal 25-80 (based on current Stage) magic damage to nearby enemies (1 second cooldown)."],
    "electrocharge-ii": ["Every 4 attacks an ally takes, they deal 55-110 (based on current Stage) magic damage to nearby enemies (1 second cooldown)."],
    "expected-unexpectedness": ["Gain various rewards based on their total."],
    "expedition": ["After losing 33 gold of champions in this way, gain a powerful reward."],
    "forever-burning-brighter": ["Your Ionic Spark champions gain 5% Attack Damage and Ability Power, increased permanently by 1% for every 50 gifts given by fans."],
    "fourcing": ["For each item equipped to that champion, your team gains 120 health."],
    "gathering-storm": ["Your Pentakill champions gain 6 Health permanently every time the Pentakill trait executes an enemy."],
    "heart-of-steel": ["Every 10 seconds of combat its holder survives, Steadfast Heart gains additional 18 permanent max Health."],
    "heartsteel-prismatic-tour": ["the Heartsteel Prismatic Quest", "Have Heartsteel allies deal damage, block damage, and heal health with 7 Heartsteel active!"],
    "heartsteel-prismatic-tour-2": ["the Heartsteel Prismatic Quest", "Have Heartsteel allies deal damage, block damage, and heal health with 7 Heartsteel active!"],
    "investment-strategy": ["Your champions gain 8 permanent max health per interest you earn."],
    "investment-strategy-ii": ["Your champions gain 10 permanent max health per interest you earn."],
    "ionic-spark-prismatic-tour": ["the Ionic Spark Prismatic Quest"],
    "ionic-spark-prismatic-tour-2": ["the Ionic Spark Prismatic Quest"],
    "jeweled-lotus": ["Additional Precision grants 10% Critical Strike Damage."],
    "jeweled-lotus-ii": ["Additional Precision grants 10% Critical Strike Damage."],
    "k-da-prismatic-tour": ["the K/DA Prismatic Quest"],
    "k-da-prismatic-tour-2": ["the K/DA Prismatic Quest"],
    "magic-roll": ["Gain rewards based on their total."],
    "management-track": ["When champions gain bonuses from Manager there is a 50% chance to gain 1 gold.", "After collecting 35 gold from the Manager trait, gain a Dr."],
    "management-track-2": ["When champions gain bonuses from Manager there is a 50% chance to gain 1 gold.", "After collecting 20 gold from the Manager trait, gain a Dr."],
    "nesting-anvils": ["After you open it, gain a Component Anvil.", "After you open that, gain 6 gold."],
    "nesting-anvils-plus": ["After you open it, gain a Component Anvil.", "After you open that, gain 8 gold."],
    "our-hearts-aligned": ["Every time Ionic Spark champions collectively spend 650 Mana, they all gain a 10% max Health Shield for 6 seconds."],
    "pain-into-passion": ["On the A-Side, True Damage champions gain 1% Attack Speed and 10 Health for every 30 Bling collected.", "On the B-Side, gain 3 Gold in the following planning phase after losing combat."],
    "pandora-s-box": ["Then reforge all of your items, gain a random gold augment, and gain a random completed item."],
    "pentakill-prismatic-tour": ["the Pentakill Prismatic Quest"],
    "pentakill-prismatic-tour-2": ["the Pentakill Prismatic Quest"],
    "pi-ata": ["Gain a Training Dummy with 3 Giant's Belts."],
    "pilfer": ["Each round, gain a 1-star copy of the first champion you killed last combat.", "The first time you gain 21 gold worth of champions in this way, gain a Thief's Gloves."],
    "promised-protection": ["Protector's Vow grants its holder 15% additional Mana from all sources and 175 max Health."],
    "pyramid-scheme": ["Round Start: Gain 1 gold per player in the Scheme, or 10 gold if all players are in the Scheme"],
    "quick-streaks": ["You gain twice as much progress towards win and loss streaks."],
    "replication": ["For the next 2 rounds, gain a copy of that component."],
    "reroll-exe": ["At the start of every stage, including this one, gain 2 free rerolls, plus 1 for every 250 Hyperpop Hype you have."],
    "retribution": ["Additional Precision grants 10% Critical Strike Damage."],
    "sacrificial-dummy": ["Gain a Training Dummy with 60% Durability."],
    "seraphim-s-staff": ["Archangel's Staff grants 2 additional Mana Regen if its holder has 110% or more Ability Power."],
    "slightly-magic-roll": ["Gain rewards based on the number rolled."],
    "solo-leveling": ["Gain 1 XP for every kill they get.", "Afterwards, gain 2 item components."],
    "solo-plate": ["Allies holding Gargoyle Stoneplate gain 17% max Health if they start combat alone in their row."],
    "spirit-of-redemption": ["Every 5 seconds, Spirit Visage heals allies within 1 hex for 8% of their missing Health."],
    "stakeholder-management": ["Gain 2 additional Manager hexes.", "Managers placed in Manager hexes gain 10% max Health and an additional 50% of hex bonuses."],
    "stakeholder-management-plus": ["Gain 2 additional Manager hexes.", "Managers placed in Manager hexes gain 10% max Health and an additional 50% of hex bonuses."],
    "star-of-the-show": ["On Stage 3-1, gain 6 more copies of that champion."],
    "star-power": ["When you 2-star a K/DA champion, gain a free K/DA champion."],
    "sword-overflow": ["Your BF Swords grant +4% Attack Speed."],
    "the-golden-dragon": ["Champions holding Mogul's Mail take up +1 team slot but gain 600 Health and 15% Durability."],
    "the-golden-egg": ["Gain a golden egg that hatches in 11 rounds for a huge amount of loot."],
    "the-tower": ["Gain a giant Training Dummy."],
    "tibbers-i-cant-see-the-stage": ["unlock Tibbers"],
    "trait-ladder": ["After fielding 2 non-unique traits in a player combat, gain a reward."],
    "true-damage-prismatic-tour": ["the True Damage Prismatic Quest"],
    "u-r-f": ["Spatula and Frying Pan items gain 20% Attack Speed and 3 Mana Regen."],
    "wand-overflow": ["Your Needlessly Large Rods grant +5% Attack Speed."],
    "warpath": ["After dealing 80 player damage, gain a chest of high cost champions and items."],
    "we-stick-together": ["Allies with that trait gain 25% Attack Speed."],
  };
  const texts = {};
  TL.augRules = {
    rules: R, combat: C, heroes, HERO, DUMMIES,
    /* → what the text reader finds, put right */
    parse(a) { const p = TL.clone(TL.augGrant.parse(a)), r = a && R[a.id]; p.grants ||= []; p.triggers ||= []; p.buffs ||= []; r?.parse?.(p); if (r?.flags) p.flags = { ...(p.flags || {}), ...r.flags }; const done = HANDLED[a?.id] || []; p.skipped = (p.skipped || []).filter(x => !done.includes(x.trim())); return p; },
    known: id => !!(R[id] || C[id]),
    solo: a => !['family-heirlooms', 'partners-united-iii'].includes(a.id), // the two of them need a partner (Double Up)
    bots: a => !['solo-leveling', 'dummify', 'hard-bargain', 'young-and-wild-and-free', 'know-your-enemy', 'component-buffet', 'time-skip', 'good-fourtune', 'no-scout-no-pivot', 'cheat-code', 'cheat-code-ii', 'cheat-code-iii', 'expedition', 'pandora-s-bench'].includes(a.id), // they ask for decisions the AI cannot make
    streakStep: l => (l || []).some(a => a.id === 'quick-streaks') ? 2 : 1,
    fire(on, H, list, ...x) { (list || []).slice().forEach(a => { const f = R[a.id]?.[on]; if (!f) return; a.v ||= {}; const h = Object.create(H, { a: { value: a } }); if (on !== 'take' && a.at === H.rid && ['round', 'stage'].includes(on)) return; f(h, a, ...x); }); },
    facts(a, H) { const f = R[a.id]?.facts; return { ...(a.v || {}), ...(f && H ? f(H, a) : {}) }; },
    buffs(a, v) { return [...((texts[a.id] ||= this.parse(a)).buffs || []), ...(R[a.id]?.buffs?.(v || {}) || [])]; },
  };
})(window.TL);
