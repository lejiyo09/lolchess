/* Which clips of a model the battle uses. Shared with tools/pack_models.mjs, which puts exactly these in the file the battle loads. */
const choose = (clips, want, not) => clips.filter(c => want.test(c.name) && !(not && not.test(c.name)));
export function pickClips(clips) {
  const TO = /to_?(idle|run)|into|recall/i;
  const idle = choose(clips, /idle/i, /to_?idle|into|idle_?\d*_?in\d*$|spell|aggro/i)[0] || choose(clips, /idle/i)[0] || clips[0];
  const run = choose(clips, /run|walk|gallop/i, /spell|to_?run|idle|windup|recall/i)[0];
  let attack = choose(clips, /attack|auto/i, /to_?idle|into|end$|mid$|hit$|passive|tumble|ult|frenzy|spell|toidle/i);
  if (!attack.length) attack = choose(clips, /attack|crit/i, TO);
  const cast = choose(clips, /spell|cast/i, /idle|run|loop|recall|out$|winddown|back|end$|windup|dash/i)[0] || choose(clips, /spell|channel/i, TO)[0];
  const death = choose(clips, /death/i)[0];
  const dance = choose(clips, /dance_?loop/i)[0] || choose(clips, /dance/i, /_?in$|intro|start/i)[0] || choose(clips, /celebrat/i)[0];
  return { idle, run, attack: attack.slice(0, 2), cast, death, dance };
}
