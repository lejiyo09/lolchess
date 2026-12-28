/* TFT Lab — loot orbs of the PvE rounds.
   What drops and what is inside: tftflow.com, "Stage Loot & Orbs [Set 19]" (patch 19.2). Everyone in the lobby gets the same orbs, not the same contents (LoL Wiki, TFT:Monster).
   How they look and behave is taken from recorded games: an orb jumps out of the monster that died, a beam of light marks it a second later, and it opens when the
   player's tactician reaches it. The question marks are the client's own pictures (CommunityDragon). A component lies in a blue orb, as seen there. */
'use strict';
(function (TL) {
  // s silver · b blue · g gold · p prismatic · c component (in a blue orb) · a component anvil · d completed item anvil : [what drops in the stage, % ]
  const STAGE = {
    1: [['sssccc', 31.9], ['bccc', 31.9], ['sssbcc', 12.4], ['bbcc', 12.4], ['sssccccc', 2.8], ['bccccc', 2.8], ['bcccc', 2.3], ['bbccc', 2.3], ['sssssccc', 1.1]],
    2: [['bcc', 17.7], ['scc', 17.7], ['sccc', 17.7], ['sscc', 13.3], ['bccc', 13.3], ['sssccc', 5], ['sgcc', 5], ['sbcc', 4.4], ['bbcc', 4.4], ['bgcc', 1.4]],
    3: [['scccc', 17.7], ['sbccc', 17.7], ['sscccc', 17.7], ['sssccc', 13.3], ['bbccc', 13.3], ['bbcc', 4.4], ['bcccc', 4.4], ['sgccc', 3.5], ['sccccc', 3.3], ['spccc', 2.8], ['bgccc', 1.5], ['sgcccc', 0.2]],
    4: [['sbcca', 17.7], ['ssbcca', 17.7], ['sscca', 17.7], ['sccca', 13.3], ['ssscca', 13.3], ['bbca', 4.4], ['scccca', 4.4], ['sgcca', 3.6], ['sbccca', 3.4], ['sspca', 3.1], ['bbgcca', 0.9], ['gpca', 0.3]],
  };
  const DRAGON = [['s', 66], ['b', 33], ['d', 0]]; // from stage 5: at these % of its Health, and on the kill
  const G = n => ['gold', n], U = (cost, n = 1) => ['unit', cost, n], K = (type, n = 1) => ['cons', type, n], A = (kind, n = 1) => ['anvil', kind, n], I = id => ['item', id];
  const S12 = [[[U(1, 2)], 48], [[U(2)], 47], [[G(2), K('remover')], 1], [[G(2), K('reforger')], 3], [[K('lesser')], 1]];
  const S3 = [[[U(3)], 49], [[G(1), U(2)], 46], [[G(3), K('remover')], 1], [[G(3), K('reforger')], 3], [[K('lesser')], 1]];
  const S5 = [[[G(1), U(2)], 90.2], [[G(3), K('remover')], 2], [[G(3), K('reforger')], 5.9], [[K('lesser')], 2]];
  const B13 = [[[G(3), U(3)], 31], [[U(3, 2)], 33], [[U(2, 3)], 31], [[K('lesser'), U(2, 2)], 2], [[K('dup'), U(3)], 1], [[G(6), K('reforger')], 2]];
  const B4 = [[[G(4), U(4)], 49], [[G(2), U(3, 2)], 47], [[K('dup'), G(3)], 1], [[G(8), K('reforger')], 3]];
  const G23 = [[[G(15)], 20], [[G(4), I('frying-pan'), I('spatula'), K('reforger')], 15], [[K('dup'), G(6)], 3], [[G(6), U(4, 2)], 15], [[G(2), U(3, 4)], 13], [[G(1), I('thiefs-gloves')], 10], [[A('completed')], 18], [[K('dup'), G(2), K('lesser')], 3], [[G(5), U(3, 3)], 3]];
  const G4 = [[[G(10), U(4, 2)], 15.8], [[G(13), U(5)], 21.1], [[G(2), A('component', 2)], 21.1], [[G(2), A('completed')], 15.8], [[G(3), I('thiefs-gloves')], 10.5], [[G(1), I('frying-pan'), I('spatula'), K('reforger'), A('component')], 5.3], [[K('dup'), G(8)], 5.3], [[G(7), U(5, 2)], 5.3]];
  // Second row: the site prints "Masterwork Upgrade ×24" there, surely a slip; one is given
  const P3 = [[[K('remover'), A('artifact', 2)], 15], [[K('masterwork'), K('remover'), A('component')], 15], [[G(24), K('masterwork')], 15], [[G(18), K('reforger'), A('completed'), A('component'), I('spatula')], 15], [[G(25), K('remover'), A('artifact')], 10], [[['radiant'], G(10)], 15], [[G(18), K('reforger'), A('completed'), A('component'), I('frying-pan')], 15]];
  const draw = table => { let x = Math.random() * TL.sum(table.map(r => r[1])); for (const r of table) if ((x -= r[1]) < 0) return r[0]; return table[0][0]; };
  const inside = (k, stage) => k === 'c' ? [['component']] : k === 'a' ? [A('component')] : k === 'd' ? [A('completed')] : draw(k === 's' ? stage < 3 ? S12 : stage < 5 ? S3 : S5 : k === 'b' ? stage < 4 ? B13 : B4 : k === 'g' ? stage < 4 ? G23 : G4 : P3);
  const colour = k => ({ s: 'silver', b: 'blue', c: 'blue', a: 'blue', g: 'gold', d: 'gold', p: 'prismatic', t: 'td' })[k]; // t: out of the True Damage record player, its contents already drawn

  TL.orbs = {
    STAGE, DRAGON, inside, colour,
    /* The orbs of one PvE round: ['s', 'c', …]. Stage 1 shares one draw between its three rounds, at least one orb in each. */
    round(stage, round, plan = {}) {
      if (stage >= 5) return DRAGON.map(x => x[0]);
      const all = TL.shuffle([...draw(STAGE[stage])]); if (stage > 1) return all;
      if (!plan.first) { const r = [[], [], []]; all.forEach((k, i) => r[i < 3 ? i : TL.rand(3)].push(k)); plan.first = r; }
      return plan.first[TL.clamp(round - 2, 0, 2)];
    },
    html: o => o.k === 'coin' ? `<button type="button" class="orb orb-coin" data-orb="${o.id}" tabindex="-1" aria-label="골드"><b></b></button>` : `<button type="button" class="orb orb-${colour(o.k)}" data-orb="${o.id}" tabindex="-1" aria-label="전리품 구슬"><i></i><b></b></button>`,
  };
})(window.TL);
