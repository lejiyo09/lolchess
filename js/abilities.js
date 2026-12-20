/* Per-champion ability scripts for the battle engine (Set 19).

   Every NUMBER comes from the official ability text in data/champions.json: `n` is the index of the x/y/z number in the
   text (0 = first "AP 90/135/200" etc.) and its scaling words (AP / AD / AD AP / Armor MR) are read from the text too.
   Only the SHAPE of the ability (who is hit, order, durations written in the text) is scripted here, so a data update
   that changes numbers is picked up automatically. Plain numbers written in the text (durations, %, counts) are copied.
   Simplified (model): targeting shapes (line / cone / X → nearby hexes), "briefly" = 0.75 s. EDM upgrades and Heartsteel Bias
   are added on top in js/battle.js (postCast / teamExtras); quests and economy passives are handled in js/sim.js, Sett's "Health 49" hits use AD. Captivate (Classical) is scripted per champion.

   ops: dmg {n, sel, t: 'p'|'m'|'true', hits, split, spread, mult, pen, ramp, falloff} · shield {n, dur} · shieldAllies {n, k, dur, split}
        heal {n, missing} · hot {n, dur} (per second) · hpGain {n | flat} · stun {sel, dur} · as {pct | n, dur} (0 = rest of combat)
        dr {pct, dur} · amp {pct} · vamp {pct} · range {k, dur} · slow / weaken {sel, pct, dur} · shred / sunder / burn {sel, dur}
        dot {n, sel, dur, mult} · zone {n, sel, dur, split} (per second) · next {k, as, ops} (next k attacks replaced by ops)
        dash {to} · untarg {dur} · taunt {sel} · mana {n} · execute {n} · first {a, b} · alt {list} · every {k, a, b}
        delay {dur, ops} · hpCheck {above, a, b} · combo · replaceAtk · setEveryN · tickUp
   selections: tgt, adj (target + 1 hex), r2 / r3 (around target), others1 / others2 (around target, not target),
        self1 / self2 (around caster), near2..near7 (closest to caster), near2o / nearOther (closest to target),
        far / far3 / far4, top (most damage dealt), top2hp (highest Health), all, line / cone (= target + 1 hex) */
'use strict';
(function (TL) {
  const D = (n, sel = 'tgt', o = {}) => ({ op: 'dmg', n, sel, ...o });
  const S = {
    elise: { cast: [{ op: 'first', a: [{ op: 'hpGain', n: 0 }], b: [{ op: 'heal', n: 2 }] }, D(1, 'top'), { op: 'stun', sel: 'top', dur: 1.5 }] },
    gnar: { passive: { everyN: 3, ops: [D(0, 'tgt', { t: 'p' }), { op: 'as', pct: 9, dur: 0 }] } },
    katarina: { cast: [D(0, 'self1'), D(1), { op: 'capt', sel: 'self1', dur: 8 }, { op: 'capt', sel: 'tgt', dur: 8 }] },
    kayn: { cast: [{ op: 'dash' }, D(0, 'line', { t: 'p' })] },
    kennen: { passive: { flatRed: 0, tick: { every: 1, ops: [D(1, 'self1', { sub: true })] } } },
    kobuko: { cast: [{ op: 'hot', n: 0, dur: 8 }] },
    lillia: { cast: [{ op: 'heal', n: 0 }, D(1, 'adj'), { op: 'weaken', sel: 'adj', pct: 10, dur: 5 }] },
    neeko: { cast: [D(0, 'tgt', { hits: 3, apOnKill: 1 })] },
    olaf: { passive: { onAtkHeal: 0, revive: { asPct: 100, drainPct: 22 } } },
    sett: { cast: [{ op: 'heal', n: 0 }, { op: 'dmg', ad: 1, sel: 'tgt', t: 'p', hits: 2 }] },
    taric: { cast: [{ op: 'shield', n: 0, dur: 4 }, { op: 'shieldAllies', n: 0, k: 1, dur: 4 }] },
    varus: { cast: [D(0, 'tgt', { t: 'p' }), D(1, 'others1', { t: 'p' }), { op: 'slow', sel: 'adj', pct: 20, dur: 4 }] },
    yunara: { cast: [{ op: 'onhit', n: 0, t: 'p', dur: 0 }] },
    ziggs: { passive: { onhit: { n: 0, t: 'm' } }, cast: [D(1), D(2, 'others1')] },
    zoe: { cast: [D(0, 'far', { overkill: true })] },
    annie: { cast: [{ op: 'shield', n: 0, dur: 4 }, D(1, 'cone'), { op: 'burn', sel: 'cone', dur: 4 }] },
    ashe: { cast: [{ op: 'next', k: 6, as: 50, ops: [D(0, 'tgt', { t: 'p', hits: 3 })] }] },
    camille: { passive: { hookshot: [D(0, 'tgt', { t: 'p' })] }, cast: [D(1, 'cone', { t: 'p' })] },
    ezreal: { cast: [D(0, 'tgt', { t: 'p' }), D(1, 'others1', { t: 'p' })] },
    gragas: { cast: [{ op: 'hot', n: 0, dur: 5 }, { op: 'onhit', n: 1, t: 'm', dur: 5 }] },
    illaoi: { cast: [{ op: 'heal', n: 0 }, D(1, 'line')] },
    jax: { cast: [D(0, 'tgt', { lifesteal: 20 }), { op: 'as', pct: 15, dur: 0 }] },
    karthus: { cast: [D(0, 'tgt', { recast: 0.7 })] },
    lucian: { cast: [{ op: 'dash', to: 'kite' }, D(0, 'tgt', { t: 'p', hits: 2 })] },
    lulu: { cast: [{ op: 'alt', list: [[{ op: 'allyAs', n: 0, dur: 5 }], [{ op: 'allyHp', n: 2, dur: 5 }, { op: 'zone', n: 3, sel: 'allyAdj', dur: 5 }]] }] },
    lux: { cast: [D(0, 'tgt', { manaOnKill: 8 }), D(1, 'nearOther', { manaOnKill: 8 })] },
    nasus: { cast: [{ op: 'hot', n: 0, dur: 5 }, { op: 'zone', n: 2, sel: 'self2', dur: 5 }, { op: 'capt', sel: 'self2', dur: 5, lessHp: true }] },
    qiyana: { cast: [{ op: 'dash' }, { op: 'rand', list: [[D(0, 'tgt', { t: 'p', mult: 1.2 }), D(1, 'others1', { t: 'p', mult: 1.2 })], [D(0, 'tgt', { t: 'p', lifesteal: 20 }), D(1, 'others1', { t: 'p', lifesteal: 20 })], [D(0, 'tgt', { t: 'p' }), D(1, 'others1', { t: 'p' }), { op: 'mana', n: 10, flat: true }]] }] },
    'renata-glasc': { cast: [{ op: 'dot', n: 0, sel: 'tgt', dur: 15, mult: 2 }, { op: 'dot', n: 0, sel: 'near2o', dur: 15 }, { op: 'capt', sel: 'tgt', dur: 3, starDur: 6 }, { op: 'capt', sel: 'near2o', dur: 3, starDur: 6 }] },
    renekton: { cast: [{ op: 'first', a: [{ op: 'hpGain', n: 0 }], b: [] }, D(1, 'self1', { t: 'p' })] },
    samira: { passive: { captOnCrit: 7 }, cast: [D(0, 'tgt', { t: 'p', hits: 10 })] },
    seraphine: { cast: [D(0)] },
    'seraphine-rising-star': { cast: [D(0), D(1, 'near3', { hits: 6, spread: true })] },
    'seraphine-superstar': { cast: [D(0), D(1, 'near3', { hits: 6, spread: true }), D(2, 'all')] },
    tristana: { cast: [D(0, 'near2o', { t: 'p' }), D(1, 'tgt', { t: 'p' })] },
    amumu: { cast: [{ op: 'heal', n: 0 }, D(1, 'near4'), { op: 'stun', sel: 'near4', dur: 1.25 }] },
    bard: { cast: [D(0, 'line', { pierce: { falloff: 30, min: 25 } })] },
    braum: { cast: [{ op: 'shield', n: 0, dur: 4 }, D(1, 'self1'), { op: 'stun', sel: 'self1', dur: 1.5 }] },
    briar: { cast: [{ op: 'heal', n: 0 }, { op: 'dash', to: 'far3' }, D(1, 'adj', { t: 'p' }), { op: 'next', k: 3, as: 200, ops: [D(2, 'tgt', { t: 'p' })] }] },
    draven: { cast: [D(0, 'tgt', { t: 'p' }), { op: 'zone', n: 1, sel: 'adj', dur: 3, split: true, t: 'p' }] },
    ekko: { passive: { rewind: 35 }, cast: [{ op: 'heal', n: 0, rewind: true }, D(1)] },
    evelynn: { passive: { start: [{ op: 'dash' }, { op: 'untarg', dur: 15 }, { op: 'dr', pct: 50, dur: 15, ifAllies: 3 }] }, cast: [D(0, 'tgt', { pen: 35 }), D(1, 'others1', { pen: 35 })] },
    galio: { cast: [{ op: 'shield', n: 0, dur: 4 }, { op: 'stun', sel: 'top', dur: 1 }, D(1, 'top')] },
    'k-sante': { cast: [{ op: 'shield', n: 0, dur: 4 }, { op: 'stun', sel: 'adj', dur: 1.25 }, D(1, 'tgt', { t: 'p' }), { op: 'taunt', sel: 'self2' }] },
    'kai-sa': { passive: { everyN: 3, keepAttack: true, ops: [D(0, 'tgt', { t: 'p', hits: 3, sub: true })] }, cast: [{ op: 'as', pct: 15, dur: 0 }] },
    malzahar: { cast: [D(0), { op: 'shred', sel: 'adj', dur: 4 }, D(1, 'adj', { hits: 4 })] },
    senna: { cast: [{ op: 'markDet', mark: [D(0, 'tgt', { t: 'p' })], det: [D(1, 'tgt', { t: 'p' }), { op: 'amp', pct: 8 }] }] },
    swain: { cast: [{ op: 'first', a: [{ op: 'hpGain', n: 0 }, { op: 'zone', n: 1, sel: 'self1', dur: 0 }], b: [{ op: 'heal', n: 2 }, { op: 'zoneUp', n: 3 }] }] },
    syndra: { cast: [D(0), D(1, 'nearOther')] },
    tibbers: { passive: { at: [{ pct: 30, ops: [{ op: 'hpGain', flat: 300 }, { op: 'adp', pct: 100 }, { op: 'as', pct: 200, dur: 6, decay: true }] }] }, cast: [{ op: 'shield', n: 0, dur: 4 }] },
    viego: { cast: [D(0, 'tgt', { t: 'p', hits: 10 })] },
    ahri: { cast: [{ op: 'first', a: [D(0, 'tgt', { hitsFn: 'ahri' })], b: [D(1), D(0, 'r2', { hitsFn: 'ahri', spread: true })] }] },
    alistar: { cast: [{ op: 'heal', n: 0, missing: true }, D(1, 'r3'), { op: 'stun', sel: 'r3', dur: 1.5 }] },
    alune: { cast: [D(0), D(1, 'r2', { split: true })] },
    aurora: { cast: [D(0, 'top2hp4'), D(1, 'line')] },
    garen: { cast: [{ op: 'heal', n: 0 }, D(1, 'line', { t: 'p' }), { op: 'weaken', sel: 'line', pct: 10, dur: 4 }] },
    graves: { cast: [{ op: 'next', k: 2, as: 125, ops: [{ op: 'dash' }, D(0, 'tgt', { t: 'p', hits: 5, nextOnKill: 1 })] }] },
    jhin: { passive: { onhit: { n: 0, t: 'p' }, captOnHit: 4, everyN: 4, ops: [D(1, 'tgt', { t: 'p' })] } },
    jinx: { cast: [D(0, 'r2', { t: 'p', hitsFn: 'jinx', spread: true })] },
    kayle: { passive: { onhit: { n: 0, t: 'm' } }, cast: [{ op: 'as', pct: 80, dur: 4.5 }, { op: 'range', k: 8, dur: 4.5 }, { op: 'delay', dur: 4.5, ops: [D(1, 'r2'), D(2, 'tgt', { hitsFn: 'kayle' })] }] },
    leona: { cast: [{ op: 'shield', n: 0, dur: 4 }, D(1, 'self2', { hits: 7, spread: true, resist: 4 })] },
    locke: { passive: { onhit: { n: 0, t: 'm' } }, cast: [{ op: 'dash', to: 'far4' }, D(1, 'tgt', { hits: 3 }), D(2)] },
    mel: { cast: [D(0, 'near3', { hits: 30, spread: true })] },
    shyvana: { passive: { at: [{ pct: 70, ops: [{ op: 'hpGain', flat: 250 }, { op: 'as', pct: 150, dur: 0 }, { op: 'setEveryN', k: 3, ops: [D(0, 'adj', { sub: true })] }] }] }, cast: [{ op: 'shield', n: 1, dur: 4 }] },
    thresh: { passive: { captEvery: 6 }, cast: [{ op: 'heal', n: 0 }, D(1, 'near3'), { op: 'dr', pct: 15, dur: 3 }] },
    vayne: { passive: { tumble: { pct: 40 } }, cast: [{ op: 'tumble' }, { op: 'next', k: 3, as: 0, ops: [D(0, 'tgt', { t: 'p', pctHpTrue: 1.5 })] }] },
    wukong: { cast: [{ op: 'heal', n: 0 }, D(1, 'self2', { t: 'p', steal: 5 })] },
    xayah: { cast: [D(0, 'tgt', { t: 'p', hits: 30, resist: 1, resistType: 'armor' })] },
    yasuo: { cast: [{ op: 'every', k: 3, a: [{ op: 'stun', sel: 'tgt', dur: 1 }, D(1, 'tgt', { t: 'p' }), D(2, 'adj', { t: 'p' })], b: [{ op: 'dash' }, D(0, 'line', { t: 'p' })] }] },
    yone: { passive: { onhit: { n: 0, t: 'p' } }, cast: [D(1, 'adj3', { t: 'p', hits: 10 }), D(2, 'tgt', { t: 'p' })] },
    yorick: { cast: [{ op: 'heal', n: 0 }, { op: 'zone', n: 1, sel: 'self2', dur: 4 }, { op: 'delay', dur: 4, ops: [D(2, 'self2'), { op: 'slow', sel: 'self2', pct: 20, dur: 4 }] }] },
    yuumi: { cast: [D(0), { op: 'every', k: 5, a: [D(0, 'tgt', { mult: 2.25 }), D(0, 'near4', { mult: 2.25, split: true })], b: [] }] },
    zac: { cast: [{ op: 'dr', pct: 15, dur: 2 }, { op: 'heal', n: 0 }, { op: 'delay', dur: 2, ops: [{ op: 'dash' }, D(1, 'adj'), { op: 'stun', sel: 'adj', dur: 0.75 }] }] },
    'akali-k-da': { cast: [{ op: 'dash' }, D(0, 'line', { t: 'p' }), { op: 'every', k: 3, a: [D(1, 'line', { t: 'p' })], b: [] }] },
    'akali-true-damage': { cast: [{ op: 'dr', pct: 30, dur: 1 }, { op: 'untarg', dur: 1 }, D(0, 'tgt', { vsTank: 50 }), D(1, 'r2', { split: true })] },
    aphelios: { passive: { chakram: { every: 4, max: 15, n: 0 } }, cast: [D(1, 'near3', { t: 'p' }), D(2, 'adj', { t: 'p', hits: 3 }), { op: 'as', pct: 75, dur: 4 }] },
    'dr-mundo': { passive: { pumped: { hp: 3000, pct: 25, n: 0 } }, cast: [{ op: 'hot', n: 1, dur: 5, total: true }, { op: 'zone', n: 2, sel: 'self2', dur: 5 }] },
    gwen: { passive: { onhit: { n: 0, t: 'm' }, onhit2: { n: 1, t: 'm', sel: 'others1' } }, cast: [D(2, 'line'), D(3, 'line', { split: true })] },
    janna: { cast: [D(0, 'near3'), { op: 'every', k: 4, once: true, a: [{ op: 'dot', n: 1, sel: 'all', dur: 45 }], b: [] }] },
    'lee-sin': { cast: [{ op: 'combo', n0: 0, moves: [[D(1), D(1, 'others2', { mult: 0.4 })], [D(2), { op: 'stun', sel: 'tgt', dur: 1 }, D(2, 'others1', { mult: 0.5 })], [D(3, 'tgt', { markTrue: 4 })]] }] },
    'miss-fortune': { cast: [D(0, 'tgt', { t: 'p', bounce: { n: 12, falloff: 0.3, min: 0.2 } })] },
    mordekaiser: { cast: [{ op: 'dr', pct: 40, dur: 1 }, D(0, 'line'), { op: 'first', a: [{ op: 'vamp', pct: 20 }, { op: 'range', k: 1, dur: 0 }, { op: 'replaceAtk', ops: [D(1), D(2, 'others2')] }], b: [] }] },
    nidalee: { cast: [{ op: 'hpCheck', above: 75, a: [D(0, 'tgt', { hits: 4, ramp: 0.4 })], b: [{ op: 'heal', n: 1 }, D(2), D(3, 'adj')] }] },
    'nunu-and-willump': { passive: { manaRegen: 10, ball: { n: 0 } }, cast: [{ op: 'ballUp', pct: 30 }] }, // disco ball rolls into enemies (battle.js)
    pyke: { passive: { pyke: true }, cast: [D(1, 'tgt', { t: 'p' }), D(2, 'others2', { t: 'p' }), { op: 'execute', n: 3 }] },
    rell: { cast: [{ op: 'ifFlag', f: 'mounted', a: [D(2, 'tgt'), D(3, 'r2', { split: true })], b: [{ op: 'shield', n: 0, dur: 4 }, { op: 'zone', n: 1, sel: 'r2', dur: 4 }] }] }, // Beat Master: Metal Pony Club while mounted
    taliyah: { cast: [{ op: 'every', k: 3, a: [D(1, 'line'), D(2, 'line', { pctHp: true }), { op: 'stun', sel: 'line', dur: 0.75 }], b: [D(0, 'tgt', { hits: 3 })] }] },
    teemo: { passive: { onhitDot: { n: 0, dur: 15 } }, cast: [D(2, 'r3', { falloff: 20 }), { op: 'dot', n: 0, sel: 'r3', dur: 15 }] },
    'twisted-fate': { cast: [{ op: 'next', k: 5, as: 100, ops: [D(0), D(1, 'near2o')] }] },
    vi: { cast: [{ op: 'shield', n: 0, dur: 2 }, { op: 'shieldAllies', n: 1, k: 2, dur: 4 }, D(2, 'tgt', { t: 'p', hits: 5 }), D(3, 'others2', { t: 'p', hits: 5 })] },
    vladimir: { passive: { vamp: 30, captDebuffed: true }, cast: [D(0, 'near3'), { op: 'capt', sel: 'near3', dur: 3 }, { op: 'every', k: 5, a: [D(1, 'all', { falloff: 10 })], b: [] }] },
    zeri: { cast: [{ op: 'dash', to: 'kite' }, D(0, 'tgt', { t: 'p', hits: 6, pen: 35 })] },
    'baron-nashor': { passive: { unstoppable: true }, cast: [{ op: 'stun', sel: 'all', dur: 1 }, D(0, 'all', { t: 'p', split: true }), D(1, 'all', { split: true }), D(2, 'near3', { t: 'p', hits: 32, spread: true })] },
    rakan: { cast: [{ op: 'dash' }, D(0, 'adj', { hits: 8, spread: true }), { op: 'stun', sel: 'adj', dur: 0.75 }] },
    smeech: { passive: { castEvery: 4 }, cast: [{ op: 'shield', n: 0, dur: 3 }, D(1, 'self2', { t: 'p' }), D(2, 'tgt', { t: 'p', hits: 4, beats: 3 })] },
    sona: { passive: { noAttack: true, unstoppable: true, tick: { every: 3, ops: [{ op: 'mana', n: 0 }, D(1, 'near3', { sub: true }), { op: 'shieldAllies', n: 2, k: 2, dur: 3 }] } }, cast: [D(3, 'all', { split: true }), { op: 'stun', sel: 'all', dur: 2 }, { op: 'shieldAllies', n: 4, k: 9, dur: 5, split: true }] },
  };
  ['sona-heartsteel', 'sona-ionic-spark', 'sona-k-da', 'sona-pentakill', 'sona-true-damage'].forEach(id => { S[id] = S.sona; });
  TL.abilities = S;
})(window.TL);
