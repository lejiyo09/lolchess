import { BLOWS } from './blows.js';
/* Which clips of a model the battle uses. Shared with tools/pack_models.mjs, which puts exactly these in the file the battle loads. */
const choose = (clips, want, not) => clips.filter(c => want.test(c.name) && !(not && not.test(c.name)));
/* Abilities of more than one clip, or whose clip cannot be told from its name. The files hold only what the game uses for the champion in Teamfight Tactics;
   the order follows the names (in → loop → out) and the ability's text. A clip is given by the end of its name, then how long:
     nothing: its own length · ':0.4': cut after so many seconds · '=0.4': squeezed or stretched into them · '~': again and again until the cast is over · '=': once, over the whole cast; '@.3-1' behind it: only that stretch of the clip
   next: attacks changed by the ability or a passive; third: every third cast; star3: the cast at three stars; way: how a swing goes on where the names do not say it;
   close: the second of next is for a target beside it, the first for one further away */
const PLAY = {
  'akali-k-da': { cast: ['Spell3DashSpraycan~', 'Spell3ToIdle'] },
  'akali-true-damage': { cast: ['Spell4Dash2:.4', 'Spell4Dash1Hit'] },
  alune: { cast: ['SpellCharge', 'SpellFire'] },
  amumu: { cast: ['amumuspell4'] },
  ashe: { cast: ['Spell1IN'], next: ['Skin43Spell1'] },
  aurora: { cast: ['Spell4_E=', 'Crit:.6'] },
  briar: { cast: ['Spell4_Dash_Enter:.35', 'Spell4_Dash_Exit'], next: ['Attack1_Frenzy', 'Attack2_Frenzy', 'Attack3_Frenzy'] },
  camille: { cast: ['Spell20', 'Spell2toIdle'] },
  'dr-mundo': { cast: ['Spell4Idle'] }, 'dr-mundo-pumped': { cast: ['Spell4Idle'] },
  evelynn: { cast: ['KDA3Spell4', 'Spell4OUT'] },
  ezreal: { cast: ['EL2Spell1', 'EL2Spell2', 'Spell2toIdle'] },
  gragas: { cast: ['Spell2Loop:.5', 'Spell2Winddown'], next: ['AttackPassive'] },
  gnar: { next: ['PentakillActIII_Spell1'] }, // every third attack: the boulder
  graves: { cast: ['skin05Spell3:.5'], next: ['skin05Spell1'] },
  jax: { cast: ['Spell1'] },
  jhin: { attack: ['Attack1', 'Attack5', 'Attack5', 'Attack5'], next: ['Attack4'], risen: ['Spell4Shooting'] }, // duel BV1vgUYzsEg1 1135-1138: upright, twice bent forward, then the fourth; once the violins stay he shoots kneeling with the long rifle (BV1TYUUzREKJ 8.4-11.3)
  jinx: { cast: ['Spell_Intro=.67', 'Spell_Loop~', 'Spell_Exit'] },
  'k-sante': { cast: ['Spell2_Enter=.25', 'Spell2_Dash:.4', '2Spell1A'] },
  'k-sante-allout': { cast: ['Spell2_Enter_AllOut=.25', 'Spell2_Dash:.4', 'Spell1_A_AllOut'] },
  katarina: { cast: ['katarinaspell4:.45', 'katarinaattack2:.6'] }, // she twirls, then stabs
  kayle: { cast: ['KayleEvolve1:.49'], later: ['kaylespell4=.2@0-.2', 'kaylespell4=.5@.2-.51', 'kaylespell4=.35@.51-.7', 'SpelltoIdle:.4'], attack: ['Attack3fast', 'Attack4fast', 'AttackRangedfast1', 'AttackRangedfast2'] }, // cd_kayle19_begincast, _launchallswords, _attack
  'lee-sin': { cast: ['AS_Spell4=.4', 'AS_Spell1=.4', 'AS_Spell3:.5', 'AS_Spell2:.4'] },
  locke: { cast: ['Spell1R:.27', 'Spell1L:.27', 'Spell1R:.6'] },
  malzahar: { cast: ['06spell4~'] },
  mel: { cast: ['RnBSpell'] },
  mordekaiser: { cast: ['Spell3Cast:1.48'], next: ['AS_Spell1', 'AS_Spell1Short'], close: true, way: { AS_Spell1: 'AS_Spell1toIdle', AS_Spell1Short: 'AS_Spell1ShorttoIdle1' }, // he slams for the rest of the fight
    star3: ['Spell4cast=.5', 'Spell4casttoIdle:.717', ...[1, 2, 3].flatMap(() => ['AS_Spell1Short=.72', 'AS_Spell1ShorttoIdle1:1.001']), 'AS_Spell1=.8', 'AS_Spell1toIdle'] },
  'nidalee-cougar': { cast: ['Spell2=.3', 'Spell2=.3', 'Spell2=.3', 'Spell2=.4'] }, // four pounces
  'nunu-and-willump': { cast: ['AttackBloodboil02out'] }, // three stars: up goes the ball. Until then he pushes it: Spell2 (battle-stage.js rolls)
  pyke: { cast: ['QuellerSpell4'] },
  qiyana: { cast: ['BaseSpell2'] },
  rakan: { cast: ['Wdash:.3', 'Wactivate'] },
  rell: { cast: ['BipedSpell4Cast', 'BipedSpell4End'] },
  'renata-glasc': { cast: ['Spell1Activate:.5', 'Spell1FlingBack', 'Spell1FlingBackINTOIdle:.5'] },
  renekton: { cast: ['poolpartyspell4=.5', 'renektonspell1'] },
  samira: { cast: ['Spell4Start='] },
  seraphine: { cast: ['Spell2passive=', 'Spell2passivetoidle'] }, // she leaps up once, stays there while she sings, and lands
  sett: { cast: ['Spell1A:.35', 'Spell1B:.6', 'Spell1BINTOIdle'] },
  smeech: { cast: ['SpellAntic', 'JazzSpell:.4', 'SpellAtkLeft:.6'] },
  swain: { cast: ['DemonWindup'] },
  'swain-demon': { cast: ['DemonTrigger'] },
  taliyah: { cast: ['Spell10=1.3'], third: ['Spell4toRun', 'Spell4Run:.4', 'Spell4JumpOffRun'] },
  thresh: { cast: ['RaiderSpell4:.5', 'RaiderCastAnimP2~'] },
  vayne: { cast: ['Spell1Ult'], next: ['AttackUlt'] },
  viego: { cast: ['Spell2Dash', 'Spell2Dashtoidle'] },
  wukong: { cast: ['spell2'] },
  xayah: { cast: ['Spell4base=.5@0-.304', 'Spell4base=.61@.304-1.051', 'Spell4base=.39@1.051-1.1', 'Spell42idle=.62@0-1.5'] }, // cd_xayah19_castanim: up, slowly round, a long hover while the feathers leave, down
  yasuo: { cast: ['2_Spell3=.87'], third: ['2_spell4'], attack: ['2Attack1', '2Attack2', '2_Attack4'] }, // cd_yasuo19_basespell; BV1fGUzz7Egh 1.4-2.5: up at once, down .92 s later
  yone: { cast: ['Spell3BodyIn=.3', 'Spell3BodyLoop~', 'Spell3end2:.5'] },
  yunara: { next: ['Spell1Attack1'] },
  yuumi: { cast: ['DiscSpell_L'] },
  zac: { cast: ['spell3windup=2', 'spell3back'] },
  zeri: { cast: ['Spell3VaultMed:.45', 'Spell1Var~'] },
  zoe: { cast: ['Spell1180:.45', 'Spell1bbase', 'Spell1toIdle:.5'] },
};
const find = (clips, end) => clips.find(c => c.name.endsWith(end)) || clips.find(c => c.name.toLowerCase().endsWith(end.toLowerCase()));
const steps = (clips, list) => { const out = []; for (const s of list || []) { const [, name, how, sec, from, to] = s.match(/^(.+?)(?:([:=~])([\d.]*))?(?:@([\d.]+)-([\d.]+))?$/), clip = find(clips, name); if (!clip) return null; out.push({ clip, how: how || '', sec: +sec || 0, ...(to ? { from: +from, to: +to } : {}) }); } return out.length ? out : null; };
/* Many attacks come in pieces: the swing up to the blow (about 0.3 s), then the blow and the way back as clips of their own (Attack1GunStart → Attack1GunHit → Attack1GunINTOIdle).
   Each swing with the pieces that go on from it, found by the names */
const PART = /^(.*?attack)0*(\d*)([a-z]*)/, part = c => { const n = c.name.toLowerCase().replace(/_portedfrombase\d*$/, '').replace(/^a[sc]_/, '').replace(/_/g, ''), m = n.match(PART); return m && { of: m[1], n: m[2] || n.match(/idle(\d+)$/)?.[1] || '', end: m[3] }; };
export function goesOn(clips, clip) {
  const a = part(clip); if (!a || /idle|(end|hit|mid)$/.test(a.end)) return []; const same = clips.map(c => [c, part(c)]).filter(([c, p]) => c !== clip && p && p.of === a.of && p.n === a.n), one = r => same.find(([, p]) => r.test(p.end))?.[0];
  return [one(/mid$/), one(/hit$/), one(/toidle/) || one(/end$/)].filter(Boolean);
}
export function pickClips(clips, id) {
  const TO = /to_?(idle|run)|into|recall/i, mine = PLAY[id] || {};
  const base = n => clips.find(c => new RegExp('^' + n + '_?Base$', 'i').test(c.name)); // tacticians
  const idle = base('Idle') || choose(clips, /idle/i, /to_?idle|into|idle_?\d*_?in\d*$|spell|aggro/i)[0] || choose(clips, /idle/i)[0] || clips[0];
  const run = base('Run') || choose(clips, /run|walk|gallop/i, /spell|to_?run|idle|windup|recall/i)[0];
  let attack = choose(clips, /attack|auto|atk\d/i, /to_?idle|into|start$|end$|mid$|hit$|passive|tumble|ult|frenzy|spell|toidle/i);
  if (!attack.length) attack = choose(clips, /attack|crit/i, TO);
  if (attack.some(c => goesOn(clips, c).length)) attack = attack.filter(c => goesOn(clips, c).length); // a swing without its way back would break off
  attack = mine.attack?.every(n => find(clips, n)) ? mine.attack.map(n => find(clips, n)) : attack.slice(0, 2); const after = new Map([...attack, ...(mine.next || []).map(n => find(clips, n)).filter(Boolean)].map(c => [c, mine.way?.[c.name] ? [find(clips, mine.way[c.name])].filter(Boolean) : goesOn(clips, c)]));
  const one = choose(clips, /spell|cast/i, /idle|run|loop|recall|out$|winddown|back|end$|windup|dash/i)[0] || choose(clips, /spell|channel/i, TO)[0];
  const cast = steps(clips, mine.cast) || (one && !mine.next ? [{ clip: one, how: '', sec: 0 }] : null), third = steps(clips, mine.third), star3 = steps(clips, mine.star3), later = steps(clips, mine.later), next = (mine.next || []).map(n => find(clips, n)).filter(Boolean), risen = (mine.risen || []).map(n => find(clips, n)).filter(Boolean);
  const death = choose(clips, /death/i)[0];
  const dance = choose(clips, /dance\d*_?loop/i)[0] || choose(clips, /dance/i, /_?in$|intro|start/i)[0] || choose(clips, /celebrat/i)[0];
  const short = [...mine.cast || [], ...mine.third || [], ...mine.star3 || [], ...mine.later || [], ...mine.next || [], ...mine.attack || [], ...mine.risen || [], ...Object.values(mine.way || {})].some(s => !find(clips, s.replace(/[:=~][\d.]*(@.*)?$/, ''))) || !attack.length || attack.some(c => c.duration < 0.6 && !after.get(c).length); // some of its clips are in the other file
  return { idle, run, attack, after, cast, third, star3, later, next, risen, close: mine.close, short, death, dance, blows: BLOWS[id] };
}
/* The other file has come: only what was missing changes */
export const repick = (picked, clips, id) => { const { cast, third, star3, next, risen, short, attack, after } = pickClips(clips, id); Object.assign(picked, { cast, third, star3, next, risen, short, attack, after }); };
/* Every clip a pick stands for: what the first file must hold */
export const clipsOf = p => [p.idle, p.run, p.death, ...p.attack, ...p.next, ...[...p.cast || [], ...p.third || [], ...p.later || []].map(s => s.clip)].filter(Boolean);
