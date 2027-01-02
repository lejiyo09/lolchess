import { BLOWS } from './blows.js';
/* Which clips of a model the battle uses. Shared with tools/pack_models.mjs, which puts exactly these in the file the battle loads. */
const choose = (clips, want, not) => clips.filter(c => want.test(c.name) && !(not && not.test(c.name)));
/* Abilities of more than one clip, or whose clip cannot be told from its name. The files hold only what the game uses for the champion in Teamfight Tactics;
   the order follows the names (in → loop → out) and the ability's text. A clip is given by the end of its name, then how long:
     nothing: its own length · ':0.4': cut after so many seconds · '=0.4': squeezed or stretched into them · '~': again and again until the cast is over · '=': once, over the whole cast; '@.3-1' behind it: only that stretch of the clip
   next: attacks changed by the ability or a passive; third: every third cast; star3: the cast at three stars; way: how a swing goes on where the names do not say it;
   close: the second of next is for a target beside it, the first for one further away */
const PLAY = {
  // times and stretches of the client's own cd_…_castanim, _spell
  aphelios: { cast: ['DSpell1=.45@0-.557', 'DSpell1B=.15@0-.153', 'DSpell1B=.31@.153-.203', 'DSpell1B=.32@.203-.528', 'DSpell1B=.17@.528-.63', 'DSpell1BtoIdle=.26@0-.227', 'ESpell1=.53@.155-.336'] },
  yorick: { cast: ['Recall=.37@.219-.483', 'Recall=1.48@1.592-2.637', 'Recall=.84@2.637-2.774'] },
  nasus: { cast: ['Spell3Full=.15@0-.312', 'Spell3Full=.36@.312-.676', 'RecallLeadin=.59@.412-1', 'RecallWinddown=.89'] },
  lux: { cast: ['RecallSpell=.37@3.865-4.609', 'RecallSpell=.6@4.867-5.867', 'RecallSpell=.4@5.867-6.822'] },
  janna: { cast: ['UltWindup=.4', 'UltLoop=.6@0-.482', 'UltWinddown=.5'] },
  vladimir: { cast: ['spell1=.95@.175-1.136'], fifth: ['spell3cast=.46@0-.46', 'laugh=1.35@3.41-4.636'] },
  vi: { cast: ['ViSpell3=.55@0-.7', 'Skin11Attack3=.15@0-.175', 'Skin11Attack3=.4@.175-1.16', 'ViSpell3=.55@0-.7', 'Skin11Attack3=.15@0-.175', 'Skin11Attack3=.4@.175-1.16', 'ViSpell3=.55@0-.7', 'Skin11Recall=.4@0-.47'] },
  'baron-nashor': { cast: ['YordleSpell1=1.92@.5-2.5'] },
  'akali-k-da': { cast: ['Spell4Dash1Hit=.33', 'Spell3DashSpraycan~', 'Spell3ToIdle'], third: ['Spell4Dash1Hit=.33', 'Spell3DashSpraycan:.4', 'AkaliKDA3Spell3=.45@0-.452', 'AkaliKDA3Spell3=.14@.452-.496', 'AkaliKDA3Spell3=.21@.496-.77', 'Spell3ToIdle=.21@.306-.623'] },
  'akali-true-damage': { cast: ['Spell4Dash1Hit=.5@0-.53', 'Damage2Spell1=.2@.4-.9', 'Spell4Dash2=.8', 'Damage2Spell3=1.33'] },
  alune: { cast: ['SpellCharge=.7@0-.867', 'SpellFire=.6@0-.421'] },
  amumu: { cast: ['amumuspell4'] },
  ashe: { cast: ['Spell1IN'], next: ['Skin43Spell1'] },
  aurora: { cast: ['Spell4_E=', 'Crit:.6'] },
  briar: { cast: ['Spell4_Dash_Enter=.56@.5-1.5', 'Spell4_Dash_Exit=.23@0-.25', 'Spell4_Dash_Exit=.48@.25-.667'], next: ['Attack1_Frenzy', 'Attack2_Frenzy', 'Attack3_Frenzy'] },
  camille: { cast: ['Spell20', 'Spell2toIdle'] },
  'dr-mundo': { cast: ['Spell4Idle'] }, 'dr-mundo-pumped': { cast: ['Spell4Idle'] },
  evelynn: { cast: ['KDA3Spell4', 'Spell4OUT'] },
  ezreal: { cast: ['EL2Spell1', 'EL2Spell2', 'Spell2toIdle'] },
  gragas: { cast: ['Spell2Loop:.5', 'Spell2Winddown'], next: ['AttackPassive'] },
  gwen: { cast: ['SparkRecall=.37@0-.8', 'SparkRecall=.84@2.6-4.3'] },
  gnar: { next: ['PentakillActIII_Spell1'] }, // every third attack: the boulder
  graves: { cast: ['skin05Spell3:.5'], next: ['skin05Spell1'] },
  jax: { cast: ['Spell1'] },
  jhin: { attack: ['Attack1', 'Attack5', 'Attack5', 'Attack5'], next: ['Attack4'], risen: ['Spell4Shooting'] }, // duel BV1vgUYzsEg1 1135-1138: upright, twice bent forward, then the fourth; once the violins stay he shoots kneeling with the long rifle (BV1TYUUzREKJ 8.4-11.3)
  jinx: { cast: ['Spell_Intro=.67', 'Spell_Loop~', 'Spell_Exit'] },
  'k-sante': { cast: ['Spell2_Enter=.25', 'Spell2_Dash:.28', '2Spell1A'] },
  'k-sante-allout': { cast: ['Spell2_Enter_AllOut=.25', 'Spell2_Dash:.4', 'Spell1_A_AllOut'] },
  katarina: { cast: ['katarinaspell4:.7', 'katarinaattack2:.7'] }, // she twirls, then stabs
  kayle: { cast: ['KayleEvolve1:.49'], later: ['kaylespell4=.2@0-.2', 'kaylespell4=.5@.2-.51', 'kaylespell4=.35@.51-.7', 'SpelltoIdle:.4'], attack: ['Attack3fast', 'Attack4fast', 'AttackRangedfast1', 'AttackRangedfast2'] }, // cd_kayle19_begincast, _launchallswords, _attack
  'lee-sin': { cast: ['AS_Spell3=.48@0-.53', 'AS_Spell3=.19@.83-1.1', 'AS_Spell4=.16@0-.185', 'AS_Spell4=.16@.362-.541', 'AS_Spell4=.19@.362-.541', 'AS_Spell4=.27@.362-.6', 'AS_Spell1=.37', 'Spell1toIdle=.76@0-.758'], star3: Array.from({ length: 13 }, () => ['AS_Spell3=.15@.1-.53', 'AS_Spell4=.18@.1-.6', 'AS_Spell1=.17']).flat() },
  locke: { cast: ['Spell1R=.37@0-.36', 'Spell1L=.32@0-.369', 'Spell1R=.35@.135-.36', 'Spell3Cast=.43', 'Spell3Blink=.37@0-.317'] },
  malzahar: { cast: ['06spell4~'] },
  mel: { cast: ['RnBSpell'] },
  mordekaiser: { cast: ['Spell3Cast:1.48'], next: ['AS_Spell1', 'AS_Spell1Short'], close: true, way: { AS_Spell1: 'AS_Spell1toIdle', AS_Spell1Short: 'AS_Spell1ShorttoIdle1' }, // he slams for the rest of the fight
    star3: ['Spell4cast=.5', 'Spell4casttoIdle:.717', ...[1, 2, 3].flatMap(() => ['AS_Spell1Short=.72', 'AS_Spell1ShorttoIdle1:1.001']), 'AS_Spell1=.8', 'AS_Spell1toIdle'] },
  nidalee: { cast: ['LaIlusionRecall=.69@0-.85', 'AS_spell1=.79@.13-1.3'] },
  'nidalee-cougar': { cast: ['CougarRecall=.43@7.38-8.315', 'CougarRecall=.45@7.38-8.315', 'CougarRecall=.47@7.38-8.315', 'CougarRecall=.6@7.38-8.315'], star3: Array(30).fill('CougarRecall=.547@7.38-8.315') }, // four pounces
  'nunu-and-willump': { cast: ['AttackBloodboil02out'] }, // three stars: up goes the ball. Until then he pushes it: Spell2 (battle-stage.js rolls)
  pyke: { cast: ['QuellerSpell4'] },
  qiyana: { cast: ['BaseSpell2'] },
  rakan: { cast: ['Wdash=.35@.125-.46', 'Wactivate=1.13'] },
  rell: { cast: ['BipedSpell4Cast', 'BipedSpell4End'] },
  'renata-glasc': { cast: ['Spell1Activate:.5', 'Spell1FlingBack', 'Spell1FlingBackINTOIdle:.5'] },
  renekton: { cast: ['poolpartyspell4=.5', 'renektonspell1'] },
  samira: { cast: ['Spell4Start='] },
  seraphine: { cast: ['Spell2passive=', 'Spell2passivetoidle'] }, // she leaps up once, stays there while she sings, and lands
  sett: { cast: ['Spell3Start=.2', 'Spell3Both=.37', 'Spell1A=.43@0-1.549', 'Spell1B=.59@.312-.95', 'Spell1BINTOIdle=.61@0-1.018'] },
  'sona-ionic-spark': { cast: ['ChangeForm_Intro=.76', 'ChangeForm_Exit=1.94'] }, 'sona-pentakill': { cast: ['ChangeForm_Entry=.8', 'ChangeForm_Exit=1.9'] }, 'sona-true-damage': { cast: ['Remix1Spell4=1.06@0-.325', 'Remix1Spell4=1.64@.325-1.63'] }, 'sona-k-da': { cast: ['Genre2Recall=.83@1.916-3.546', 'ChangeFormExit=1.27'] },
  smeech: { cast: ['SpellSpin=.8@.395-1.175', 'SpellSpin=.29@1.175-2', 'SpellAntic=.09', 'JazzSpell=.34', 'SpellAtkLeft=.4@0-.6', 'SpellAtkLeft=.58@0-.8'] },
  swain: { cast: ['DemonWindup'] },
  'swain-demon': { cast: ['DemonTrigger'] },
  taliyah: { cast: ['Spell10=1.91'], third: ['Spell4toRun=.46@0-.45', 'taliyahrecall=.84@6.8-8.667', 'Spell4Run:.4', 'Spell4JumpOffRun'], star3: ['Spell4toRun=.46@0-.45', 'taliyahrecall=.84@6.8-8.667', 'Spell4Run:.4', 'Spell4JumpOffRun'] },
  thresh: { cast: ['RaiderSpell4:.5', 'RaiderCastAnimP2~'] },
  vayne: { cast: ['Spell1Ult'], next: ['AttackUlt'] },
  viego: { cast: ['Spell2Dash', 'Spell2Dashtoidle'] },
  wukong: { cast: ['spell2'] },
  xayah: { cast: ['Spell4base=.5@0-.304', 'Spell4base=.61@.304-1.051', 'Spell4base=.39@1.051-1.1', 'Spell42idle=.62@0-1.5'] }, // cd_xayah19_castanim: up, slowly round, a long hover while the feathers leave, down
  yasuo: { cast: ['2_Spell3=.87'], third: ['2_spell4'], attack: ['2Attack1', '2Attack2', '2_Attack4'] }, // cd_yasuo19_basespell; BV1fGUzz7Egh 1.4-2.5: up at once, down .92 s later
  yone: { cast: ['Spell3BodyIn=.3', 'Spell3BodyLoop~', 'Spell3end1=.29', 'Spell3end2=.19@0-.225', 'Spell3end2=.23@.225-.989'] },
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
  const cast = steps(clips, mine.cast) || (one && !mine.next ? [{ clip: one, how: '', sec: 0 }] : null), third = steps(clips, mine.third), fifth = steps(clips, mine.fifth), star3 = steps(clips, mine.star3), later = steps(clips, mine.later), next = (mine.next || []).map(n => find(clips, n)).filter(Boolean), risen = (mine.risen || []).map(n => find(clips, n)).filter(Boolean);
  const death = choose(clips, /death/i)[0];
  const dance = choose(clips, /dance\d*_?loop/i)[0] || choose(clips, /dance/i, /_?in$|intro|start/i)[0] || choose(clips, /celebrat/i)[0];
  const short = [...mine.cast || [], ...mine.third || [], ...mine.fifth || [], ...mine.star3 || [], ...mine.later || [], ...mine.next || [], ...mine.attack || [], ...mine.risen || [], ...Object.values(mine.way || {})].some(s => !find(clips, s.replace(/[:=~][\d.]*(@.*)?$/, ''))) || !attack.length || attack.some(c => c.duration < 0.6 && !after.get(c).length); // some of its clips are in the other file
  return { idle, run, attack, after, cast, third, fifth, star3, later, next, risen, close: mine.close, short, death, dance, blows: BLOWS[id] };
}
/* The other file has come: only what was missing changes */
export const repick = (picked, clips, id) => { const { cast, third, fifth, star3, next, risen, short, attack, after } = pickClips(clips, id); Object.assign(picked, { cast, third, fifth, star3, next, risen, short, attack, after }); };
/* Every clip a pick stands for: what the first file must hold */
export const clipsOf = p => [p.idle, p.run, p.death, ...p.attack, ...p.next, ...[...p.cast || [], ...p.third || [], ...p.fifth || [], ...p.later || []].map(s => s.clip)].filter(Boolean);
