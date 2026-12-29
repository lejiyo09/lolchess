// The AI players' items: carries get attack items, tanks defence, nobody two of the same, what fits nobody waits, a deck's emblem goes to someone without the trait
require('./still');
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); let bad = 0; const ok = (n, c, x) => { if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c ? '' : ' ' + JSON.stringify(x))); };
  p.on('pageerror', e => { bad++; console.log('  ✗ ' + e.message); }); await p.goto('file://' + path.join(__dirname, '..', 'index.html')); await p.waitForTimeout(400);
  const r = await p.evaluate(() => {
    const A = TL.views.sim._api; TL.state.sim = null; A.newGame({ combatMode: 'battle', encounter: 'random' }); TL.go('sim'); const s = TL.state.sim; s.stage = 4; s.round = 3;
    const D = TL.data.tierDecks().decks, give = (deck, champs, items, stage = 4) => { s.stage = stage; const x = s.bots[0]; Object.assign(x, { deck, level: champs.length, skill: 1, items: items.slice(), augs: [], board: null, units: champs.map((c, i) => ({ id: 't' + i, champ: c, star: 2, items: [] })) }); A.botItems(x); A.botBoardBuild(x); const o = Object.fromEntries(x.board.map(u => [u.champ, u.items])); o.loose = x.items; return o; };
    const k = D.find(d => d.id === 'jazz-kayle'), all = ['guinsoos-rageblade', 'nashors-tooth', 'warmogs-armor', 'gargoyle-stoneplate', 'rabadons-deathcap', 'spirit-visage'];
    const emb = TL.data.items().find(i => i.type === 'emblem' && !TL.data.champ('kayle').traits.includes(i.grantsTrait) && k.units.some(u => TL.data.champ(u.champ)?.traits.includes(i.grantsTrait)));
    return { split: give(k.id, ['kayle', 'yorick', 'mel', 'galio'], all), twice: give(k.id, ['kayle', 'yorick', 'mel'], ['warmogs-armor', 'warmogs-armor', 'nashors-tooth', 'nashors-tooth']),
      make: give(k.id, ['kayle', 'yorick', 'mel'], ['giants-belt', 'giants-belt', 'chain-vest', 'negatron-cloak']), varus: give('kaisa-draven-reroll', ['varus', 'braum'], ['infinity-edge', 'bramble-vest']),
      emb: [emb?.grantsTrait, Object.entries(give(k.id, ['kayle', 'yorick', 'mel', 'galio', 'swain'], [emb.id])).filter(([c, l]) => l.includes?.(emb.id)).map(([c]) => c === 'loose' ? c : TL.data.champ(c).traits.includes(emb.grantsTrait))] };
  });
  const T = ['warmogs-armor', 'gargoyle-stoneplate', 'spirit-visage'];
  ok('Kayle wears the attack items, Yorick the defence', !r.split.kayle.some(i => T.includes(i)) && r.split.kayle.length >= 2 && T.every(i => r.split.yorick.concat(r.split.galio).includes(i)), r.split);
  ok('nobody wears two of the same while another can use one', ['kayle', 'mel'].every(c => new Set(r.twice[c]).size === r.twice[c].length), r.twice);
  ok('the components become a warmog and a stoneplate', r.make.yorick.includes('gargoyle-stoneplate') && r.make.yorick.includes('warmogs-armor'), r.make);
  ok('Varus is a carry: the blade is Varus\', the vest Braum\'s', r.varus.varus.includes('infinity-edge') && r.varus.braum.includes('bramble-vest'), r.varus);
  ok('an emblem goes to a champion without the trait', r.emb[1].length === 1 && r.emb[1][0] === false, r.emb);
  console.log(bad ? `${bad} FAILED` : 'ALL PASS'); await b.close(); process.exit(bad ? 1 : 0);
})();
