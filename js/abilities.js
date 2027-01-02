/* Per-champion ability scripts for the battle engine (Set 19).

   Every NUMBER comes from the official ability text in data/champions.json: `n` is the index of the x/y/z number in the
   text (0 = first "AP 90/135/200" etc.) and its scaling words (AP / AD / AD AP / Armor MR) are read from the text too.
   Only the SHAPE of the ability (who is hit, order, durations written in the text) is scripted here, so a data update
   that changes numbers is picked up automatically. Plain numbers written in the text (durations, %, counts) are copied.
   Shapes are real: a line, cone, X or row hits the enemies standing in it; projectiles take time to arrive; strikes land one after another.
   Model (no published value): widths, flight speeds, cast times and "briefly" = 0.75 s. EDM upgrades and Heartsteel Bias
   are added on top in js/battle.js (postCast / teamExtras); quests and economy passives are handled in js/sim.js, Sett's "Health 49" hits use AD. Captivate (Classical) is scripted per champion.

   ops: dmg {n, sel, t: 'p'|'m'|'true', hits, split, spread, mult, pen, ramp, falloff} · shield {n, dur} · shieldAllies {n, k, dur, split}
        heal {n, missing} · hot {n, dur} (per second) · hpGain {n | flat} · stun {sel, dur} · as {pct | n, dur} (0 = rest of combat)
        dr {pct, dur} · amp {pct} · vamp {pct} · range {k, dur} · slow / weaken {sel, pct, dur} · shred / sunder / burn {sel, dur}
        dot {n, sel, dur, mult} · zone {n, sel, dur, split} (per second) · next {k, as, ops} (next k attacks replaced by ops)
        dash {to} · untarg {dur} · taunt {sel} · mana {n} · execute {n} · first {a, b} · alt {list} · every {k, a, b}
        delay {dur, ops} · hpCheck {above, a, b} · combo · replaceAtk · setEveryN · tickUp
        shot {ops, sel, k, gap, spd, wait, spread} projectiles · times {k, gap, ops, wait, ramp} · rays / burst (bullets in a fan / all round, `wait` seconds later) · aim {best, fresh}
        through (run along the line) · hover / home / back (blink) · pull / push · drain · discs · paint · refund · hop (the missile goes on to another enemy) · fx {k, sel, d} (picture only)
   selections: lineN / lineNwW (N hexes long, half width W; …O without the target), coneN, semiO, row, xO, firstFar / firstTop (first enemy on the way), tgt, adj (target + 1 hex), r2 / r3 (around target), others1 / others2 (around target, not target),
        self1 / self2 (around caster), near2..near7 (closest to caster), near2o / nearOther / other0, other1 (closest to target),
        far / far3 / far4, top (most damage dealt), all, line2hp / lineRest (2 highest Health on the line / the others) */
'use strict';
(function (TL) {
  const D = (n, sel = 'tgt', o = {}) => ({ op: 'dmg', n, sel, ...o });
  const VORTEX = { op: 'zone', n: 1, dur: 3, split: true, t: 'p', at: 'tgt', rad: 1, go: true }; // go: whoever it turned under has died: the record itself travels on to the next enemy
  // Helpers. shot: projectiles that fly to their enemy (k of them, `gap` seconds apart); times: strikes one after another; at: something that happens a moment later
  const shot = (ops, o = {}) => ({ op: 'shot', ops, ...o }), times = (k, gap, ops, o = {}) => ({ op: 'times', k, gap, ops, ...o }), at = (dur, ops, free) => ({ op: 'delay', dur, ops, free });
  const by = (...s) => ({ s }); // counts and durations of one, two and three stars, from the client's data of 19.2 (js/battle.js takes the one of the champion's star)
  const P = { t: 'p' }, heal = n => ({ op: 'heal', n }), shield = (n, dur = 4) => ({ op: 'shield', n, dur }), stun = (sel, dur, up) => ({ op: 'stun', sel, dur, up }), dash = to => ({ op: 'dash', to }), capt = (sel, dur, o = {}) => ({ op: 'capt', sel, dur, ...o });
  // chan: a channel on one target, it breaks off the moment that target dies
  // lock: seconds the champion is busy casting (default 0.5; the client's own cast clips) · hush: no mana for so long · held: no mana while what the cast gave goes on
  const S = {
    elise: { lock: 1.1, cast: [{ op: 'first', a: [{ op: 'fx', k: 'change' }, at(0.35, [{ op: 'form', calm: true }, { op: 'hpGain', n: 0 }], true), at(1, [shot([D(1), stun('tgt', 1.5)], { sel: 'firstTop', fly: 0.45 })])], b: [heal(2), at(0.4, [shot([D(1), stun('tgt', 1.5)], { sel: 'firstTop', fly: 0.45 })])] }] },
    gnar: { passive: { everyN: 3, ops: [shot([D(0, 'tgt', P)], { spd: 10 }), { op: 'as', pct: 9, dur: 0 }] } },
    katarina: { lock: 1.38, cast: [D(0, 'self1'), capt('self1', 8), at(1, [D(1), capt('tgt', 8)])] },
    kayn: { lock: 1, cast: [D(0, 'line2', P), { op: 'through', len: 2 }] },
    kennen: { passive: { flatRed: 0, tick: { every: 1, ops: [D(1, 'self1', { sub: true }), { op: 'fx', k: 'zap', sel: 'self1' }] } } },
    kobuko: { lock: 0.95, held: 8, cast: [{ op: 'hot', n: 0, dur: 8 }] },
    lillia: { lock: 1.35, cast: [heal(0), at(0.34, [{ op: 'fx', k: 'swirl' }]), at(0.79, [D(1, 'adj'), { op: 'weaken', sel: 'adj', pct: 10, dur: 5 }])] },
    neeko: { lock: 0.8, cast: [{ op: 'fx', k: 'fans' }, shot([D(0, 'tgt', { apOnKill: 1 })], { k: 3, gap: 0.13, spd: 14, wait: 0.3 })] },
    olaf: { passive: { onAtkHeal: 0, revive: { asPct: 100, drainPct: 22 } } },
    sett: { lock: 2.2, passive: { hpMult: 30 }, cast: [heal(0), times(2, 0.5, [D(1, 'tgt', { t: 'p', ofHp: 7 })], { wait: 0.78 })] }, // "Health 49" = 7% of his 700 Health
    taric: { lock: 0.75, held: { s: 4, shield: true }, cast: [shield(0), { op: 'shieldAllies', n: 0, k: 1, dur: 4, close: true }] },
    varus: { lock: 1, cast: [{ op: 'fx', k: 'rain', sel: 'adj' }, at(0.43, [D(0, 'tgt', P), D(1, 'others1', { t: 'p', fx: 0 }), { op: 'slow', sel: 'adj', pct: 20, dur: 4 }], true)] },
    yunara: { cast: [{ op: 'fx', k: 'notes' }, { op: 'onhit', n: 0, t: 'p', dur: 0 }] },
    ziggs: { lock: 0.78, passive: { onhit: { n: 0, t: 'm' } }, cast: [shot([D(2, 'others1'), D(1)], { spd: 11, wait: 0.3 })] },
    zoe: { lock: 1.81, cast: [{ op: 'fx', k: 'ball', d: 0.66 }, shot([D(0, 'tgt', { overkill: true })], { sel: 'firstFar', spd: 15, wait: 0.3 })] },
    annie: { lock: 0.86, cast: [shield(0), at(0.32, [D(1, 'cone2'), { op: 'burn', sel: 'cone2', dur: 4 }])] },
    ashe: { lock: 0.35, cast: [{ op: 'next', ready: true, k: 6, as: 50, ops: [shot([D(0, 'tgt', P)], { k: 3, gap: 0.05, spd: 14 })] }] },
    camille: { lock: 0.9, passive: { hookshot: [D(0, 'tgt', P)] }, cast: [at(0.53, [D(1, 'cone2', P)])] },
    ezreal: { lock: 1.25, cast: [{ op: 'fx', k: 'mark' }, shot([D(1, 'others1', P), D(0, 'tgt', P)], { wait: 0.95, spd: 11 })] },
    gragas: { lock: 0.69, held: 5, cast: [{ op: 'hot', n: 0, dur: 5, kda3: 12 }, { op: 'onhit', n: 1, t: 'm', dur: 5, kda3: 12 }] },
    illaoi: { lock: 1.15, cast: [heal(0), at(0.77, [D(1, 'line2')])] },
    jax: { lock: 1, cast: [{ op: 'fx', k: 'hop', d: 1.7 }, at(0.55, [D(0, 'tgt', { lifesteal: 20 })]), { op: 'as', pct: 15, dur: 0 }] },
    karthus: { lock: 1.34, cast: [{ op: 'fx', k: 'doom' }, at(1.13, [D(0, 'tgt', { recast: 0.7 })])] },
    lucian: { lock: 0.93, cast: [dash('kite'), shot([D(0, 'tgt', P)], { k: 2, gap: 0.15, spd: 14 })] },
    lulu: { lock: 1, cast: [at(0.3, [{ op: 'alt', list: [[{ op: 'allyAs', n: 0, dur: 5, hit: 1 }], [{ op: 'allyHp', n: 2, dur: 5 }, { op: 'zone', n: 3, sel: 'allyAdj', dur: 5 }]] }], true)] },
    lux: { lock: 1.56, cast: [at(0.39, [{ op: 'fx', k: 'beam', d: 0.9 }, at(0.65, [D(1, 'nearOther', { manaOnKill: 8 }), D(0, 'tgt', { manaOnKill: 8 })])])] },
    nasus: { lock: 1.99, held: 5.9, cast: [at(0.94, [{ op: 'hot', n: 0, dur: 5 }, { op: 'zone', n: 2, dur: 5, at: 'self', rad: 2, heal: 1, capt: true }], true)] },
    qiyana: { lock: 1.09, cast: [at(0.38, [{ op: 'rand', w: by([3, 3, 3, 1], [3, 3, 3, 1], [8, 8, 8, 6]) /* gold: 10 %, three stars 20 % */, list: [
      [{ op: 'fx', k: 'slab', sel: 'line9', i: 0 }, D(1, 'lineO', { t: 'p', mult: 1.2 }), D(0, 'tgt', { t: 'p', mult: 1.2, fx: 0 }), { op: 'through' }],
      [{ op: 'fx', k: 'slab', sel: 'line9', i: 2 }, D(1, 'lineO', { t: 'p', lifesteal: 20 }), D(0, 'tgt', { t: 'p', lifesteal: 20, fx: 0 }), { op: 'through' }],
      [{ op: 'fx', k: 'slab', sel: 'line9', i: 1 }, D(1, 'lineO', P), D(0, 'tgt', { t: 'p', fx: 0 }), { op: 'through' }, { op: 'mana', n: 10, flat: true }],
      [{ op: 'gold', v: 1 }, { op: 'rand', list: [[{ op: 'fx', k: 'slab', sel: 'line9', i: 3, g: 1 }, D(1, 'lineO', { t: 'p', mult: 1.2 }), D(0, 'tgt', { t: 'p', mult: 1.2, fx: 0 }), { op: 'through' }], [{ op: 'fx', k: 'slab', sel: 'line9', i: 3, g: 1 }, D(1, 'lineO', { t: 'p', lifesteal: 20 }), D(0, 'tgt', { t: 'p', lifesteal: 20, fx: 0 }), { op: 'through' }], [{ op: 'fx', k: 'slab', sel: 'line9', i: 3, g: 1 }, D(1, 'lineO', P), D(0, 'tgt', { t: 'p', fx: 0 }), { op: 'through' }, { op: 'mana', n: 10, flat: true }]] }]] }])] }, // red, green, blue, gold ring
    'renata-glasc': { lock: 0.9, cast: [shot([{ op: 'fx', k: 'toxin', d: 15 }, { op: 'dot', n: 0, sel: 'tgt', dur: 15, mult: 2 }, capt('tgt', 3, { starDur: 6 })], { spd: 7 }), shot([{ op: 'fx', k: 'toxin', d: 15 }, { op: 'dot', n: 0, sel: 'tgt', dur: 15 }, capt('tgt', 3, { starDur: 6 })], { sel: 'near2poi', spd: 7 })] },
    renekton: { lock: 1.78, cast: [{ op: 'hpGain', n: 0 }, { op: 'grow', by: .17, max: 2 }, at(1.02, [D(1, 'self1', P)])] },
    samira: { lock: 1.31, passive: { captOnCrit: 7 }, cast: [shot([D(0, 'tgt', P)], { k: 10, gap: 0.07, wait: 0.2, spd: 14 })] },
    seraphine: { lock: 2.66, cast: [at(0.75, [{ op: 'fx', k: 'stream', d: 1.9 }, times(10, 0.19, [D(0, 'tgt', { mult: 0.1, fx: 0 })])])] },
    'seraphine-rising-star': { lock: 2.66, cast: [at(0.75, [{ op: 'fx', k: 'stream', d: 1.9 }, times(10, 0.19, [D(0, 'tgt', { mult: 0.1, fx: 0 })])]), shot([D(1)], { sel: 'near3', k: 6, gap: 0.4, spread: true, spd: 8 })] },
    'seraphine-superstar': { lock: 2.66, cast: [at(0.75, [{ op: 'fx', k: 'stream', d: 1.9 }, times(10, 0.19, [D(0, 'tgt', { mult: 0.1, fx: 0 })])]), shot([D(1)], { sel: 'near3', k: 6, gap: 0.4, spread: true, spd: 8 }), shot([D(2)], { sel: 'all', spd: 7 })] },
    tristana: { lock: 2.6, cast: [{ op: 'fx', k: 'leap' }, ...[0, 1].map(i => shot([{ op: 'fx', k: 'bomb', i: 0, d: 0.55 + i * 0.8 }, at(0.55 + i * 0.8, [D(0, 'tgt', P)], true)], { sel: 'other' + i, wait: 0.22, fly: 0.35 })), shot([{ op: 'fx', k: 'bomb', i: 1, d: 2.15 }, at(2.15, [D(1, 'tgt', { t: 'p', fx: 'boom' })], true)], { wait: 0.22, fly: 0.35, as: 'big' })] }, // the bombs stick and go off one after another, the big one last
    amumu: { lock: 0.93, cast: [at(0.33, [heal(0), shot([D(1), stun('tgt', by(1.25, 1.5, 1.75))], { sel: 'near4', spd: 9 })])] },
    bard: { lock: 1.06, cast: [{ op: 'meeps', spd: 4.3 }, D(0, 'line', { pierce: { falloff: 30, min: 25 }, wave: 4.3, fx: 0 })] },
    braum: { lock: 0.97, cast: [shield(0), at(0.4, [D(1, 'self1'), stun('self1', 1)])] },
    briar: { lock: 1.27, cast: [heal(0), at(0.5, [dash('far3'), at(0.3, [D(1, 'adj', P)])]), { op: 'next', k: 3, as: 200, ops: [D(2, 'tgt', P)] }] },
    draven: { lock: 1.1, hush: 3, cast: [shot([D(0, 'tgt', { t: 'p', land: [VORTEX] }), VORTEX], { spd: 8 })] }, // land: what a ricochet leaves where it lands
    ekko: { lock: 1.1, passive: { rewind: 35 }, cast: [{ op: 'heal', n: 0, rewind: true }, at(0.42, [D(1)])] },
    evelynn: { lock: 0.6, passive: { start: [{ op: 'dash', hop: true, behind: true }, { op: 'untarg', dur: 15, ifAllies: 3 }, { op: 'dr', pct: 50, dur: 15, ifAllies: 3 }] }, cast: [{ op: 'fx', k: 'rose' }, at(0.2, [D(1, 'semiO', { pen: 35 }), D(0, 'tgt', { pen: 35 })])] },
    galio: { lock: 2.5, hold: 1.1, cast: [shield(0), at(1.35, [shot([stun('tgt', 1), D(1, 'tgt', { fx: 'boom' })], { sel: 'top', fly: 0.45 })])] },
    'k-sante': { lock: 1.28, cast: [shield(0), stun('line2', 1.25), { op: 'push', k: 2 }, { op: 'taunt', sel: 'self2' }, at(0.83, [D(1, 'tgt', P)])] },
    'kai-sa': { passive: { everyN: 3, keepAttack: true, ops: [shot([D(0, 'tgt', { t: 'p', sub: true })], { k: 3, gap: 0.06, spd: 10 })] }, cast: [{ op: 'as', pct: 15, dur: 0 }] },
    malzahar: { lock: 2.47, chan: true, cast: [{ op: 'fx', k: 'beam', d: 2 }, times(8, 0.25, [D(0, 'tgt', { mult: 0.125, fx: 0 })]), times(4, 0.5, [{ op: 'shred', sel: 'adj', dur: 4 }, D(1, 'adj')], { wait: 0.4 })] },
    senna: { lock: 1.1, cast: [shot([{ op: 'markDet', mark: [D(0, 'tgt', P)], det: [D(1, 'tgt', { t: 'p', fx: 'boom' }), { op: 'amp', pct: 8 }] }], { spd: 12, wait: 0.29 })] },
    swain: { lock: 0.64, cast: [{ op: 'first', a: [at(0.6, [{ op: 'form' }, { op: 'hpGain', n: 0 }, { op: 'zone', n: 1, sel: 'self1', dur: 0 }], true)], b: [heal(2), { op: 'zoneUp', n: 3 }] }] },
    syndra: { lock: 1.9, hush: 2, cast: [shot([D(0), { op: 'hop', sel: 'behindLeast', d: 0.3, ops: [D(1)] }], { spd: 9, wait: 1.05 })] },
    tibbers: { lock: 0.69, held: { s: 4, shield: true }, passive: { at: [{ pct: 30, ops: [{ op: 'hpGain', flat: 300 }, { op: 'adp', pct: 100 }, { op: 'as', pct: 200, dur: 6, decay: true }] }] }, cast: [shield(0), { op: 'refreshAs', pct: 200, dur: 6 }] },
    viego: { lock: 1.83, cast: [{ op: 'fx', k: 'swords', d: 1.05, nFn: 'viego' }, at(1.05, [{ op: 'times', hitsFn: 'viego', gap: 0.03, ops: [D(0, 'tgt', { t: 'p', fx: 0 })] }])] },
    ahri: { lock: 1, cast: [{ op: 'flow', a: [shot([D(0)], { hitsFn: 'ahri', gap: 0.09, spd: 7.5 })], b: [{ op: 'fx', k: 'gather', d: 0.5 }, shot([D(1, 'tgt', { fx: 'boom' }), shot([D(0)], { sel: 'r2', hitsFn: 'ahri', gap: 0.02, fly: 0.5, spread: true, off: true })], { spd: 9, wait: 0.5, as: 'heart' })] }] }, // 6, 8, 10, 12, 14 fox-fires, then the flow state: the heart carries them all to the target, where they break away
    alistar: { lock: 1.14, cast: [{ op: 'heal', n: 0, missing: true }, at(0.63, [D(1, 'r3'), stun('r3', by(1.5, 1.75, 8), true)])] },
    alune: { lock: 1.3, cast: [at(0.81, [{ op: 'fx', k: 'spot', sel: 'r2', d: 1 }]), at(1.06, [D(1, 'r2', { split: true }), D(0, 'tgt', { excess: 2, fx: 0 })])] },
    aurora: { lock: 2.02, cast: [{ op: 'home' }, { op: 'hover' }, { op: 'aim', best: true }, at(0.76, [D(1, 'lineRest', { fx: 0 }), D(0, 'line2hp'), { op: 'fx', k: 'line', sel: 'line' }]), at(1.53, [{ op: 'back' }])] },
    garen: { lock: 1.74, cast: [heal(0), D(1, 'line', { ...P, pierce: { falloff: 0, min: 100 }, wave: 8.5, mark: 1 }), { op: 'weaken', sel: 'line', pct: 10, dur: 4 }] },
    graves: { cast: [{ op: 'next', k: 2, as: 125, ops: [dash(), { op: 'rays', k: 5, len: 3, deg: 24, ops: [D(0, 'tgt', { t: 'p', nextOnKill: 1, fx: 0 })] }] }] },
    jhin: { passive: { violins: true, captOnHit: 4 } },
    jinx: { lock: 2.22, cast: [shot([D(0, 'tgt', { t: 'p', fx: 'boom' })], { sel: 'tgt', hitsFn: 'jinx', spread: true, split: [0.75, 0.15, 0.1], wait: 0.56, over: 1.22, spd: 2400 / 212, path: 'jinx' })] }, // the client's own times and flight paths (cd_jinx19_spell_fixedtime, cd_jinx19_missile_new)
    /* v.mp4 3350.6-3356: a pillar of fire, then every attack hangs one more sword round her; she rises, the swords shoot up (.34), and with her landing (1.05) they rain down. No Mana until it is over */
    kayle: { lock: 0.49, hush: 5.95, passive: { onhit: { n: 0, t: 'm' } }, cast: [{ op: 'swords' }, { op: 'fx', k: 'evolve' }, { op: 'as', pct: 80, dur: 4.5 }, { op: 'range', k: 8, dur: 4.5 }, at(4.5, [{ op: 'act', dur: 1.45 }, at(0.65, [{ op: 'fx', k: 'swordrain', sel: 'r2' }]), at(1.05, [D(1, 'r2'), D(2, 'tgt', { hitsFn: 'kayle', fx: 0 })])])] },
    leona: { lock: 1.62, held: 2.7, cast: [shield(0), times(by(7, 7, 25), by(0.32, 0.32, 0.09), [D(1, by('randSelf2', 'randSelf2', 'randSelf4'), { resist: 4, fx: 'sunbeam' })], { wait: 0.72 })] },
    locke: { lock: 1.81, passive: { onhit: { n: 0, t: 'm' } }, cast: [{ op: 'aimFar', sel: 'far4' }, times(3, 0.32, [D(1, 'line4', { nail: true })], { wait: 0.32 }), at(1.3, [{ op: 'dash', to: 'far4', hop: true }]), at(1.68, [D(2)])] },
    mel: { lock: 2.33, cast: [shot([D(0, 'tgt', { blues: true, fx: 0 })], { sel: 'near3', k: by(30, 30, 60), gap: by(0.05, 0.05, 0.025), spread: true, wait: 0.51, spd: 9 })] },
    shyvana: { held: { s: 4, shield: true }, passive: { at: [{ pct: by(70, 70, 95), ops: [{ op: 'form' }, { op: 'busy', dur: 1.48 }, { op: 'hpGain', flat: by(250, 450, 2000) }, { op: 'as', pct: by(150, 150, 250), dur: 0 }, { op: 'setEveryN', k: 3, ops: [D(0, 'adj', { sub: true }), { op: 'fx', k: 'boom', sel: 'adj' }] }] }] }, cast: [shield(1)] },
    thresh: { lock: 3.48, passive: { captEvery: 6 }, cast: [at(0.48, [heal(0), { op: 'drain', n: 1, sel: 'near3', dur: 3 }, { op: 'dr', pct: 15, dur: 3 }])] }, // cd_thresh19_castanim: StartCast .48; he holds the lantern up until the drain is over
    vayne: { lock: 0.7, passive: { tumble: { pct: 40 } }, cast: [{ op: 'tumble' }, { op: 'next', k: 3, as: 0, ops: [shot([D(0, 'tgt', { t: 'p', pctHpTrue: by(1.5, 2.5, 20) })], { spd: 16 })] }] },
    wukong: { lock: 0.9, cast: [heal(0), at(0.17, [{ op: 'fx', k: 'clones', sel: 'self2' }, D(1, 'self2', { t: 'p', steal: 5, fx: 0 })])] },
    /* cd_xayah19_castanim and _spellmis: half of the feathers from 0.25 s on, the others from 0.7 s, one every 0.025 s; they wait 0.88 and 0.4 s and go at 3200 units a second */ xayah: { lock: 2.12, cast: [{ op: 'fx', k: 'wings', d: by(1.55, 1.55, 1.95) }, shot([D(0, 'tgt', { t: 'p', resist: 1, resistType: 'armor', fx: 0 })], { k: by(30, 30, 60), wait: 1.1, gap: 0.0128, spd: 3200 / 212 })] },
    yasuo: { lock: 0.8, cast: [{ op: 'every', k: 3, a: [{ op: 'lock', dur: 1.42 }, stun('tgt', 1, true), at(0.09, [D(1, 'tgt', P)]), at(0.92, [D(2, by('adj', 'adj', 'r2'), P)])], b: [{ op: 'lock', dur: 0.85 }, { op: 'through', len: 3 }, at(0.26, [D(0, 'line3', P)])] }] },
    yone: { lock: 2.2, passive: { onhit: { n: 0, t: 'p' } }, cast: [at(0.21, [{ op: 'fx', k: 'flurry', on: 'adj3', d: 1.35 }]), times(by(10, 10, 30), by(0.13, 0.13, 0.043), [D(1, by('adj3', 'adj3', 'adj3w4'), P)], { wait: 0.21 }), at(1.9, [D(2, 'tgt', { t: 'p', fx: 'bigslash' })])] },
    yorick: { lock: 2.65, cast: [heal(0), at(0.39, [{ op: 'zone', n: 1, dur: 2, at: 'self', rad: 2 }]), at(2.39, [{ op: 'fx', k: 'bolts', on: 'self2' }, D(2, 'self2', { fx: 0 }), { op: 'slow', sel: 'self2', pct: 20, dur: 4 }])] },
    yuumi: { lock: 1, cast: [shot([D(0, 'tgt', { disc: true }), { op: 'discs' }], { spd: 9, wait: 0.36 })] },
    zac: { lock: by(3.41, 3.41, 2.41), cast: [{ op: 'dr', pct: by(15, 15, 50), dur: by(2, 2, 1) }, heal(0), at(by(2.9, 2.9, 1.9), [{ op: 'dash', hop: true }]), at(by(3.28, 3.28, 2.28), [D(1, by('adj', 'adj', 'r2')), stun(by('adj', 'adj', 'r2'), by(0.5, 0.5, 4), true)])] },
    'akali-k-da': { lock: 0.8, /* cd_akalikda19_castanim, _movetocastlocation, _empoweredcastanimation */ cast: [{ op: 'aim', best: true, fresh: true }, at(0.33, [D(0, 'line', P), { op: 'paint' }, { op: 'through' }]), { op: 'every', k: 3, a: [{ op: 'lock', dur: 1.75 }, at(1.26, [{ op: 'fx', k: 'ignite' }, D(1, 'painted', P)])], b: [] }] },
    /* cd_akali_truedamage19_spell, _spellstrike, _spellshrouddetonate */ 'akali-true-damage': { lock: 2.7, cast: [{ op: 'dr', pct: 30, dur: 2 }, { op: 'untarg', dur: 2 }, times(6, 0.165, [D(0, 'tgt', { vsTank: 50, mult: 1 / 6 })], { wait: 0.5 }), at(1.5, [{ op: 'aim' }, { op: 'through', len: 2 }]), at(2.08, [D(1, by('r2', 'r2', 'r8'), { split: true, fx: 'boom' })])] },
    aphelios: { lock: 2.14, passive: { chakram: { every: 4, max: 15, n: 0 } }, cast: [at(2.14, [{ op: 'as', pct: 75, dur: 4 }], true), shot([D(1, 'tgt', P), { op: 'burst', k: 16, len: 3, wait: 0.05, ops: [D(2, 'tgt', { t: 'p', fx: 0 })] }], { sel: 'near3', wait: 0.98, spd: 2600 / 212 })] }, // cd_aphelios19_castanim: the bolts leave at .98, he is free at 2.14
    'dr-mundo': { passive: { pumped: { hp: 3000, pct: by(25, 25, 300), n: 0 } }, cast: [{ op: 'hot', n: 1, dur: by(5, 5, 3.5), total: true }, { op: 'zone', n: 2, sel: by('self2', 'self2', 'self5'), dur: by(5, 5, 3.5) }] },
    /* The duel BV1vgUYzsEg1 1471.6-1475.5, whose round timer runs at one second a second: the client's times (snip 1.48, free 1.94) go 1.6 times as fast */
    gwen: { lock: 1.21, passive: { onhit: { n: 0, t: 'm' }, onhit2: { n: 1, t: 'm', sel: 'cone2O' }, dashNew: true }, cast: [{ op: 'fx', k: 'swirl' }, at(0.33, [{ op: 'fx', k: 'scissors', sel: 'row', d: 0.6 }], true), at(0.93, [{ op: 'count', sel: 'row' }, D(3, 'row', { split: true, fx: 0 }), D(2, 'row'), { op: 'refund', sel: 'row', max: 1, v: by(50, 50, 200) }])] },
    janna: { lock: 1.5, cast: [shot([D(0)], { sel: 'near3', wait: 0.34, fly: 0.5, k: 3, spread: true }), { op: 'every', k: by(4, 4, 1), once: true, a: [at(0.4, [{ op: 'fx', k: 'gale', d: 45 }, { op: 'dot', n: 1, sel: 'all', dur: 45 }], true)], b: [] }] },
    'lee-sin': { cast: [{ op: 'combo', n0: 0, moves: [{ dur: 0.67, at: [0.26], ops: [D(1, 'others2', { mult: 0.4 }), D(1, 'tgt', { fx: 0 })] }, { dur: 0.78, at: [0.16, 0.35, 0.54], ops: [D(2, 'others1', { mult: 0.5 / 3 }), D(2, 'tgt', { fx: 0, mult: 1 / 3 }), stun('tgt', by(1, 1, 10), true)], then: [D(2, 'others1', { mult: 0.5 / 3, fx: 0 }), D(2, 'tgt', { fx: 0, mult: 1 / 3 })] }, { dur: 0.72, at: [0.38], ops: [D(3, 'tgt', { markTrue: 4, fx: 'boom' })] }] }] }, /* cd_leesin19_slam, _spin, _punch; three stars go round once in half a second (BV12yCYzYE6Y 46.4-48.2) */
    'miss-fortune': { lock: 1.05, cast: [shot([D(0, 'tgt', { t: 'p', bounce: { n: 12, falloff: 0.3, min: 0.2 } })], { wait: 0.29, spd: 2600 / 212 })] },
    /* He casts once in a fight: his Mana is gone for good, and from then on he slams instead of attacking (BV1DhkoziEf5 7.5-20 s: the bar stays empty).
       Times and sizes from the game's own files: the lane opens at 0.2 s, the claw rakes at 0.99 s, he is free again at 1.48 s; 1600 by 650 units long and wide, dragged 300 units at most
       (a hex is 212), stunned for 0.5 s. At three stars there is no claw: four blows on the whole board that throw everyone up (BV1NfCtzUE5B 37-45 s) */
    mordekaiser: { lock: 1.475, cast: [{ op: 'spend' }, { op: 'vamp', pct: 20 }, { op: 'range', k: 1, dur: 0 }, { op: 'replaceAtk', ops: [D(2, 'others2', { fx: 0 }), D(1, 'tgt', { fx: 'slam' })] }, { op: 'dr', pct: 40, dur: 1.475 },
      { op: 'star3', a: [{ op: 'lock', dur: 8.977 }, { op: 'grow', k: 1.5 }, ...[1.993, 3.806, 5.508, 7.179].map(s => at(s, [{ op: 'fx', k: 'quake', sel: 'self1' }, D(2, 'all', { fx: 0 }), { op: 'stun', sel: 'all', dur: 1, up: true }])), at(8.977, [{ op: 'grow', k: 1.4 }])],
        b: [at(0.207, [{ op: 'fx', k: 'claw', sel: 'line7.5w1.5', d: 1.42 }]), at(0.986, [D(0, 'line7.5w1.5', { closest: { k: 4, pct: 25 }, fx: 0 }), { op: 'pull', sel: 'line7.5w1.5', k: 4, max: 1.42, stun: 0.5 }]), at(1.475, [{ op: 'grow', k: 1.4 }])] }] },
    nidalee: { /* one pounce every .547 s at three stars: BV1vgUYzsEg1 1325-1331 */ cast: [{ op: 'hpCheck', above: 75, a: [{ op: 'lock', dur: 2 }, times(by(4, 4, 99), by(0.46, 0.46, 0.547), [{ op: 'dash', hop: true }, D(0)], { ramp: by(0.4, 0.4, 0.75) })], b: [{ op: 'lock', dur: 1.48 }, heal(1), shot([D(2)], { wait: 0.76, spd: 3000 / 212 }), at(1.9, [D(3, 'adj'), { op: 'fx', k: 'flowers', sel: 'adj' }], true)] }] },
    'nunu-and-willump': { passive: { manaRegen: by(10, 10, 40), ball: { n: 0 } }, cast: [{ op: 'ballUp', pct: 30 }] }, // disco ball rolls into enemies (battle.js)
    pyke: { lock: 0.9, passive: { pyke: true }, cast: [{ op: 'fx', k: 'cross', sel: 'xO' }, at(0.55, [D(2, 'xO', P), D(1, 'tgt', { t: 'p', fx: 0 }), { op: 'execute', n: 3 }], true)] },
    rell: { cast: [{ op: 'ifFlag', f: 'mounted', a: [{ op: 'fx', k: 'herd', star: 3 }, { op: 'lock', dur: 2.43 }, { op: 'dash', hop: true }, at(0.93, [D(3, 'r2', { split: true }), D(2, 'tgt', { fx: 0 })])], b: [shield(0), { op: 'zone', n: 1, sel: 'self3', dur: 4 }] }] }, // Beat Master: Metal Pony Club while mounted
    taliyah: { cast: [{ op: 'every', k: by(3, 3, 1), a: [{ op: 'lock', dur: 2.2 }, at(1.3, [D(1, 'line', { pierce: { falloff: 0, min: 100 }, wave: 6 }), D(2, 'line', { pctHp: true, fx: 0, pierce: { falloff: 0, min: 100 }, wave: 6 }), { ...stun('line', by(0.5, 0.5, 10), true), wave: 6 }, { op: 'through' }])], b: [{ op: 'lock', dur: 1.91 }, shot([D(0)], { k: 3, wait: 0.22, gap: 0.43, spd: 2100 / 212 })] }] },
    teemo: { passive: { onhitDot: { n: 0, dur: 15 } }, lock: 2, cast: [shot([D(2, 'r3', { falloff: 20 }), { op: 'dot', n: 0, sel: 'r3', dur: 15, viral: true }], { wait: 0.89, fly: 1 })] },
    'twisted-fate': { cast: [{ op: 'next', k: 5, as: 100, ops: [shot([D(0)], { spd: 2000 / 212 }), shot([D(1)], { sel: 'near2o', spd: 2000 / 212 })] }] },
    vi: { lock: 3.72, cast: [shield(0, 2), { op: 'shieldAllies', n: 1, k: by(2, 2, 10), dur: 2 }, times(by(5, 5, 40), by(0.55, 0.55, 0.066), [D(3, 'others2', P), D(2, 'tgt', { t: 'p', fx: 'slam' })], { wait: 0.79 })] },
    vladimir: { passive: { vamp: by(30, 30, 100), captDebuffed: true }, lock: 0.95, cast: [shot([D(0), capt('tgt', 3)], { sel: 'near3', wait: 0.14, spd: 10 }), { op: 'every', k: by(5, 5, 1), a: [{ op: 'lock', dur: 1.8 }, { op: 'fx', k: 'chandelier', sel: 'r3', d: 1.5 }, at(1.8, [D(1, 'all', { falloff: 10, fx: 0 })])], b: [] }] },
    zeri: { lock: 2.86, cast: [{ op: 'rim', g: .2, w: 1.7 }, times(6, 0.25, [{ op: 'laser', n: 0, t: 'p', pen: 35 }], { wait: 1.7 })] },
    'baron-nashor': { lock: 1.91, passive: { unstoppable: true }, cast: [stun('all', 1, true), D(0, 'all', { t: 'p', split: true }), D(1, 'all', { split: true })] }, // castBaronEnsemble in battle.js
    rakan: { lock: 1.45, cast: [times(by(1, 1, 99), 1.45, [dash(), at(0.72, [{ op: 'mainOnly', ops: [stun('r2', 0.75, true), { op: 'fx', k: 'ring', sel: 'r2' }] }, shot([D(0)], { sel: 'adj', k: by(8, 8, 32), gap: 0, spread: true, fly: 0.65 })])])] }, // three stars: he goes on and on (NumRepeatsBase 99)
    smeech: { passive: { castEvery: 4, beats: by([1, 4], [1, 4], [4, 10]) }, lock: 2.5, cast: [shield(0, by(3, 3, 10)), { op: 'fx', k: 'start' }, /* cd_smeech19_spelljazzspin, _leap, _spell */ at(0.72, [D(1, 'self2', P)], true), times(4, 0.21, [D(2, 'tgt', { t: 'p', beats: true })], { wait: 1.61 }), at(2.28, [{ op: 'call', f: 'spendBeats' }])] },
    sona: { passive: { noAttack: true, unstoppable: true, tick: { every: 3, ops: [{ op: 'mana', n: 0 }, shot([D(1, 'tgt', { sub: true })], { sel: by('near3', 'near3', 'near10'), spd: 8 }), { op: 'shieldAllies', n: 2, k: by(2, 2, 5), dur: by(3, 3, 10) }] } }, lock: 2.6, cast: [at(1.3, [{ op: 'fx', k: 'wave' }, D(3, 'all', { split: true, fx: 0, pierce: { falloff: 0, min: 100 }, wave: 2000 / 212 }), { ...stun('all', by(2, 2, 30)), wave: 2000 / 212 }, { op: 'shieldAllies', n: 4, k: 9, dur: by(5, 5, 10), split: true }], true)] }, // cd_sona19_spell
  };
  ['sona-heartsteel', 'sona-ionic-spark', 'sona-k-da', 'sona-pentakill', 'sona-true-damage'].forEach(id => { S[id] = S.sona; });
  TL.abilities = S;

  /* Flight paths as the client has them (TFTFixedSpeedSplineMovement, gamefeatures 19.2): one of them is picked for every missile. A point: how far along the way (0-1), hexes to the right, hexes up,
     and the same three of its tangent. The missile goes along the curve at an even speed, so a detour takes longer. TL.path(name, which, hexes) → { len, at(0-1) → [hexes along, to the right, up] } */
  const PATHS = { jinx: [[[0,0,0,.47,-.343,.715],[.47,-.343,.715,.288,-.201,.577],[.575,-.403,1.154,-.051,0,.419],[.369,-.344,1.552,-.155,.09,-.165],[.265,-.223,.823,.316,.172,-.776],[1,0,0,.735,.223,-.823]],[[0,0,0,.49,.766,.981],[.49,.766,.981,.5,0,0],[1,0,0,.51,-.766,-.981]],[[0,0,0,.484,-.896,.981],[.484,-.896,.981,.5,0,0],[1,0,0,.516,.896,-.981]],[[0,0,0,.473,.421,.715],[.473,.421,.715,.288,-.002,.577],[.577,-.005,1.154,-.052,-.196,.419],[.37,.028,1.552,-.154,.275,-.022],[.268,.545,1.11,.315,-.014,-.776],[1,0,0,.732,-.545,-1.11]],[[0,0,0,1,0,0],[1,0,0,1,0,0]]] }, made = {};
  TL.paths = name => PATHS[name].length;
  TL.path = (name, i, L) => { L = Math.max(.5, Math.round(L * 4) / 4); const id = name + i + '/' + L; if (made[id]) return made[id]; const P = PATHS[name][i], N = 16 * (P.length - 1), Q = [], D = [0];
    for (let k = 0; k <= N; k++) { const m = Math.min(P.length - 2, Math.floor(k / 16)), t = k / 16 - m, a = P[m], b = P[m + 1], h = [2 * t ** 3 - 3 * t * t + 1, t ** 3 - 2 * t * t + t, 3 * t * t - 2 * t ** 3, t ** 3 - t * t], v = [0, 1, 2].map(j => h[0] * a[j] + h[1] * a[j + 3] + h[2] * b[j] + h[3] * b[j + 3]); v[0] *= L; Q.push(v); if (k) D.push(D[k - 1] + Math.hypot(...v.map((x, j) => x - Q[k - 1][j]))); }
    const len = D[N]; return made[id] = { L, len, at: s => { const d = Math.max(0, Math.min(1, s)) * len; let k = 1; while (k < N && D[k] < d) k++; const g = (d - D[k - 1]) / (D[k] - D[k - 1] || 1); return Q[k - 1].map((x, j) => x + (Q[k][j] - x) * g); } }; };
})(window.TL);
