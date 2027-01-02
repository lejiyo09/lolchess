/* Battle engine — real-time hex auto-battle for the Game Simulator (training model built on real Set 19 numbers).

   From the data (official text / CommunityDragon numbers):
   • champion base stats (HP / AD / AS / armor / MR / range / mana start & cost) and role (Tank / Fighter / Caster …)
   • every champion's ability is scripted in js/abilities.js (shape of the ability); all its numbers are read from the
     ability text. Champions without a script fall back to a generic text parser (damage parts, heal, shield, stun).
   • all 36 completed items: stat line + the passive in the item text (Guinsoo, Titan, Bloodthirster, Sterak, Edge of
     Night, Protector's Vow, Crownguard, Morello / Red Buff / Sunfire burn + wound, Last Whisper / Evenshroud sunder,
     Void Staff / Ionic Spark shred, Gargoyle, Bramble, Dragon's Claw, Spirit Visage, Steadfast, Hand of Justice,
     Gunblade, Kraken, Nashor, Shojin, Blue Buff, Quicksilver, Striker's Flail, Archangel, Rabadon, Deathblade,
     Giant Slayer, Adaptive Helm, IE / JG precision, Thief's Gloves)
   • trait tiers: team part vs. member part ("Your team gains 15 Armor… Bodyguards gain more", "AP 12%, AP 25% for
     Arcanists"), Jazz per active trait, Gu Feng per player level, Juggernaut / Slayer missing-Health scaling,
     Swiftstriker stacks, Prodigy mana regen, Choreographer rows, Hitmaker big shots, Renegade precision, Trickshot
     ricochet, True Damage bonus true damage, R&B ability damage reduction, Disco team regen
   From LoL Wiki (TFT:Mana, TFT:Champion, TFT:Critical strike):
   • mana per attack by role: Assassin / Marksman / Fighter 10, Caster 7, Tank 5; only Tanks gain mana from damage
     taken (1 % pre + 3 % post mitigation, max 42.5); 1 s mana lock after a cast; overflow mana carries over
   • target: the enemy reached with the fewest steps around the units in the way; at equal distance Tanks come first and Assassins last. It is looked up
     again after every hex walked until the first one is in range, then kept: crowd control does not change it (patch 18.1). When it leaves range, another
     enemy in range is taken, else it is followed for 1 hex (patch 17.1)
   • 25 % base crit, +40 % bonus crit damage; crit chance above 100 % turns into crit damage
   Model (not data): 1 hex per 0.5 s, 0.5 s cast time, star scaling HP ×1.8 / AD ×1.5, Specialist mana per attack 10,
   "briefly" untargetable = 1 s, 30 s combat + 15 s overtime (damage +25 %/s stacking), then draw.

   Board: 8 rows × 7 cols. Rows 0-3 = enemy (row 3 = enemy front line), rows 4-7 = player (row 4 = player front line).
   Player pos p (row r = p/7, col c) → (4 + r, c). Enemy pos → (3 - r, 6 - c) (the opponent's board is rotated). */
'use strict';
(function (TL) {
  const DT = 0.1, MOVE_T = 212 / 550 /* a hex at 550 units a second (LoL Wiki) */, MAX_T = 120, OT = 30, CAST_T = 0.5, MANA_LOCK = 1, AFTER = 0.3;
  /* Read off the mana bars of Jax, Katarina and Qiyana (BV1vgUYzsEg1 564-598, shown at twice the speed): no Mana for a second from the start of the cast on; the time between two attacks runs on during the cast,
     and if one has come due, it follows about a third of its time after the cast; the cast itself waits 0.3 s after the attack that filled the bar */
  /* client (Set_Shared/UnitLevelUp, CT_ThreeStarSpecialBonuses): a three-star 4-cost has 1000 Health more, a three-star 5-cost 5000 more and 25 mana a second */
  const hpOf = (ch, star) => (ch.stats?.hp || 500) * STAR_HP[star] + (star >= 3 ? ch.cost === 4 ? 1000 : ch.cost === 5 ? 5000 : 0 : 0);
  const STAR_HP = [1, 1, 1.8, 3.24, 5.83], STAR_AD = [1, 1, 1.5, 2.25, 3.375];
  const MANA_ATK = { Assassin: 10, Marksman: 10, Fighter: 10, Caster: 7, Tank: 5, Specialist: 10 };
  const cube = (r, c) => { const x = c - (r - (r & 1)) / 2; return [x, r, -x - r]; };
  const dist = (a, b) => { const p = cube(a.r, a.c), q = cube(b.r, b.c); return Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2])); };
  function nbrs(r, c) {
    const d = r & 1 ? [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]] : [[0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0]];
    return d.map(([a, b]) => [r + a, c + b]).filter(([y, x]) => y >= 0 && y < 8 && x >= 0 && x < 7);
  }
  const roleOf = ch => String(ch && ch.role || '').split(' ').pop() || 'Fighter';

  /* ---------- generic ability text → numbers (fallback for champions without a script) ---------- */
  const KICK = i => 6.45 + i * .07 + .1; // Lee Sin's shades: when the i-th of them kicks
  const num3 = s => s.split('/').map(Number);
  const abCache = {};
  const AREA = /adjacent|within\s+\d\s+hex|hex radius|radius|around|nearby|in a line|\bline\b|cone|wave|all enemies|enemies in|enemies hit|surrounding/i;
  function ability(ch) {
    if (abCache[ch.id]) return abCache[ch.id];
    const d = (ch.ability && ch.ability.desc) || '';
    const a = { parts: [], heal: null, healScale: 'AP', shield: null, hpGain: null, stun: 0, parsed: false, everyN: 0, tick: null, flatRed: null, onAtkHeal: null };
    const hasActive = d.includes('Active:');
    const pas = /^Passive:/.test(d) ? (hasActive ? d.slice(0, d.indexOf('Active:')) : d) : '';
    const act = hasActive ? d.slice(d.indexOf('Active:')) : (pas ? '' : d);
    const re = /\b(AD AP|AP AD|AD|AP)\s+([\d.]+\/[\d.]+\/[\d.]+)(?:\s+(magic|physical|true))?\s+damage/g; let prevEnd = 0, lastType = 'magic';
    const ms = [...act.matchAll(re)];
    ms.forEach((m, i) => {
      const sStart = Math.max(act.lastIndexOf('.', m.index) + 1, prevEnd); const nextIdx = ms[i + 1] ? ms[i + 1].index : act.length;
      const sEnd = Math.min(nextIdx, (act.indexOf('.', m.index + m[0].length) + 1) || act.length);
      const ctx = act.slice(sStart, m.index) + ' ' + act.slice(m.index + m[0].length, sEnd); prevEnd = m.index + m[0].length;
      const type = m[3] || lastType; lastType = type;
      const w = ctx.match(/within\s+(\d)\s+hex|(\d)\s+hex (?:radius|line|cone)/i);
      const area = /all enemies/i.test(ctx) ? 'all' : AREA.test(ctx) ? +(w ? (w[1] || w[2]) : 1) : 0;
      const before = act.slice(Math.max(0, m.index - 90), m.index);
      const hits = /\btwice\b/i.test(ctx + before) ? 2 : (+((before.match(/\b(\d)\s+(?:[a-z]+\s+){0,3}(?:that\s+)?each/i) || ctx.match(/\b(\d)\s+times/i) || [])[1]) || 1);
      a.parts.push({ v: num3(m[2]), scale: /AD AP|AP AD/.test(m[1]) ? 'ADAP' : m[1], type, area, hits: area ? 1 : hits });
    });
    const h = act.match(/[Hh]eal(?:s|ing)?(?: for)?\s+(?:Health\s+)?(AP|AD)?\s*(?:Health\s+)?([\d.]+\/[\d.]+\/[\d.]+)/); if (h) { a.heal = num3(h[2]); a.healScale = h[1] || 'AP'; }
    const sh = act.match(/(?:gain|grant)[^.]{0,30}?Shield[^.]{0,20}?(AP|AD)?\s*([\d.]+\/[\d.]+\/[\d.]+)|(AP|AD)?\s*([\d.]+\/[\d.]+\/[\d.]+)\s+Shield|Shield\s+(AP|AD)?\s*([\d.]+\/[\d.]+\/[\d.]+)/);
    if (sh) a.shield = num3(sh[2] || sh[4] || sh[6]);
    const hg = act.match(/gain(?:ing|s)?\s+(?:AP\s+)?([\d.]+\/[\d.]+\/[\d.]+)\s+(?:bonus\s+)?Health/i); if (hg && !h) a.hpGain = num3(hg[1]);
    const st = act.match(/[Ss]tun(?:s|ning)?[^.]{0,60}?for\s+([\d.]+)/); if (st) a.stun = +st[1];
    const P = pas || (ch.ability && !ch.ability.manaCost ? d : '');
    let x;
    if ((x = d.match(/[Ee]very (\d)(?:rd|nd|th) attack/)) && (ch.ability?.manaCost || 0) <= 5) a.everyN = +x[1];
    if ((x = P.match(/[Ee]very (?:(\d+(?:\.\d+)?) )?seconds?,[^.]*?(?:AP|AD)\s+([\d.]+\/[\d.]+\/[\d.]+)\s+(magic|physical|true)? ?damage/))) a.tick = { every: +(x[1] || 1), v: num3(x[2]), type: x[3] || 'magic', area: /adjacent|nearby|around/i.test(P) ? 1 : 0 };
    if ((x = P.match(/[Rr]educe all incoming damage by\s+(?:AP\s+)?([\d.]+\/[\d.]+\/[\d.]+)/))) a.flatRed = num3(x[1]);
    if ((x = P.match(/[Oo]n attack, heal\s+(?:Health\s+)?(?:AP\s+)?([\d.]+\/[\d.]+\/[\d.]+)/))) a.onAtkHeal = num3(x[1]);
    a.parsed = !!(a.parts.length || a.heal || a.shield || a.hpGain || a.tick || a.everyN || a.flatRed || a.onAtkHeal);
    return (abCache[ch.id] = a);
  }
  const numCache = {};
  function numsOf(ch) { // every x/y/z number of the ability text with its scaling words, in text order (used by js/abilities.js)
    const key = ch.hero ? ch.id + '!' : ch.id; if (numCache[key]) return numCache[key]; const d = (ch.ability && ch.ability.desc) || '';
    return (numCache[key] = [...d.matchAll(/((?:(?:AD|AP|Health|Armor|MR)\s+)*)([\d.]+%?\/[\d.]+%?\/[\d.]+%?)/g)].map((m, i) => ({ lab: m[1].trim(), v: m[2].split('/').map(parseFloat), terms: ch.ability?.terms?.[i] })));
  }

  /* ---------- items: stat line + passive from the item text ---------- */
  const KO = [['공격력', 'adp'], ['주문력', 'ap'], ['공격 속도', 'as'], ['치명타 확률', 'crit'], ['방어력', 'armor'], ['마법 저항력', 'mr'], ['체력', 'hp'], ['마나 재생', 'manaRegen'], ['마나', 'mana'], ['피해 증폭', 'amp'], ['내구력', 'dr'], ['모든 피해 흡혈', 'vamp']];
  const itCache = {};
  function itemFx(id) {
    if (itCache[id]) return itCache[id];
    const it = TL.data.item(id); const fx = { adp: 0, ap: 0, as: 0, crit: 0, armor: 0, mr: 0, hp: 0, mana: 0, manaRegen: 0, amp: 0, dr: 0, vamp: 0, hpPct: 0, manaOnAtk: 0, asRamp: 0, precision: false };
    if (it) {
      String((it && it.stats) || '').split(',').forEach(part => { const k = KO.find(([ko]) => part.includes(ko)); const v = parseFloat((part.match(/[-+]?[\d.]+/) || [0])[0]); if (k && !isNaN(v)) fx[k[1]] += v; });
      const d = (it && it.description) || '';
      let m = d.match(/(?:^|\. )Gain (\d+)% max Health/); if (m && !/At full stacks/.test(d.slice(0, m.index + 1))) fx.hpPct += +m[1];
      m = d.match(/Attacks grant (\d+) bonus Mana/); if (m) fx.manaOnAtk += +m[1];
      m = d.match(/Gain (\d+)% stacking Attack Speed every second/); if (m) fx.asRamp += +m[1];
      if (/Precision/.test(d)) fx.precision = true;
    }
    return (itCache[id] = fx);
  }
  const hasIt = (u, id) => u.items.includes(id);
  const emb = (u, trait) => u.items.includes(trait + '-emblem');
  const nIt = (u, id) => u.items.filter(i => i === id).length;
  /* The yellow number under an item on the unit bar: attack speed gained by Guinsoo's Rageblade in %, stacks of Titan's Resolve and Kraken's Fury */
  /* An item and its Radiant version in one line: iv(u, 'sunfire-cape', 1, 2) is 1 with the normal one, 2 with the Radiant one, 0 without */
  const RADIANT = { crownguard: 'prismatic-crownguard' }, rad = id => RADIANT[id] || 'radiant-' + id, iv = (u, id, a, b) => hasIt(u, rad(id)) ? b : hasIt(u, id) ? a : 0;
  const COUNT = { 'guinsoos-rageblade': u => 7 * (u.st.sec || 0), 'radiant-guinsoos-rageblade': u => 16 * (u.st.sec || 0), 'titans-resolve': u => u.st.titan, 'krakens-fury': u => u.st.kraken, 'radiant-titans-resolve': u => u.st.titan, 'radiant-krakens-fury': u => u.st.kraken,
    'radiant-quicksilver': u => 6 * (u.st.sec || 0), flickerblades: u => u.st.flick || 0, 'moguls-mail': u => u.st.mogul || 0 };
  const countsOf = u => (u.st ? u.items.slice(0, 3).filter(i => COUNT[i]).map(i => COUNT[i](u)) : []);

  /* ---------- traits ---------- */
  function traitFx(effect) { // plain stat words of a trait tier → stat bonus
    const e = String(effect || ''); const fx = {}; let m;
    if ((m = e.match(/(?:^|[;,.]\s*)Health\s+(\d+)(%?)/))) fx[m[2] ? 'hpPct' : 'hp'] = +m[1];
    if ((m = e.match(/(\d+(?:\.\d+)?)% Health/))) fx.hpPct = +m[1];
    if ((m = e.match(/Attack Speed\s+(\d+)%/))) fx.as = +m[1];
    if ((m = e.match(/Armor MR\s+(\d+)/))) { fx.armor = +m[1]; fx.mr = +m[1]; }
    else { if ((m = e.match(/Armor\s+(\d+)/))) fx.armor = +m[1]; if ((m = e.match(/Magic Resist\s+(\d+)/))) fx.mr = +m[1]; }
    if ((m = e.match(/Damage Amp\s+(\d+(?:\.\d+)?)%|(\d+(?:\.\d+)?)% Damage Amp/))) fx.amp = +(m[1] || m[2]);
    if ((m = e.match(/AD AP\s+(\d+)%|(\d+)% AD AP/))) fx.adap = +(m[1] || m[2]);
    else { if ((m = e.match(/(?:^|[\s,;])AP\s+(\d+)%/))) fx.ap = +m[1]; if ((m = e.match(/(?:^|[\s,;])AD\s+(\d+)%/))) fx.adp = +m[1]; }
    if ((m = e.match(/Durability\s+(\d+)%(?:\s+to\s+Durability\s+(\d+)%)?|(\d+)% Durability/))) { fx.dr = +(m[1] || m[3]); if (m[2]) fx.drMax = +m[2]; }
    if ((m = e.match(/Omnivamp\s+(\d+)%/))) fx.vamp = +m[1];
    if ((m = e.match(/Crit Chance\s+(\d+)%/))) fx.crit = +m[1];
    if ((m = e.match(/Crit Damage\s+(\d+)%/))) fx.critDmg = +m[1];
    if ((m = e.match(/^(\d+) Shield/))) fx.shield = +m[1];
    if ((m = e.match(/Mana Regen\s+(\d+(?:\.\d+)?)/))) fx.manaRegen = +m[1];
    return fx;
  }
  function unitTraits(u, ch, collab) { const own = new Set(ch.traits); if ((collab && collab.includes(ch.id)) || (u.fx && u.fx.collab)) own.add('Collab'); (u.items || []).forEach(i => { const it = TL.data.item(i); if (it && it.grantsTrait) own.add(it.grantsTrait); }); return [...own]; }
  /* team-wide parts written in the trait description (numbers from the official text) */
  const TEAM = {
    bodyguard: { armor: 15, mr: 15 },  // "your team gains 15 Armor and Magic Resist. Bodyguards gain more."
    frontman: { hp: 100 },             // "Your team gains 100 Health. Frontmen gain more"
    swiftstriker: { as: 10 },          // "Your team gains 10% Attack Speed. Swiftstrikers gain more every 2 seconds, up to 5 times."
    prodigy: { manaRegen: 1 },         // "Your team gains 1 Mana Regen. Prodigies gain more."
  };
  const FAME = 175; // Illaoi's quest
  const starred = (o, star) => Array.isArray(o) ? o.map(x => starred(x, star)) : o && typeof o === 'object' ? o.s && Object.keys(o).length === 1 ? starred(o.s[Math.min(3, star || 1) - 1], star) : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, starred(v, star)])) : o; // a copy with the values of this star
  const NOSTAT = new Set(['country', 'record-mogul', 'synthwave', 'melodic-heart', 'mariachi', 'beat-master', 'k-da', 'rock', 'composer', 'illbeats', 'edm', 'indie', 'producer', '8-bit', 'boy-band', 'one-monster-band', 'hype-man']);
  function teamTraitFx(board, level, collab) {
    let list = []; try { list = TL.engine.traits(board.filter(x => !x.monster), { collab: collab || [] }); } catch (e) { return []; }
    const act = list.filter(t => t.active >= 0 && t.trait && t.trait.tiers && t.trait.tiers[t.active]);
    const nonUnique = act.filter(t => t.trait.type !== 'unique').length;
    return act.map(t => {
      const tr = t.trait, eff = tr.tiers[t.active].effect || '', id = tr.id; const o = { id, name: t.name, team: null, member: {}, special: null, count: t.count, tier: t.active, eff };
      const split = eff.match(/^(.*?),\s*(.*?)\s+for\s+\w+$/);
      if (split) { o.team = traitFx(split[1]); o.member = traitFx(split[2]); }
      else if (TEAM[id]) { o.team = TEAM[id]; o.member = traitFx(eff); if (id === 'frontman') { const m = eff.match(/Health (\d+)%, increased to Health (\d+)%/); if (m) o.special = { frontInc: +m[2] - +m[1], frontBase: +m[1] }; } }
      else if (id === 'jazz') {
        const base = t.active >= 2 ? (tr.tiers[t.active - 1]?.effect || '') : eff;
        const f = traitFx(base);
        o.team = { hpPct: (f.hpPct || 0) * nonUnique, amp: (f.amp || 0) * nonUnique };
        if (t.active >= 2) o.special = { jazzChampionBonus: 0.5 };
      }
      else if (id === 'gu-feng') { const L = level || 1; o.member = { adap: 2 * L, armor: 2 * L, mr: 2 * L, hpPct: t.active >= 1 ? 2 * L : 0 }; }
      else if (id === 'pentakill') { const m = eff.match(/(\d+)% AD AP/); o.member = { adap: m ? +m[1] : 0 }; }
      else if (id === 'hitmaker') { const m = eff.match(/(\d+) Big Shots?, AD (\d+)%/); o.member = { adp: 12 }; o.special = { bigShots: m ? +m[1] : 1, ad: m ? +m[2] : 0 }; }
      else if (id === 'choreographer') { const m = eff.match(/(\d+) Shield; Damage Amp (\d+)%/); o.special = { chShield: m ? +m[1] : 0, chAmp: m ? +m[2] : 0 }; }
      else if (id === 'trickshot') { const m = eff.match(/(\d+)% of previous damage/); o.special = { ricochet: m ? +m[1] : 0, bounces: /\b2 (?:ri\w+ets|bounces|times)|twice/i.test(eff) ? 2 : 1 }; }
      else if (id === 'true-damage') { const m = eff.match(/(\d+)% (?:bonus )?true damage/); o.special = { trueDmg: m ? +m[1] : 0 }; }
      else if (id === 'r-and-b') { const m = eff.match(/(\d+)% less damage from Abilities/); o.special = { abilityDr: m ? +m[1] : 0 }; o.team = {}; }
      else if (id === 'disco') { const m = eff.match(/heals for ([\d.]+)% max Health per second/); o.special = { regen: m ? +m[1] : 0 }; o.team = {}; }
      else if (id === 'heartsteel') { // trait text: each Heartsteel member on the board grants the team its bonus; 7: members gain an additional 140%
        const names = new Set(board.filter(x => !x.monster).map(x => TL.data.champ(x.champ)).filter(c => c && c.traits.includes(tr.name)).map(c => c.name.replace(/\s*\(.*\)$/, '')));
        const team = {}; String(tr.description || '').split(/\s(?=[A-Z][\w']+:)/).forEach(seg => { const m = seg.match(/^([\w' ]+):\s*(.+)$/); if (!m || !names.has(m[1].trim())) return; const f = traitFx(m[2].replace(/(\d+)% increased.*/, '')); Object.keys(f).forEach(k => { team[k] = (team[k] || 0) + f[k]; }); });
        o.team = team; if (t.active >= 3) { o.member = {}; Object.keys(team).forEach(k => { o.member[k] = team[k] * 2.4; }); }
      }
      else if (NOSTAT.has(id)) { o.member = {}; } // condition / threshold text, simulated as mechanics below — the numbers in it are not flat stats
      else if (id === 'collab') { const m = eff.match(/(\d+)%/); o.member = {}; o.special = { inspire: m ? +m[1] : 0 }; } // gained on inspiration
      else if (id === 'ionic-spark') { const m = eff.match(/Health (\d+)/); o.member = { hp: m ? +m[1] : /rush the stage/.test(eff) ? 1200 : 0 }; } // letters / gifts arrive during combat (traitSecond)
      else if (id === 'renegade') { o.member = { ...traitFx(eff), precision: true }; }
      else if (id === 'slayer') { o.member = { ...traitFx(eff), missingScale: true }; }
      else if (/your team|allies/i.test(eff)) o.team = traitFx(eff);
      else o.member = traitFx(eff);
      return o;
    });
  }

  /* ---------- units ---------- */
  function addStats(x, f, acc) {
    x.hp += f.hp || 0; acc.hpPct += f.hpPct || 0; acc.as += f.as || 0; x.armor += f.armor || 0; x.mr += f.mr || 0; x.amp += f.amp || 0;
    acc.adp += (f.adap || 0) + (f.adp || 0); x.ap += (f.adap || 0) + (f.ap || 0); x.dr += f.dr || 0; x.vamp += f.vamp || 0; x.crit += f.crit || 0; x.critDmg += f.critDmg || 0;
    x.shield0 += f.shield || 0; x.manaRegen += f.manaRegen || 0; if (f.drMax) x.drMax = f.drMax; if (f.precision) x.precision = true; if (f.missingScale) x.missingScale = true;
  }
  /* With its Hero Augment a champion has another role and another ability (js/aug-rules.js HEROES) */
  const heroOf = ch => { const v = ch.heroVariant, H = TL.augRules?.heroes[ch.id]; return !v || !H ? ch : { ...ch, id: ch.id, hero: H, role: v.role, stats: { ...ch.stats, range: H.range || ch.stats.range }, ability: { ...ch.ability, ...v.ability, terms: undefined, manaStart: H.mana?.[0] ?? ch.ability.manaStart, manaCost: H.mana?.[1] ?? ch.ability.manaCost } }; };
  function makeUnit(u, side, k, tfx, collab) {
    if (u.monster) { const m = u.monster, r0 = Math.floor(u.pos / 7), c0 = u.pos % 7;
      return { id: side[0] + k, champ: null, name: m.name, side, star: 1, cost: 1, role: 'Fighter', r: side === 'P' ? 4 + r0 : 3 - r0, c: side === 'P' ? c0 : 6 - c0, hp: m.hp, maxHp: m.hp, ad: m.ad, baseAd: m.ad, adp: 0, ap: 100, as: m.as, baseAs: m.as, asB: 0, armor: m.armor, mr: m.mr, range: m.range || 1,
        mana: 0, maxMana: 0, crit: Number.isFinite(m.crit) ? m.crit : 0, critDmg: Number.isFinite(m.critDmg) ? m.critDmg : 140, amp: 0, dr: 0, drBase0: 0, vamp: 0, shields: [], stun: 0, atkCd: 0.3, moveCd: 0, castLock: 0, manaLock: 0, asRamp: 0, manaOnAtk: 0, manaAtk: 10, manaRegen: 0, precision: false, items: [], ab: { parts: [], parsed: true }, nums: [], defType: 'physical', dealt: 0, taken: 0, alive: true, target: null, traits: [], monster: true, deb: {}, st: { atk: 0, casts: 0 }, flags: {} }; }
    let ch = TL.data.champ(u.champ); if (!ch || !ch.stats) return null; if (u.fx?.hero) ch = heroOf(ch);
    const st = ch.stats; const kdaT = (tfx || []).find(t => t.id === 'k-da'); const isBaron = ch.id === 'baron-nashor'; const girls = kdaT && /4-star/.test(kdaT.eff) && ch.traits.includes(kdaT.name); // K/DA GIRLS: members ascend to 4-star
    const star = girls ? 4 : Math.max(1, Math.min(4, u.star || 1));
    const pos = u.pos; const r0 = Math.floor(pos / 7), c0 = pos % 7; const role = roleOf(ch);
    let items = (u.items || []).filter(i => TL.data.item(i));
    if (items.includes('thiefs-gloves')) { // "Each round: Equip 2 random items"
      const pool = TL.data.items().filter(i => i.type === 'completed' && i.id !== 'thiefs-gloves').map(i => i.id); items = ['thiefs-gloves', ...(u.fx?.ideal?.length === 2 ? u.fx.ideal : [TL.pick(pool), TL.pick(pool)])];
    }
    if (items.includes('radiant-thiefs-gloves')) { // "Each round: Equip 2 random Radiant items"
      const pool = TL.data.items().filter(i => i.type === 'radiant' && /^radiant-|crownguard/.test(i.id) && !/gloves|chest/.test(i.id)).map(i => i.id); items = ['radiant-thiefs-gloves', ...(u.fx?.ideal?.length === 2 ? u.fx.ideal.map(i => TL.data.item('radiant-' + i) ? 'radiant-' + i : i) : [TL.pick(pool), TL.pick(pool)])];
    }
    const script = ch.hero ? { lock: ch.hero.lock || .7, cast: TL.clone(ch.hero.ops || [{ op: 'hero' }]) } : (TL.abilities && TL.abilities[ch.id]) ? starred(TL.abilities[ch.id], star) : null; // per-unit copy: battle state must never leak into the shared script
    const x = {
      id: side[0] + k, champ: ch.id, name: TL.data.name(ch), side, star, cost: ch.cost, role,
      r: side === 'P' ? 4 + r0 : 3 - r0, c: side === 'P' ? c0 : 6 - c0,
      hp: isBaron ? ([0, 2500, 4500, 8100][star] || 2500) : hpOf(ch, star), baseAd: isBaron ? ([0, 140, 210, 315][star] || 140) : (st.ad || 40) * STAR_AD[star], ad0: 0, ap: 100, baseAs: st.as || 0.7, armor: st.armor || 20, mr: st.mr || 20,
      range: Math.max(1, st.range || 1), mana: (ch.ability && ch.ability.manaStart) || 0, maxMana: (ch.ability && ch.ability.manaCost) || 0,
      crit: 25, critDmg: 140, amp: 0, dr: 0, vamp: 0, shields: [], shield0: 0, stun: 0, atkCd: 0.2 + Math.random() * 0.3, moveCd: role === 'Tank' || st.range <= 1 ? 0 : 0.15, castLock: 0, manaLock: 0, asRamp: 0, manaOnAtk: 0, manaAtk: MANA_ATK[role] || 10, manaRegen: star >= 3 && ch.cost === 5 ? 25 : 0, precision: false,
      items, ab: script ? { parts: [], parsed: true } : TL.clone(ability(ch)), script, nums: TL.clone(numsOf(ch)), defType: /^Attack/.test(ch.role || '') ? 'physical' : 'magic',
      dealt: 0, taken: 0, alive: true, target: null, traits: unitTraits(u, ch, collab), deb: {}, st: { atk: 0, casts: 0, titan: 0, kraken: 0, flail: [] }, flags: {},
    };
    x.hpBase = x.hp; x.isT = n => x.traits.includes(n); x.fx = u.fx || {}; x.startPos = pos; x.itsMeBaby = !!x.fx.itsMeBaby; x.itsMeKills = Math.max(0, Number(x.fx.itsMeKills) || 0);
    const acc = { adp: 0, hpPct: 0, as: 0 };
    if (x.itsMeBaby) { x.amp += 15; acc.as += 15; }
    const F = x.fx; // per-unit extras carried on the board unit (simulator): Record Contract, Mundo's permanent Health, Ionic Spark gifts, Gu Feng scroll
    if (F.permHp) x.hp += F.permHp; if (F.fame != null) { x.fame = F.fame; if (x.fame >= FAME) x.dr += 15; } if (F.got) x.got = F.got; if (F.permAp) x.ap += F.permAp; if (F.perm) { x.hp += F.perm.hp || 0; acc.adp += F.perm.ad || 0; x.ap += F.perm.ap || 0; } if (F.extraHp) x.hp += F.extraHp;
    if (F.noScoutStacks) { acc.adp += F.noScoutStacks; x.ap += F.noScoutStacks; acc.hpPct += F.noScoutStacks; }
    if (F.contract) x.amp += 5; // Record Contract text: "They gain 5% Damage Amp"
    if (F.gifts) { const g = F.gifts; acc.adp += g.ad || 0; x.ap += g.ap || 0; acc.as += g.as || 0; x.crit += g.crit || 0; acc.hpPct += g.hp || 0; }
    if (F.scroll === 'beast') { acc.adp += 20; x.ap += 20; x.vamp += 15; x.manaRegen += 3; } // Scroll of The Beast stats (LoL Wiki)
    items.forEach(i => { const f = itemFx(i); acc.adp += f.adp; x.ap += f.ap; acc.as += f.as; x.crit += f.crit; x.armor += f.armor; x.mr += f.mr; x.hp += f.hp; x.mana += f.mana; x.manaRegen += f.manaRegen; x.amp += f.amp; x.dr += f.dr; x.vamp += f.vamp; acc.hpPct += f.hpPct; x.manaOnAtk += f.manaOnAtk; x.asRamp += f.asRamp; x.precision = x.precision || f.precision; });
    (tfx || []).forEach(t => {
      const mem = x.traits.includes(t.name);
      if (t.id === 'swiftstriker') { addStats(x, t.team, acc); if (mem) x.swiftPer = t.member.as || 0; }
      else if (t.team) addStats(x, mem && Object.keys(t.member).length ? t.member : t.team, acc); else if (mem) addStats(x, t.member, acc);
      if (t.special) {
        if (mem && t.special.jazzChampionBonus) addStats(x, { hpPct: (t.team?.hpPct || 0) * t.special.jazzChampionBonus, amp: (t.team?.amp || 0) * t.special.jazzChampionBonus }, acc);
        if (t.special.abilityDr) x.abilityDr = (x.abilityDr || 0) + t.special.abilityDr;
        if (t.special.regen) x.regen = (x.regen || 0) + t.special.regen;
        if (mem && t.special.ricochet) { x.ricochet = t.special.ricochet; x.bounces = t.special.bounces; }
        if (mem && t.special.trueDmg) x.trueDmg = t.special.trueDmg;
        if (mem && t.special.frontInc) { x.frontInc = t.special.frontInc; x.frontBase = t.special.frontBase; }
      }
      if (t.id === 'choreographer') { const dbl = mem ? 2 : 1; if (r0 <= 1) x.shield0 += t.special.chShield * dbl; else x.amp += t.special.chAmp * dbl; }
      if (t.id === 'juggernaut' && mem) { x.drBase = t.member.dr || 0; x.drMax = t.member.drMax || x.drBase; }
    });
    const hsT = (tfx || []).find(t => t.id === 'heartsteel'); // Heartsteel Emblem: "Bias Effect: Gain 125% of every Heartsteel bonus"
    if (hsT && F.bias && items.includes('heartsteel-emblem')) { const e = {}; Object.keys(hsT.team || {}).forEach(k => { e[k] = hsT.team[k] * 1.25; }); addStats(x, e, acc); }
    // items with "from all sources" multipliers and role-based effects (item text)
    if (hasIt(x, 'radiant-adaptive-helm')) { if (role === 'Tank' || role === 'Fighter') { x.armor += 85; x.mr += 85; } else { acc.adp += 35; x.ap += 35; } x.manaMult = 1.3; }
    else if (hasIt(x, 'adaptive-helm')) { if (role === 'Tank' || role === 'Fighter') { x.armor += 35; x.mr += 35; } else { acc.adp += 10; x.ap += 10; } x.manaMult = 1.15; }
    x.flags.hoj = iv(x, 'hand-of-justice', 1, 2);
    x.flags.steadfast = iv(x, 'steadfast-heart', 1, 2);
    acc.adp *= 1 + iv(x, 'deathblade', 0.15, 0.3);
    x.ap = 100 + (x.ap - 100) * (1 + iv(x, 'rabadons-deathcap', 0.15, 0.3));
    x.mana += iv(x, 'blue-buff', 10, 20);
    x.mana += iv(x, 'protectors-vow', 20, 40);
    { const n = items.filter(i => /infinity-edge|jeweled-gauntlet/.test(i)).length; if (n > 1) x.critDmg += 10 * (n - 1); }
    if (hasIt(x, 'dawncore') && x.maxMana) x.maxMana = Math.max(15, x.maxMana - 10);
    if (hasIt(x, 'fishbones')) x.range += 2; if (hasIt(x, 'rapid-firecannon')) x.range += 1;
    x.hp *= 1 + acc.hpPct / 100; x.adp = acc.adp; x.ad0 = x.baseAd; x.ad = x.baseAd * (1 + x.adp / 100); x.asB = acc.as; x.as = x.baseAs * (1 + x.asB / 100); x.maxHp = x.hp;
    if (x.crit > 100) { x.critDmg += x.crit - 100; x.crit = 100; }
    x.drBase0 = x.dr;
    if (x.shield0) x.shields.push({ v: x.shield0, v0: x.shield0, until: 99, decay: 0 });
    return x;
  }

  /* ---------- augment combat buffs (parsed from the official augment text) ---------- */
  function addFx(x, f, k = 1) {
    x.hp += (f.hp || 0) * k; x.maxHp += (f.hp || 0) * k; if (f.hpPct) { x.hp *= 1 + f.hpPct * k / 100; x.maxHp *= 1 + f.hpPct * k / 100; }
    x.armor += (f.armor || 0) * k; x.mr += (f.mr || 0) * k; x.asB += (f.as || 0) * k; x.as = x.baseAs * (1 + x.asB / 100); x.amp += (f.amp || 0) * k; x.drBase0 = (x.drBase0 || 0) + (f.dr || 0) * k;
    x.adp += ((f.ad || 0) + (f.adap || 0)) * k; x.ad = x.baseAd * (1 + x.adp / 100); x.ap += ((f.ap || 0) + (f.adap || 0)) * k; x.crit = Math.min(100, x.crit + (f.crit || 0) * k); x.critDmg += (f.critDmg || 0) * k; x.vamp += (f.vamp || 0) * k;
    x.mana = Math.min(x.maxMana || Infinity, x.mana + (f.mana || 0) * k); x.manaRegen += (f.manaRegen || 0) * k; if (f.precision) x.precision = true;
  }
  function applyBuffs(units, board, buffs, level, teamTraits) {
    if (!buffs || !buffs.length) return;
    const has5 = units.some(u => u.cost === 5); const front = units.filter(u => (u.side === 'P' ? u.r === 4 : u.r === 3)).length;
    const activeTraits = (teamTraits || []).filter(t => t.trait && t.trait.type !== 'unique').length;
    const bandIds = new Set(['heartsteel', 'k-da', 'pentakill', 'true-damage']);
    const activeBands = (teamTraits || []).filter(t => bandIds.has(t.id)).length;
    const unlockableChampions = new Set(units.filter(u => !u.monster && TL.data.champ(u.champ)?.unlock).map(u => u.champ)).size;
    const isolatedPair = new Set();
    units.filter(u => !u.monster).forEach(u => {
      const near = units.filter(v => v !== u && !v.monster && dist(u, v) <= 1);
      if (near.length !== 1) return;
      const mate = near[0], mateNear = units.filter(v => v !== mate && !v.monster && dist(mate, v) <= 1);
      if (mateNear.length === 1 && mateNear[0] === u) { isolatedPair.add(u); isolatedPair.add(mate); }
    });
    units.forEach(u => {
      if (u.monster) return; const row = u.side === 'P' ? u.r - 4 : 3 - u.r; // 0 = front row
      buffs.forEach(b => { if (b.aug) return; if (b.size) u.big = (u.big || 1) * b.size; if (b.special) {
        if (b.special === 'madScience') { const huge = Math.random() < 0.5; u.augScienceSize = huge ? 'huge' : 'tiny'; u.big = (u.big || 1) * (huge ? 1.2 : .8); /* client: HugeScale .2, TinyScale -.2 */ addFx(u, huge ? b.huge : b.tiny); }
        else u.augSpecials = { ...(u.augSpecials || {}), [b.special]: { ...b } };
        return;
      } const c = b.cond || {}; let k = 1;
        if (c.noItems && u.items.length) return; if (c.hasItem && !u.items.length) return;
        if (c.backRow && row !== 3) return; if (c.back2 && row < 2) return;
        if (c.centerFront && !(row === 0 && u.c === 3)) return;
        if (c.frontOnly && row !== 0) return;
        if (c.frontCountExact && front !== c.frontCountExact) return;
        if (c.doubleCopies && units.filter(v => !v.monster && v.champ === u.champ).length !== 2) return;
        if (c.cost && u.cost !== c.cost) return; if (c.maxCost && u.cost > c.maxCost) return; if (c.if5 && !has5) return;
        if (c.roles && !c.roles.includes(u.role)) return;
        if (c.traits && !c.traits.some(t => u.traits.some(x => x.toLowerCase() === t.toLowerCase()))) return;
        if (b.trait && !u.traits.some(x => x.toLowerCase() === b.trait.toLowerCase())) return;
        if (c.item && !u.items.some(i => (TL.data.item(i)?.name || '').toLowerCase() === c.item.toLowerCase())) return;
        if (c.cost3OrEmblem && !(u.cost === 3 || u.items.some(i => TL.data.item(i)?.type === 'emblem'))) return;
        if (c.minBands && activeBands < c.minBands) return;
        if (c.isolatedPair && !isolatedPair.has(u)) return;
        if (c.perShared) k = units.filter(v => v !== u && !v.monster && v.traits.some(t => u.traits.includes(t))).length;
        if (c.perFront) k = front;
        if (c.adjacentAura) { const near = nbrs(u.r, u.c); k = units.filter(v => v !== u && !v.monster && near.some(([r, c]) => v.r === r && v.c === c)).length; if (!k) return; }
        if (c.perTrait) k = activeTraits;
        if (c.perUnlockable) k = unlockableChampions;
        if (c.after) { (u.timed = u.timed || []).push({ after: c.after, fx: b.fx }); return; }
        if (c.precision) u.precision = true;
        addFx(u, b.fx, k); if (c.perLevel) addFx(u, { armor: c.perLevel * (level || 1), mr: c.perLevel * (level || 1) });
        if (c.startHp) u.hp = u.maxHp * c.startHp / 100;
      });
    });
  }

  /* player-level choices that change combat stats (simulator state sent with the board): Composer instruments, Illbeats mix,
     Heartsteel Bias, Producer (Sona) conversion. Numbers: trait / item text; Illbeats per-Decibel values are a labelled model (data/game-rules.json). */
  function teamExtras(U, tf, tr) {
    const R = (TL.data.rules().set19Model || {}); const T = id => tf.find(x => x.id === id);
    const comp = T('composer'); const n = Math.min(5, tr.instruments || 0);
    if (comp && n) U.forEach(u => { if (!u.monster) u.ap += 3 * n * (u.champ === 'malzahar' ? 2 : 1); }); // "For each one you have, your team gains 3% Ability Power. Malzahar gains double."
    const ib = T('illbeats'); if (ib) { const dec = TL.mixer.cap(ib.eff), mult = /50% stronger/.test(ib.eff) ? 1.5 : 1, mix = TL.mixer.fit(tr.mix, dec), v = k => TL.mixer.value(k, mix[k], mult);
      U.forEach(u => { if (u.monster) return; const k = u.isT(ib.name) ? 1 : 0.5; // "Your team gains 50% of the mix."
        u.adp += v('ad') * k; u.ap += v('ap') * k; const h = u.maxHp * v('hp') * k / 100; u.maxHp += h; u.hp += h; u.goldKill = v('gold') * k; }); }
    const hs = T('heartsteel'); if (hs && hs.tier >= 1) { // Bias Selector #1 (3 Heartsteel) / #2 (5): "make them your Bias and improve their Ability"
      const mem = U.filter(u => !u.monster && u.isT(hs.name)); const want = hs.tier >= 2 ? 2 : 1;
      let bias = mem.filter(u => u.fx.bias).slice(0, want);
      if (!bias.length && !tr.noAutoBias) bias = mem.slice().sort((a, b) => b.star - a.star || b.items.length - a.items.length || b.cost - a.cost).slice(0, want); // no choice sent (bots): best members
      bias.forEach(u => { u.bias = true; if (!u.fx.bias && emb(u, 'heartsteel')) addFx(u, hs.team || {}, 1.25); });
    }
    U.forEach(u => { if (u.champ && /^sona/.test(u.champ)) { u.ap += Math.max(0, u.adp) + Math.max(0, u.asB); u.adp = 0; u.asB = 0; } }); // Producer: "Sona converts all bonus Attack Damage and Attack Speed into Ability Power" (1:1 — model)
  }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  /* ---------- simulation ---------- */
  function run(playerBoard, enemyBoard, opts = {}) {
    const CL = opts.collab || [];
    const pT = teamTraitFx(playerBoard, opts.pLevel, CL), eT = opts.enemyNoTraits ? [] : teamTraitFx(enemyBoard, opts.eLevel, CL);
    const P = playerBoard.map((u, k) => makeUnit(u, 'P', k, pT, CL)).filter(Boolean);
    const Eb = enemyBoard.map((u, k) => makeUnit(u, 'E', k, eT, CL)).filter(Boolean);
    [[P, pT], [Eb, eT]].forEach(([side, tf]) => { const hm = tf.find(t => t.id === 'hitmaker'); if (!hm) return; // Big Shots = Hitmakers with the most items
      side.filter(u => u.traits.includes(hm.name)).sort((a, b) => b.items.length - a.items.length).slice(0, hm.special.bigShots).forEach(u => { u.adp += hm.special.ad; u.bigShot = true; u.big = (u.big || 1) * 1.1; }); // TopHitMakerPercentScaleIncrease 1.1
      side.filter(u => !u.bigShot && emb(u, 'hitmaker')).forEach(u => { u.adp += hm.special.ad; u.bigShot = true; u.big = (u.big || 1) * 1.1; }); }); // the Emblem: "Become an additional Big Shot"
    applyBuffs(P, playerBoard, opts.pBuffs, opts.pLevel, pT); applyBuffs(Eb, enemyBoard, opts.eBuffs, opts.eLevel, eT);
    teamExtras(P, pT, opts.pTr || {}); teamExtras(Eb, eT, opts.eTr || {});
    const all = [...P, ...Eb]; const frames = [], ev = []; const rec = opts.record !== false;
    all.forEach(u => {
      // Scripted passive-only abilities (notably Gnar's every-3rd-attack passive)
      // must not enter the active cast loop with a dummy mana cost.
      if (u.ab.everyN || (u.script?.passive?.everyN && !u.script?.cast)) u.maxMana = 0;
      u.ad = u.baseAd * (1 + u.adp / 100); u.as = u.baseAs * (1 + (u.champ === 'jhin' ? 0 : u.asB) / 100); u.armor0 = u.armor; u.mr0 = u.mr;
    });
    let t = 0;
    const augOf = l => Object.fromEntries((l || []).filter(b => b.aug).map(b => [b.aug, b])); // augments whose effect runs during the fight (js/aug-rules.js)

    /* ---------- trait mechanics written in the official trait / ability text (Set 19) ----------
       Numbers are read from data/traits.json tier text. Model parts (no published value): where bots put Beach Pop instruments
       (the player places them: opts.pTr.objs), Melodic Heart mist radius (1 hex), Nunu's disco ball speed and size, Ionic Spark 5 gift (once per combat),
       Disco Fever duration (rest of combat). Since v2.12 also simulated: Pentakill ghouls / Iron Maiden, Rock's Infernal Idol, Illbeats mixer,
       EDM upgrades, Heartsteel Bias, Boy Band clones, One Monster Band, Collab inspiration, Record Contract, Gu Feng scrolls. Stats without a
       published value come from data/game-rules.json set19Model (status training-model). 8-Bit prizes and Hype rewards are paid in js/sim.js. */
    // Bard's Horn: 130 more Mana, 2/7/20 Mana on attack, a cast sends a meep to the bench. Broken against monsters, and after a cast in overtime.
    const horn = (u, foe) => { if (u.champ !== 'bard' || u.clone || u.horn || !hasIt(u, TL.HORN) || foe.every(v => v.monster)) return; u.horn = true; u.maxMana += 130; };
    P.forEach(u => horn(u, Eb)); Eb.forEach(u => horn(u, P));
    const mkStats = () => ({ casts: 0, hyperCasts: 0, kills: 0, hyperKills: 0, captSec: 0, cheers: 0, tdKills: 0, mgrGold: 0, augGold: 0, mixGold: 0, beachCosts: [], captJoin: [], inspire: 0, mogulHp: 0, ghouls: 0, physicalDamage: 0, manaSpent: 0, swiftstrikerAttacks: 0, aug: {} });
    const M19 = TL.data.rules().set19Model || {};
    let zc = 0; // summoned units (Infernal Idol, ghouls, Rakan's clones)
    function freeNear(r0, c0, S) { const oc = occ(); const rows = S === 'P' ? [4, 5, 6, 7] : [0, 1, 2, 3]; let best = null, bd = 99;
      for (let r = 0; r < 8; r++) for (let c = 0; c < 7; c++) { if (oc.has(r * 7 + c)) continue; const d = dist({ r, c }, { r: r0, c: c0 }) + (rows.includes(r) ? 0 : 0.5); if (d < bd) { bd = d; best = { r, c }; } } return best; }
    function summon(S, m, at, extra = {}) {
      const h = at ? freeNear(at.r, at.c, S) : null; if (!h) return null;
      const u = makeUnit({ monster: m, pos: 0 }, S, 0); u.id = S + 'z' + (++zc); u.r = h.r; u.c = h.c; u.summon = true; u.cost = m.cost || 1; Object.assign(u, extra);
      u.armor0 = u.armor; u.mr0 = u.mr; u.isT = () => false; u.fx = {};
      all.push(u); SIDE[S].units.push(u); return u;
    }
    const stats = { P: mkStats(), E: mkStats() };
    // Gold that drops during the fight: a coin jumps out of the champion at that moment (BV1jEC7zKEqk 20.3, BV1DLStzzEkU 31). by: the item it comes from
    /* Illaoi: "On cast during player combat, gains 3 Fame + 1 more for every 10g you have, up to 70g. At 175, goes Platinum, gaining 15% Durability and dropping 1 gold on cast instead" */
    const bling = u => { if (u.fame == null || u.clone) return; if (u.fame >= FAME) { coin(u, 1); u.got = (u.got || 0) + 1; } else if (u.fx.fameGain) { u.fame = Math.min(FAME, u.fame + u.fx.fameGain); if (u.fame >= FAME) u.dr += 15; } };
    const coin = (u, n, by, S) => { const st = stats[S || u.side]; st.augGold += n; if (by) { st.itemGold = st.itemGold || {}; st.itemGold[by] = (st.itemGold[by] || 0) + n; } if (rec) ev.push(['g', u.id, n, by]); };
    const executed = v => { if (rec) ev.push(['v', 'exec', v.id, { p: xy(v) }]); };
    const SIDE = { P: { tf: pT, units: P, aug: augOf(opts.pBuffs), tr: opts.pTr || {}, level: opts.pLevel || 1 }, E: { tf: eT, units: Eb, aug: augOf(opts.eBuffs), tr: opts.eTr || {}, level: opts.eLevel || 1 } };
    const augs = (S, hook, ...a) => { const A = SIDE[S].aug; for (const id in A) { const f = TL.augRules?.combat?.[id]?.[hook]; if (f) f(API, S, A[id], ...a); } };
    const trOf = (S, id) => SIDE[S].tf.find(x => x.id === id);
    const nums = str => (String(str || '').match(/\d+(?:\.\d+)?/g) || []).map(Number);
    ['P', 'E'].forEach(S => { const X = SIDE[S]; X.classical = trOf(S, 'classical');
      const pk = trOf(S, 'pentakill'); if (pk) { const m = pk.eff.match(/(\d+) enemies/); X.penta = { left: m ? +m[1] : 0 }; } });
    function isCapt(v) { return v && v.capt && v.capt.until > t; }
    function captivate(src, v, dur) { if (!v || !v.alive || v.side === src.side) return; const old = isCapt(v); if (!old || v.capt.until < t + dur) v.capt = { until: t + dur, side: src.side }; if (!old && SIDE[src.side].classical?.tier >= 1) /* the violin belongs to Classical: without the trait nothing shows (3-star duels of Katarina, Renata and Thresh, BV17RknzLEaJ 3:20, BV1vgUYzsEg1 6:00, BV1pKkoz9ERT 2:39) */ fx('capt', src, { p: xy(src), to: v.id, d: +dur.toFixed(2) }); }
    const takers = u => Object.keys(u.st.helpers || {}).map(id => all.find(x => x.id === id)).filter(v => v && v.alive);
    function onDeath(u, src) {
      takers(u).forEach(v => { // takedowns
        if (hasIt(v, 'seekers-armguard')) { v.armor += 15; v.mr += 15; v.vamp += 25; }
        if (hasIt(v, 'cappa-juice')) { v.adp++; v.ap++; setAd(v); v.hats = (v.hats || 0) + 1; } });
      if (hasIt(u, 'cappa-juice')) u.hatsLost = true;
      if (hasIt(u, 'tacticians-shield') && !u.clone && Math.random() < .1) coin(u, 1, 'tacticians-shield');
      augs(u.side, 'fall', u, src); augs(u.side === 'P' ? 'E' : 'P', 'down', u, src, takers(u));
      if (hasIt(u, 'lightshield-crest')) allies(u).forEach(a => addShield(a, (armorOf(u) + mrOf(u)) * 0.7, 5));
      if (hasIt(u, 'void-gauntlet')) { const L = foes(u).filter(v => dist(v, u) <= 4), v = u.maxHp * (0.3 + 0.025 * Math.floor(t)) / Math.max(1, L.length); L.forEach(e => hit(u, e, v, 'magic', true, true)); }
      all.forEach(v => { if (v.alive && v.pact === u) { v.pact = null; v.manaRegen += 10; v.ap += 40; } });
      const good = SIDE[u.side].units.find(a => a.augSpecials?.goodForSomething)?.augSpecials?.goodForSomething;
      if (u.champ && !u.monster && !(u.items || []).length && good && Math.random() < (good.chance || 45) / 100) coin(u, good.gold || 1);
      if (u.champ === 'annie') { const mates = SIDE[u.side].units; const strongest = !mates.some(x => x !== u && x.champ === 'annie' && x.alive && x.star > u.star);
        if (strongest) mates.filter(x => x.alive && x.champ === 'tibbers' && x.atList).forEach(x => x.atList.forEach(a => { if (!a.done) { a.done = true; exec(x, a.ops, x.target); } })); }
      if (src && src !== u && src.side !== u.side && src.fx && src.fx.contract && trOf(src.side, 'record-mogul')) { stats[src.side].mogulHp += 25; const M = SIDE[src.side].units.find(x => x.alive && x.champ === 'dr-mundo' && !x.clone); if (M) { M.maxHp += 25; M.hp += 25; } } // contracted kills grant Dr. Mundo 25 permanent Health
      if (src && src !== u && src.side !== u.side) {
        if (emb(src, 'arcanist')) gainMana(src, 10);
        const st = stats[src.side]; st.kills++; src.kills = (src.kills || 0) + 1; if (trOf(src.side, 'hyperpop')) st.hyperKills++; if (src.tdMember) st.tdKills++;
        if (src.goldKill && !u.monster && !u.clone && Math.random() * 100 < src.goldKill) st.mixGold += TL.mixer.goldAt(opts.stage || 4);
        if (src.itsMeBaby) { src.itsMeKills++; if (src.itsMeKills % 5 === 0) coin(src, 1); }
        SIDE[src.side].units.filter(a => a.alive && a.augSpecials?.challengerGrace).forEach(a => refreshChallengerGrace(a, true));
        const orb = SIDE[src.side].units.find(a => a.augSpecials?.healingOrbs);
        if (orb) { const ally = SIDE[src.side].units.filter(a => a.alive && !a.monster).sort((a, b) => dist(a, u) - dist(b, u))[0]; if (ally) heal(ally, orb.augSpecials.healingOrbs.heal || 250); }
      }
      if (u.marks) Object.keys(u.marks).forEach(id => { const m = all.find(x => x.id === id); if (m && m.alive && m.champ === 'senna') m.amp += 8; }); // "On detonation or killing a marked enemy"
      if (u.discs && u.discs.length) { const n = all.filter(v => v.alive && v !== u && v.side === u.side).sort((a, b) => dist(a, u) - dist(b, u))[0]; if (n) { n.discs = (n.discs || []).concat(u.discs).slice(0, 4); const y = all.find(v => v.champ === 'yuumi' && v.side !== u.side); if (y) fx('pile', y, { on: n.id, n: n.discs.length }); } u.discs = null; } // Yuumi: the discs pass to another enemy
      if (u.viral && (u.dots || []).some(d => d.src === u.viral && d.until > t)) { const m = u.viral, n = all.filter(v => v.alive && v !== u && v.side === u.side).sort((a, b) => ((a.dots || []).some(d => d.src === m && d.until > t) ? 1 : 0) - ((b.dots || []).some(d => d.src === m && d.until > t) ? 1 : 0) || dist(a, u) - dist(b, u))[0]; // Teemo: infected enemies become zombies that seek out an unaffected one and explode
        if (n) { const fly = 0.6 + dist(u, n) * 0.25; fx('zombie', m, { p: xy(u), from: u.id, to: n.id, d: +fly.toFixed(2) }); later.push({ at: t + fly, u: m, tgt: n, aim: aimAt(u, n), free: true, ops: [{ op: 'dmg', n: 1, sel: 'adj', sub: true, fx: 'boom' }, { op: 'dot', n: 0, sel: 'adj', dur: 15, viral: true }] }); } }
      if (isCapt(u)) { const C = SIDE[u.capt.side].classical; if (C && C.tier >= 1) { const a = SIDE[u.capt.side].units.filter(x => x.alive && x.classicalMem).sort((x, y) => hpPct(x) - hpPct(y))[0]; if (a) { heal(a, a.maxHp * 0.08); if (rec) ev.push(['x', 'rose', u.id, a.id]); } }
        if (C && C.tier >= 2 && u.champ && Math.random() < 0.15) stats[u.capt.side].captJoin.push(u.champ); }
    }
    function onCast(u, spent = 0) {
      const st = stats[u.side]; st.casts++; augs(u.side, 'cast', u, spent);
      if (emb(u, 'prodigy') && spent) { const g = u.maxHp * Math.floor(spent / 15) / 100; u.maxHp += g; u.hp += g; }
      if (emb(u, 'manager') && spent) { const a = SIDE[u.side].spot; if (a && a !== u && a.alive) gainMana(a, spent * .2); }
      if (u.isT && trOf(u.side, 'hyperpop') && u.isT(trOf(u.side, 'hyperpop').name)) st.hyperCasts++;
      if (u.frontInc && u.st.casts === 1) { const g = u.maxHp * u.frontInc / (100 + (u.frontBase || 0)); u.maxHp += g; u.hp += g; }
      if (u.omb && u.st.casts === 1) { const pct = [0, 0.05, 0.05, 0.30][Math.min(3, Math.max(1, u.star || 1))] || 0.05; foes(u).forEach(v => { const a = v.ad * pct, ap = v.ap * pct, as = v.as * pct, cr = v.crit * pct; v.baseAd *= 1 - pct; setAd(v); v.ap *= 1 - pct; v.baseAs *= 1 - pct; setAs(v); v.crit *= 1 - pct; u.baseAd += a / (1 + u.adp / 100); u.ap += ap; u.baseAs += as / (1 + u.asB / 100); u.crit = Math.min(100, u.crit + cr); }); setAd(u); setAs(u); if (rec) ev.push(['x', 'omb']); } // One Monster Band: steals 5% / 5% / 30% AD, AP, AS, and crit based on Baron star level.
      const dsc = trOf(u.side, 'disco'); if (dsc && u.isT && u.isT(dsc.name) && u.st.casts === 5) { const m = dsc.eff.match(/(\d+)% Attack Speed/); allies(u).forEach(a => temp(a, 'asB', m ? +m[1] : 125, 99)); if (rec) ev.push(['x', 'disco']); } // Disco Fever
    }
    const swiftDmg = [0, 10, 15, 25, 35, 45, 55][TL.clamp(opts.stage || 4, 1, 6)]; // Swiftstriker Emblem: "increases based on Stage", amount unpublished (model)
    // What an Emblem gives besides its trait (item text)
    function emblemStart(u) {
      if (emb(u, 'juggernaut')) u.unstop = Infinity;
      if (emb(u, 'bodyguard')) { u.adp += armorOf(u) * .2; u.ap += mrOf(u) * .2; setAd(u); }
      if (emb(u, 'choreographer')) { const row = u.side === 'P' ? u.r - 4 : 3 - u.r; if (row <= 1) u.healMult = 1.25; else { u.asB += 20; setAs(u); u.quick = true; } }
    }
    function traitStart(S) {
      const X = SIDE[S], U = X.units.filter(u => !u.monster), mem = n => U.filter(u => u.isT(n)), best = n => mem(n).sort((a, b) => b.star - a.star || b.items.length - a.items.length)[0];
      const T = id => trOf(S, id), objs = (S === 'P' ? opts.pTr : opts.eTr)?.objs, on = o => ({ r: S === 'P' ? 4 + Math.floor(o.pos / 7) : 3 - Math.floor(o.pos / 7), c: S === 'P' ? o.pos % 7 : 6 - o.pos % 7 }), put = k => (objs || []).filter(o => o.kind === k).map(on); // things the player has placed on their half
      if (S === 'P' ? opts.pTdSide === 'B' : opts.eTdSide === 'B') U.forEach(u => { u.trueDmg = 0; });
      const td = T('true-damage'); if (td) mem(td.name).forEach(u => { u.tdMember = true; });
      if (X.classical) mem(X.classical.name).forEach(u => { u.classical = true; u.classicalMem = true; });
      const hype = S === 'P' ? opts.pHype : opts.eHype; if (hype) { const k = U.filter(u => u.champ === 'kobuko').sort((a, b) => b.star - a.star)[0]; if (k) { k.maxHp += hype * 0.75; k.hp += hype * 0.75; k.hypeHp = hype * 0.75; } } // Kobuko passive
      const en = T('encore'); if (en) { const m = en.eff.match(/(\d+)%/); mem(en.name).forEach(u => { u.encore = m ? +m[1] : 25; }); }
      const tg = T('tango'); if (tg) { const tf = best(tg.name); const pr = tf && U.filter(a => a !== tf).sort((a, b) => dist(a, tf) - dist(b, tf))[0]; if (pr) { pr.tango = tf.dances = true; pr.asB += 15; setAs(pr); } }
      const go = T('goth'); if (go) { const z = best(go.name); if (z) z.goth = true; }
      const sy = T('synthwave'); if (sy) { const m = nums(sy.eff); mem(sy.name).forEach(u => { u.synth = { at: (m[0] || 35) / 100, dur: m[1] || 4, pct: (m[2] || 40) / 100 }; }); }
      const bm = T('beat-master'); if (bm) { const m = bm.eff.match(/(\d+)\/(\d+)\/(\d+)%/); mem(bm.name).forEach(u => { u.beat = { pct: m ? [+m[1], +m[2], +m[3]] : [70, 105, 500] }; }); }
      const co = T('country'); if (co) { const m = nums(co.eff); const a = best(co.name); if (a && a.maxHp - a.hpBase > (m[0] || 450)) a.drBase0 += m[1] || 15; }
      const emo = T('emo'); if (emo) { const m = emo.eff.match(/(\d+)\/(\d+)\/(\d+)/); mem(emo.name).forEach(u => { if (!allies(u).some(a => a !== u && dist(a, u) <= 1)) { const v = m ? +m[Math.min(3, u.star)] : 25; u.armor += v; u.mr += v; u.alone = true; } }); }
      const mh = T('melodic-heart'); if (mh) { const g = best(mh.name); const m = nums(mh.eff); if (g) { g.mist = m[0] || 12; X.mist = { u: g, until: m[0] || 12, dr: m[1] || 10 }; if (rec) ev.push(['v', 'mist', g.id, { d: g.mist }]); } }
      const wb = T('windblessed'); if (wb) { const j = best(wb.name); const m = wb.eff.match(/([\d.]+)\/([\d.]+)\/([\d.]+) seconds/); if (j) { const n = Math.max(1, S === 'P' ? j.r : 7 - j.r), dir = j.side === 'P' ? -1 : 1, V = 7 /* hexes a second (BV12yCYzYE6Y 3:16.3) */, d = +((n + 0.6) / V).toFixed(2); const end = { x: px(j).x, y: px(j).y + dir * (n + 0.6) * 0.866 }; fx('gust', j, { p: xy(j), q: xy(end), d }); X.gust = { u: j, x: px(j).x, y: px(j).y, dir, v: V * 0.866, until: d, dur: m ? +m[Math.min(3, j.star)] : 1.25, met: new Set() }; } } // straight ahead across the board; whoever it runs into on the way is thrown up (it takes a Twisted Fate standing more than half a hex to the side with it, BV12yCYzYE6Y 3:16.8)
      const mg = T('manager'); if (mg) { const h = on({ pos: 27 }); X.spotAt = h; const sp = objs ? U.find(u => u.r === h.r && u.c === h.c) :  U.slice().sort((a, b) => b.items.length - a.items.length || b.cost * b.star - a.cost * a.star)[0]; X.spot = sp; spotlight(S); }
      const bp = T('beach-pop'); if (bp) { // instruments: a bot's stand on the empty hex next to the most allies (Beach Pop first) — model
        const n = +(bp.eff.match(/(\d+) Instrument/) || [0, 1])[1]; const oc = occ(); X.inst = [];
        for (let k = 0; k < n; k++) { let bestH = null, bs = -1;
          for (let r = S === 'P' ? 4 : 0; r < (S === 'P' ? 8 : 4); r++) for (let c = 0; c < 7; c++) { if (oc.has(r * 7 + c) || X.inst.some(h => h.r === r && h.c === c)) continue;
            const sc = U.filter(u => dist(u, { r, c }) <= 1 && !X.inst.some(h => dist(u, h) <= 1)).reduce((a, u) => a + (u.isT(bp.name) ? 3 : 1), 0); if (sc > bs) { bs = sc; bestH = { r, c }; } }
          if (bestH) X.inst.push(bestH); }
        const own = put('inst'); if (own.length) X.inst = own;
        const m = bp.eff.match(/Attack Speed (\d+)%, Mana (\d+)/); X.bp = { name: bp.name, as: m ? +m[1] : 25, mana: m ? +m[2] : 5, breeze: bp.tier >= 2 };
        U.forEach(u => { if (X.inst.some(h => dist(u, h) <= 1)) { stats[S].beachCosts.push(u.cost); if (u.isT(bp.name)) { u.asB += X.bp.as; setAs(u); } } }); }
      const kda = T('k-da'); if (kda) X.kda = { name: kda.name, tier: kda.tier, tiers: kda.trait ? null : null, eff: (TL.data.traits().find(x => x.id === 'k-da')?.tiers || []).slice(0, kda.tier + 1).map(x => x.effect) };
      const io = T('ionic-spark'); if (io) X.ionic = { name: io.name, tier: io.tier };
      const cb = T('collab'); if (cb) { X.collab = { pct: cb.special.inspire }; mem(cb.name).forEach(u => { u.collabN = 0; }); } // inspired after taking or dealing damage 8 times
      const rb = T('r-and-b'); if (rb && rb.tier >= 1) { const m = (rb.eff.match(/(\d+)% of damage/g) || []).map(x => parseFloat(x) / 100), pickOf = id => U.filter(u => u.champ === id).sort((a, b) => b.star - a.star || b.items.length - a.items.length)[0], mel = pickOf('mel'), rell = pickOf('rell'); if (mel && rell) X.link = { mel, rell, move: m[0] || .7, heal: m[1] || .25 }; }
      const pg = T('prodigy'); if (pg && pg.tier >= 3) X.prodigyHeal = { name: pg.name, pct: +((pg.eff.match(/(\d+)% of (?:the )?(?:damage|Prodigy)/i) || [0, 10])[1]) / 100 };
      const edm = T('edm'); if (edm) mem(edm.name).forEach(u => { u.edm = true; });
      const nid = U.find(u => u.champ === 'nidalee'); if (nid && T('mariachi')) nid.mariachi = true;
      U.forEach(u => { if (u.champ === 'baron-nashor' && T('one-monster-band')) { u.omb = true; u.unstop = Infinity; } });
      const bb = T('boy-band'); if (bb) U.filter(u => u.champ === 'rakan').forEach(rk => { // "accompanied by 2/2/9 placeable clones that have 50% of his max Health, deal 30% damage, and copy his items" (LoL Wiki per star)
        const n = [0, 2, 2, 9, 9][rk.star] || 2, own = put('clone');
        for (let k = 0; k < n; k++) { const w = own[k] || rk, h = freeNear(w.r, w.c, S); if (!h) break; const cl = makeUnit({ champ: 'rakan', star: rk.star, items: rk.items.filter(i => /completed|radiant|emblem/.test(TL.data.item(i)?.type || '')), pos: 0, fx: {} }, S, 0, SIDE[S].tf, opts.collab);
          if (!cl) break; cl.id = S + 'z' + (++zc); cl.r = h.r; cl.c = h.c; cl.maxHp = rk.maxHp * 0.5; cl.hp = cl.maxHp; cl.dmgMult = 0.3; cl.clone = true; cl.name = rk.name + ' 분신'; cl.armor0 = cl.armor; cl.mr0 = cl.mr; cl.ad = cl.baseAd * (1 + cl.adp / 100); cl.as = cl.baseAs * (1 + cl.asB / 100);
          all.push(cl); SIDE[S].units.push(cl); } });
      const rk = T('rock'); if (rk) { // Infernal Idol: grows with the star levels of Rock champions (stats: labelled model in data/game-rules.json)
        const I = M19.rockIdol || {}; const stars = mem(rk.name).reduce((a, u) => a + u.star, 0); const at = best(rk.name) || U[0];
        X.rock = { name: rk.name, tier: rk.tier, dmg: 0, win: 0, boltPct: +((rk.trait?.tiers?.[3]?.effect || '').match(/(\d+)%/) || [0, 18])[1] };
        const idol = at && summon(S, { name: '지옥의 우상', hp: (I.hpBase ?? 1000) * ((I.hpByStage || [])[rk.tier]?.[TL.clamp(opts.stage || 4, 1, 6) - 1] ?? 1) + (I.hpPerStar ?? 35) * stars, ad: (I.ad || [])[rk.tier] ?? 60, as: I.as ?? 0.7, armor: I.armor ?? 40, mr: I.mr ?? 40, range: 1, cost: 3 }, put('idol')[0] || at, { idol: true, stars });
        if (idol) { X.rock.idol = idol; if (rk.tier >= 2) { idol.maxMana = I.mana ?? 60; idol.manaAtk = 10; idol.lane = { dmg: (I.blast?.damage || [])[rk.tier] || 450, heal: (I.blast?.heal || [])[rk.tier] || 200, less: I.blast?.lessPerHit ?? 40 }; } } }
      const pk = T('pentakill'); if (pk && X.penta) X.penta.maiden = pk.tier >= 2 && /Iron Maiden/.test(pk.eff);
      U.forEach(u => { if (!u.bias) return; // Heartsteel Bias upgrades (ability text "Heartsteel Upgrade: …")
        if (u.champ === 'aphelios' && u.chakram) { u.chakram.have = Math.max(u.chakram.have, 5); fx('discs', u, { n: u.chakram.have }); }
        if (u.champ === 'k-sante') { u.armor += 25; u.mr += 25; }
        if (u.champ === 'yone') u.castPen = 30;
        if (/^sona/.test(u.champ)) u.manaRegen += u.star >= 3 ? 30 : 2; });
    }
    function spotlight(S) { (SIDE[S].more || [SIDE[S].spot]).forEach(u => spotOn(S, u)); }
    function spotOn(S, u) { const mg = trOf(S, 'manager'); if (!u || !u.alive || !mg) return; const k = u.mgrPlus || 1; u.adp += 6 * k; u.ap += 6 * k; setAd(u); if (mg.tier >= 1) gainMana(u, 8 * k); if (mg.tier >= 2) stats[S].mgrGold++; augs(S, 'spot', u); }
    function kdaSongs(S, first) { // K/DA: at combat start and after 8 seconds members gain power for each song (tier text)
      const K = SIDE[S].kda; if (!K) return; const boost = K.tier >= 3 ? 1.25 : 1; const M = SIDE[S].units.filter(u => u.alive && u.isT && u.isT(K.name));
      K.eff.forEach((e, i) => { const n = nums(e)[0] || 0;
        if (/Mana/.test(e) && first) M.forEach(u => { if (u.maxMana) u.maxMana = Math.round(u.maxMana * (1 - n * boost / 100)); });
        else if (/Health Shield/.test(e)) M.forEach(u => addShield(u, u.maxHp * n * boost / 100, 8, false, true));
        else if (/Attack Speed/.test(e)) M.forEach(u => temp(u, 'asB', n * boost, 8, true));
        else if (/Stun all enemies/.test(e)) { const d = +(e.match(/([\d.]+) second/) || [0, 0.8])[1]; (M[0] ? foes(M[0]) : []).forEach(v => { if (!unstoppable(v)) v.stun = Math.max(v.stun, d * otCut()); }); }
        else if (/max Health magic damage/.test(e) && M[0]) foes(M[0]).forEach(v => (v.dots = v.dots || []).push({ src: M[0], per: v.maxHp * n / 100 / 8, until: t + 8, type: 'magic' }));
      });
    }
    function traitSecond(S, sec) {
      const X = SIDE[S], st = stats[S];
      X.units.forEach(u => { if (!u.alive) return;
        if (u.captEvery && sec % u.captEvery === 0) { const f = foes(u).filter(v => !isCapt(v)).sort((a, b) => dist(u, b) - dist(u, a))[0]; if (f) captivate(u, f, 12); }
        if (u.captDebuffed) foes(u).forEach(v => { if (v.deb.burn?.until > t || v.deb.wound > t || v.deb.shred > t || v.deb.sunder > t || (v.temps || []).some(x => x.v < 0)) captivate(u, v, 1.1); });
      });
      all.forEach(v => { if (v.alive && v.side !== S && isCapt(v) && v.capt.side === S) st.captSec++; });
      if (X.inst && X.bp && sec % 3 === 0) X.units.forEach(u => { if (!u.alive || !X.inst.some(h => dist(u, h) <= 1)) return; heal(u, u.maxHp * 0.02); if (u.isT(X.bp.name)) gainMana(u, X.bp.mana); });
      if (X.bp && X.bp.breeze && sec % 10 === 0) X.units.forEach(u => { if (u.alive && u.isT(X.bp.name)) { heal(u, u.maxHp * 0.2); gainMana(u, 30); } });
      if (X.ionic && sec % 4 === 0) X.units.forEach(u => { if (!u.alive || !u.isT(X.ionic.name)) return; st.cheers++; heal(u, u.maxHp * 0.02); u.asB += 7; setAs(u);
        if (X.ionic.tier >= 1 && !u.st.gift) { u.st.gift = true; st.aug.gifts = (st.aug.gifts || 0) + 1; if (/^Attack/.test(TL.data.champ(u.champ)?.role || '')) { u.adp += 25; setAd(u); } else u.ap += 25; } });
      if ((X.spot || X.more) && sec % 5 === 0) spotlight(S);
      if (sec === 8) kdaSongs(S, false);
      X.units.forEach(u => { if (u.alive && u.bias && u.champ === 'sett' && sec % 4 === 0) heal(u, u.maxHp * 0.04 * (2 - hpPct(u))); }); // Sett Bias: every 4 s heal 4% max Health, up to +100% by missing Health
      const R = X.rock; if (R && R.idol && R.idol.alive && R.tier >= 3 && sec % 3 === 0) { const v = (R.dmg - R.win) * R.boltPct / 100 / 2; R.win = R.dmg; // 2 bolts repeating the % of Rock damage (split between them — model)
        if (v > 0) for (let k = 0; k < 2; k++) { const e = foes(R.idol).sort((a, b) => dist(a, R.idol) - dist(b, R.idol))[k % Math.max(1, foes(R.idol).length)]; if (e) hit(R.idol, e, v, 'magic', true, true); } }
    }
    const occ = () => { const o = new Set(); ['P', 'E'].forEach(s => (SIDE[s].inst || []).forEach(h => o.add(h.r * 7 + h.c))); all.forEach(u => { if (u.alive) o.add(u.r * 7 + u.c); }); return o; };
    const foes = u => all.filter(v => v.alive && v.side !== u.side);
    const allies = u => all.filter(v => v.alive && v.side === u.side);
    const shieldOf = u => u.shields.reduce((a, s) => a + s.v, 0);
    const rolls = u => u.ball && u.alive && !u.ball.up;
    let snaps = 0; const tally = () => all.filter(u => !u.monster).map(u => [u.id, ...(u.by || [0, 0, 0]).map(Math.round), Math.round(u.taken || 0), Math.round(u.recv || 0)]);
    const by = (u, type, v) => { (u.by = u.by || [0, 0, 0])[type === 'physical' ? 0 : type === 'magic' ? 1 : 2] += v; };
    /* The number that an ability's text keeps count of, as it is this moment */
    const TALE = { kobuko: u => u.hypeHp, neeko: u => (u.fx.permAp || 0) + (u.permAp || 0), gragas: u => 12 * kda3(u), illaoi: u => u.fame, qiyana: u => u.got, viego: u => (u.fx.viego || 0) + (u.takedowns || 0), 'akali-true-damage': u => ((u.fx.viego || 0) + (u.takedowns || 0)) % 4, smeech: u => u.beatsOut }, tale = u => Math.round(TALE[u.champ]?.(u) || 0);
    const now = u => [u.id, Math.round(u.maxHp), Math.round(u.ad), Math.round(u.adp || 0), Math.round(u.ap - 100), Math.round(armorOf(u)), Math.round(mrOf(u)), +u.as.toFixed(2), Math.round(u.crit), Math.round(u.vamp + (u.slayerVamp || 0) + hojVamp(u)), Math.round(u.amp), Math.round(drOf(u)), +(u.manaRegen || 0).toFixed(1), u.range, tale(u), Math.round(u.st.gun || 0)]; // STAT below
    const snap = tt => frames.push({ ...(snaps++ % 5 ? {} : { n: tally(), s: all.filter(u => u.alive).map(now) }), t: +tt.toFixed(1), u: all.map(u => [u.id, u.r, u.c, Math.max(u.alive ? 1 : 0, Math.round(u.hp)), Math.round(shieldOf(u)), Math.round(u.mana), u.alive ? 1 : 0, ...(countsOf(u).length ? [countsOf(u)] : [])]), e: ev.splice(0), ...(all.some(rolls) ? { b: all.filter(rolls).map(u => [u.id, ...[u.ball.x, u.ball.y, u.ball.hx, u.ball.hy, u.ball.wait > 0.3 ? 0 : u.ball.mult].map(v => +v.toFixed(3))]) } : {}) }); // b: who rolls a disco ball: where, which way, how big (0: not out yet)
    const setAd = u => { u.ad = u.baseAd * (1 + u.adp / 100); }, setAs = u => { if (hasIt(u, 'silvermere-dawn')) { u.as = 0.5; return; } if (u.champ === 'jhin') { const e = u.asB * 0.8 - (u.asConv || 0); u.asConv = (u.asConv || 0) + e; u.adp += e; setAd(u); u.as = u.baseAs; return; } u.as = u.baseAs * (1 + u.asB / 100); }; // Jhin: 1% bonus Attack Speed → 0.8% Attack Damage
    const hpPct = u => u.hp / u.maxHp, hojVamp = u => [0, 12, 25][u.flags?.hoj || 0] * (hpPct(u) < 0.5 ? 2 : 1);
    const armorOf = u => u.armor * (u.deb.sunder > t ? 0.7 : 1), mrOf = u => u.mr * (u.deb.shred > t ? 0.7 : 1);
    const unstoppable = u => (u.unstop || 0) > t || u.flags.titanFull;
    function drOf(u) {
      let d = u.drBase0 || 0;
      if (u.drMax && u.drMax > (u.drBase || 0)) d += (u.drMax - u.drBase) * (1 - hpPct(u));
      if (u.flags.steadfast) d += u.flags.steadfast * (hpPct(u) > 0.5 ? 15 : 5);
      const mi = SIDE[u.side].mist; if (mi && mi.u.alive && t < mi.until && dist(u, mi.u) <= 1) d += mi.dr;
      return Math.min(75, d);
    }
    // URF Overtime (LoL Wiki, patch 13.22+): from 30 s, every second stacks +10% damage, +10% attack speed, −10% healing & shielding received and −10% CC duration (last two capped at 70%)
    const otN = () => (t > OT ? Math.floor(t - OT + 1e-6) : 0), otCut = () => 1 - Math.min(0.7, 0.1 * otN());
    function addShield(u, v, dur, decay, kda) { v *= (1 + iv(u, 'crownguard', 0.2, 0.5)) * (u.healMult || 1) * otCut(); u.recv = (u.recv || 0) + v; if (hasIt(u, 'forbidden-idol')) { u.maxHp += v * 0.5; u.hp += v * 0.5; return; } u.shields.push({ v, v0: v, until: t + dur, decay: decay ? dur : 0 }); if (rec && v >= 1 && u.alive) fx('shield', u, { d: dur, ...(kda ? { kda: 1 } : {}) }); }
    function heal(u, v) { if (!u.alive || !(v > 0)) return; v *= (u.deb.wound > t && !hasIt(u, 'mittens') ? 0.67 : 1) * (1 + iv(u, 'crownguard', 0.2, 0.5)) * (u.healMult || 1) * otCut(); const got = Math.min(v, u.maxHp - u.hp); if (v > got) augs(u.side, 'over', u, v - got); u.recv = (u.recv || 0) + got; if (rec) { u.seen = (u.seen || 0) + got; if (u.seen >= 10) { ev.push(['h', u.id, Math.round(u.seen)]); u.seen = 0; } } u.hp = Math.min(u.maxHp, u.hp + v); return got; }
    /* No mana while what the ability gave is still running (client: ManaLockHandle, let go when the effect is removed or the empowered attacks are spent; seen in the duels of 19.2: Gragas 5 s, Ashe 6 attacks, Briar 3, Tibbers and Shyvana as long as the shield holds) */
    const held = u => !!(u.next && u.next.k > 0 || u.hold && (t < u.hold.till - 1e-6 && (!u.hold.shield || u.shields.length) || (u.hold = null)));
    function gainMana(u, v) { if (!u.maxMana || u.violin /* Jhin: rounds left, not mana */ || u.manaLock > 1e-6 || u.castLock > 1e-6 || held(u)) return; u.mana = Math.min(u.maxMana * 2, u.mana + v * (u.manaMult || 1)); }
    function kill(u, src) {
      if (u.revive && !u.flags.revived) { u.flags.revived = true; u.hp = u.maxHp; u.asB += u.revive.asPct; setAs(u); u.drain = u.revive.drainPct; fx('revive', u, {}); return; } // Olaf: heal to full, +100% AS, lose 22% max Health each second
      if (u.hurtBy) u.hurtBy.forEach(v => { v.takedowns = (v.takedowns || 0) + 1; });
      u.alive = false; u.hp = 0; u.shields = []; if (rec) ev.push(['k', u.id]); if (src?.champ === 'dr-mundo' && src.star >= 3 && !src.clone) coin(src, 4); // client: GoldPerKill 0/0/4
      onDeath(u, src);
    }
    function titanStack(u) { const k = iv(u, 'titans-resolve', 1, 2); if (!k || u.st.titan >= 25) return; u.st.titan++; u.adp += 2 * k; u.ap += 2 * k; setAd(u); if (u.st.titan === 25) { u.maxHp *= 1 + 0.15 * k; u.hp *= 1 + 0.15 * k; u.flags.titanFull = true; } }
    function pykeCheck(v) { // Pyke: "Whenever an enemy drops below AP 10% max Health, instantly cast on them, then dash back to the current target"
      if (!v.alive || v.flags.pyked) return;
      for (const p of foes(v)) { if (!p.pyke || !p.alive || p.stun > 0) continue; if (hpPct(v) * 100 < NV(p, 0)) { v.flags.pyked = true; const back = p.target, r0 = p.r, c0 = p.c; moveTo(p, v); exec(p, p.castOps, v); if (back && back.alive) { p.target = back; moveTo(p, back); } else { p.r = r0; p.c = c0; } return; } }
    }
    function thresholds(u) {
      if (!u.alive) return; const p = hpPct(u), f = u.flags;
      const bt = iv(u, 'bloodthirster', 1, 2); if (!f.bt && bt && p <= 0.5) { f.bt = true; addShield(u, u.maxHp * 0.25 * bt, 99); u.vamp += 15 * bt; }
      if (!f.zhonya && hasIt(u, 'zhonyas-paradox') && p <= 0.4) { f.zhonya = true; u.untarg = t + 3; u.invuln = t + 3; u.unstop = Math.max(u.unstop || 0, t + 3); all.forEach(v => { if (v.target === u) v.target = null; }); }
      const sg = iv(u, 'steraks-gage', 1, 2); if (!f.sterak && sg && p <= 0.6) { f.sterak = true; addShield(u, u.maxHp * 0.4 * sg, 2 + 2 * sg, true); }
      const eon = iv(u, 'edge-of-night', 0.15, 1); if (!f.eon && eon && p <= 0.4) { f.eon = true; u.untarg = t + 1; u.stun = 0; u.deb = {}; heal(u, (u.maxHp - u.hp) * eon); all.forEach(v => { if (v.target === u) v.target = null; }); }
      const vow = iv(u, 'protectors-vow', 0.2, 0.5); if (!f.vow && vow && p <= 0.4) { f.vow = true; gainMana(u, vow > 0.2 ? 30 : 15); addShield(u, u.maxHp * vow, 99); }
      if (u.synth && !f.synth && p <= u.synth.at) { f.synth = true; addShield(u, (u.recv || 0) * u.synth.pct, u.synth.dur); }
      if (u.beat && !f.mounted && p <= 0.5) { f.mounted = true; u.mounted = true; fx('mount', u, {}); u.maxMana = Math.max(0, u.maxMana - 45); (u.hots = u.hots || []).push({ v: u.maxHp / 1.5, until: t + 1.5 }); }
      if (u.atList) u.atList.forEach(a => { if (!a.done && p * 100 <= a.pct) { a.done = true; exec(u, a.ops, u.target); } });
      if (u.bias && u.champ === 'kayn' && !f.shadow && p <= 0.7) { f.shadow = true; u.kaynShadow = true; if (rec) ev.push(['v', 'form', u.id, { k: 1 }]); u.untarg = t + 0.75; all.forEach(v => { if (v.target === u) v.target = null; }); } // Kayn Bias: Shadow Assassin at 70% Health
      if (u.mariachi) { if (p > 0.5) f.leapt = false; else if (!f.leapt) { f.leapt = true; const e = foes(u).sort((a, b) => dist(a, u) - dist(b, u))[0]; if (e) { const oc = occ(); const far = nbrs(u.r, u.c).flatMap(([y, x]) => [[y, x], ...nbrs(y, x)]).filter(([y, x]) => !oc.has(y * 7 + x)).sort((a, b) => dist({ r: b[0], c: b[1] }, e) - dist({ r: a[0], c: a[1] }, e))[0]; if (far) { u.r = far[0]; u.c = far[1]; } } } } // Mariachi: below 50% Health Nidalee leaps away (2 hexes — model) and is back in Human form
    }
    function direct(src, dst, v) { // true damage from burn / self drain: no amp / crit / resist
      if (!dst.alive || dst.invuln > t || src !== dst && hasIt(dst, 'mittens')) return; let post = v; for (const s of dst.shields) { const a = Math.min(s.v, post); s.v -= a; post -= a; if (post <= 0) break; }
      dst.hp -= post; if (src !== dst) { src.dealt += v; by(src, 'true', v); dst.taken += v; if (src.champ === 'viego' || src.champ === 'akali-true-damage') (dst.hurtBy = dst.hurtBy || new Set()).add(src); } if (dst.hp <= 0) kill(dst, src);
    }
    function onHitFx(src, dst) {
      const mo = iv(src, 'morellonomicon', 1, 2), rb = iv(src, 'red-buff', 1, 2);
      if (mo) { dst.deb.burn = { until: t + 10, src, pct: mo }; dst.deb.wound = Math.max(dst.deb.wound || 0, t + 10); }
      if (rb) { dst.deb.burn = { until: Math.max(t + 5, dst.deb.burn?.until || 0), src, pct: Math.max(rb, dst.deb.burn?.until > t ? dst.deb.burn.pct : 0) }; dst.deb.wound = Math.max(dst.deb.wound || 0, t + 5); }
      const lw = iv(src, 'last-whisper', 3, 99), vs = iv(src, 'void-staff', 5, 99); if (lw) dst.deb.sunder = Math.max(dst.deb.sunder || 0, t + lw);
      if (vs) dst.deb.shred = Math.max(dst.deb.shred || 0, t + vs);
    }
    // Trickshot (video BV1eZS8zUE5m 76.0-76.8): what was thrown flies on to the nearest enemy it has not hit yet, as fast as it came, and deals its part on arrival; Draven's record leaves a vortex wherever it lands
    const flight = (u, d) => d <= 1 ? 0.06 : BOLT[u.champ] ? d / (BOLT[u.champ] / 212) : 0.18; // how long a basic attack is under way
    function bounce(src, first, raw, type, isAbility) {
      const seen = [first], land = src.landOps; let left = src.bounces || 1;
      const go = from => { if (left-- <= 0) return; const near = L => L.sort((a, b) => dist(a, from) - dist(b, from))[0], n = near(foes(src).filter(v => !seen.includes(v))) || near(foes(src).filter(v => v !== from)); if (!n) return;
        const fly = +Math.max(0.1, dist(from, n) / (isAbility ? 8 : 10)).toFixed(2); raw *= src.ricochet / 100; const v = raw, k = Math.pow(src.ricochet / 100, seen.length); seen.push(n); if (rec) ev.push(['x', 'ricochet', from.id, n.id, src.id, isAbility ? 1 : 0, fly]);
        later.push({ at: t + fly, u: src, tgt: n, aim: src.aim, free: true, ops: [{ op: 'call', f: () => { if (n.alive) hit(src, n, v, type, isAbility, true); if (land) exec(src, land.map(o => ({ ...o, mult: k })), n, { free: true }); go(n); } }] }); };
      go(first); // a basic attack deals its damage on arrival, so this is where it is
    }
    function hit(src, dst, raw, type, isAbility, sub) {
      if (!dst || !dst.alive || !src || !(raw > 0) || dst.invuln > t) return 0;
      if (dst.tumble && t - dst.tumble.cd >= 4) tumble(dst);
      let crit = false;
      if ((!isAbility || src.precision) && !sub && Math.random() * 100 < src.crit) { raw *= src.critDmg / 100; crit = true; src.lastCrit = true; }
      if (isCapt(src) && SIDE[src.capt.side].classical) raw *= 0.9; // Classical: the Captivated deal 10% reduced damage
      const amp = src.amp + (src.classical ? Math.floor(stats[src.side].captSec / 6) : 0) + (src.st.flail || []).filter(x => x > t).length * iv(src, 'strikers-flail', 5, 10) + (dst.role === 'Tank' ? 15 * nIt(src, 'giant-slayer') + 30 * nIt(src, 'radiant-giant-slayer') : 0) + (hasIt(src, 'snipers-focus') && dist(src, dst) >= 4 ? 40 : 0);
      if (crit && emb(src, 'renegade') && Math.random() < .5) raw *= 1.4;
      if (emb(src, 'slayer')) raw *= 1 + .4 * (1 - hpPct(dst));
      raw *= Math.max(0, 1 + (amp + (emb(src, 'juggernaut') ? 5 * src.maxHp / 1000 : 0)) / 100); raw *= 1 + 0.1 * otN(); if (src.dmgMult) raw *= src.dmgMult;
      if (src.champ === 'locke' && dst.st.nails) raw *= 1 + 0.15 * dst.st.nails;
      if (SIDE[src.side].paint && isPainted(dst)) raw *= 1.08; // Akali K/DA: painted enemies are 8% Vulnerable
      const res = (type === 'true' ? 0 : type === 'physical' ? armorOf(dst) : mrOf(dst)) * (1 - ((src.penNow || 0) + (isAbility && src.castPen ? src.castPen : 0)) / 100);
      let post = raw * 100 / (100 + Math.max(-50, res)) * (1 - drOf(dst) / 100);
      if (dst.role === 'Assassin' && !dst.monster && dst.target && dst.target !== src) post *= 0.85;
      if (isAbility && dst.abilityDr) post *= 1 - dst.abilityDr / 100;
      if (!isAbility) post *= 1 - iv(dst, 'bramble-vest', 0.05, 0.1);
      if (hasIt(dst, 'deaths-defiance') && post > 0) { const k = post / 2; post -= k; (dst.pain = dst.pain || []).push({ v: k / 4, k: 4 }); }
      if (dst.flatRedN != null) post = Math.max(0, post - NV(dst, dst.flatRedN));
      if (dst.ab.flatRed) post = Math.max(0, post - (dst.ab.flatRed[dst.star - 1] || dst.ab.flatRed[0]) * dst.ap / 100);
      if (src.augSoulTrue > 0) post *= 1 + src.augSoulTrue; // bonus true damage is evaluated after resistances and reductions, before shields
      { const D = SIDE[dst.side].dummy; if (D && D.shield && D !== dst && D.alive && post > 0) { if (isAbility || !sub) onHitFx(src, dst); return hit(src, D, raw / Math.max(.01, 1 + amp / 100), type, isAbility, true); } } // Sacrificial Dummy: takes what the champions would take
      const pre = post;
      for (const s of dst.shields) { const a = Math.min(s.v, post); s.v -= a; post -= a; if (post <= 0) break; }
      { const L = SIDE[dst.side].link; if (L && L.mel === dst && L.rell.alive && post > 0) { const part = post * L.move; post -= part; const r = L.rell; let left = part; for (const s of r.shields) { const a = Math.min(s.v, left); s.v -= a; left -= a; if (left <= 0) break; } r.hp -= left; r.taken += part; if (r.hp <= 0) kill(r, src); else thresholds(r); } // R&B: 70% of what Mel takes goes to Rell
        const M = SIDE[src.side].link; if (M && M.mel === src) heal(M.rell, pre * M.heal); }
      { const p = SIDE[src.side].prodigyHeal; if (p && isAbility && src.isT && src.isT(p.name)) { const lo = allies(src).sort((a, b) => hpPct(a) - hpPct(b))[0]; if (lo) heal(lo, pre * p.pct); } } // 5 Prodigy
      dst.hp -= post; (dst.st.helpers = dst.st.helpers || {})[src.id] = 1; src.dealt += raw; by(src, type, raw); dst.taken += raw; if (src.champ === 'viego' || src.champ === 'akali-true-damage') (dst.hurtBy = dst.hurtBy || new Set()).add(src);
      if (type === 'physical' && src.champ && !src.clone) stats[src.side].physicalDamage += Math.max(0, pre);
      if (!sub) [src, dst].forEach(c => { if (c.collabN == null || c.inspired) return; if (++c.collabN >= 8) { c.inspired = true; const p = SIDE[c.side].collab.pct; c.adp += p; c.ap += p; setAd(c); stats[c.side].inspire++; } }); // Collab inspiration
      { const R = SIDE[src.side].rock; if (R && src.isT && src.isT(R.name)) { R.dmg += post; if (R.tier >= 1 && R.idol && R.idol.alive) heal(R.idol, post * 0.1); } } // Rock: the Idol heals for 10% of damage dealt by Rock champions
      dst.lost = (dst.lost || 0) + Math.max(0, pre); if (SIDE[src.side].score) SIDE[src.side].score(src, type, pre);
      if (dst.rewindPct && post > 0) (dst.rw = dst.rw || []).push({ v: post * dst.rewindPct / 400, k: 4 });
      const vamp = src.vamp + hojVamp(src) + (src.slayerVamp || 0);
      if (vamp) heal(src, pre * vamp / 100);
      { const gb = iv(src, 'hextech-gunblade', 0.2, 0.4); if (gb) { const L = allies(src).filter(v => v !== src /* an ally, not the holder: Omnivamp is what heals them */).sort((a, b) => hpPct(a) - hpPct(b)), give = (v, k) => { if (v) src.st.gun = (src.st.gun || 0) + (heal(v, pre * gb * k) || 0); }; give(L[0], 1); if (SIDE[src.side].aug['armed-and-generous']) give(L[1], .75); } }
      if (type === 'magic' && hasIt(src, 'wits-end')) heal(src, pre * 0.25);
      if (type === 'magic' && hasIt(src, 'blighting-jewel') && !(sub && dst.st.blight > t)) { dst.st.blight = t + 0.5; if (dst.mr > 0) dst.mr = Math.max(0, dst.mr - 2); else gainMana(src, 2); }
      if (hasIt(dst, 'moguls-mail') && (dst.st.mogul || 0) < 35) { dst.st.mogul = (dst.st.mogul || 0) + 1; dst.armor++; dst.mr++; dst.maxHp += 3; dst.hp += 3; if (dst.st.mogul === 35) { dst.st.mogulAt = t; if (!dst.clone) coin(dst, 1, 'moguls-mail'); } }
      if (dst.hp > 0 && dst.hp < dst.maxHp * 0.12 && hasIt(src, 'gold-collector') && src.side !== dst.side) { executed(dst); if (dst.champ && !dst.monster && !src.clone && Math.random() < 0.25) coin(src, 1, 'gold-collector'); dst.revive = null; dst.hp = 0; }
      if (dst.role === 'Tank') gainMana(dst, Math.min(42.5, raw * 0.01 + pre * 0.03));
      if (!sub) { onHitFx(src, dst); titanStack(dst); if (crit && iv(src, 'strikers-flail', 1, 1)) src.st.flail = (src.st.flail || []).filter(x => x > t).concat(t + 5).slice(-4); }
      const bv = iv(dst, 'bramble-vest', 100, 200); if (!isAbility && bv && !(dst.st.bramble > t)) { dst.st.bramble = t + 2; foes(dst).filter(v => dist(v, dst) <= 1).forEach(v => hit(dst, v, bv, 'magic', true, true)); }
      if (rec && (isAbility || crit)) ev.push(['d', dst.id, Math.round(raw), crit ? 1 : 0, isAbility ? 1 : 0, type[0]]);
      let ghoulAt = null;
      if (dst.hp > 0 && dst.hp < dst.maxHp * 0.1 && SIDE[src.side].penta && SIDE[src.side].penta.left > 0 && src.side !== dst.side && !dst.summon) { SIDE[src.side].penta.left--; executed(dst); augs(src.side, 'exec', dst); dst.revive = null; dst.hp = 0; ghoulAt = { r: dst.r, c: dst.c, maxHp: dst.maxHp, ad: dst.ad }; } // Pentakill: the first N enemies below 10% Health are executed and summon an allied ghoul in their place
      if (src.kaynShadow && !sub && dst.alive) hit(src, dst, raw * 0.35, 'magic', isAbility, true); // Kayn Bias: Shadow Assassin deals 35% bonus magic damage
      if (dst.hp <= 0) { const over = -dst.hp; kill(dst, src); if (rec && !dst.alive && isAbility && src.champ === 'lee-sin') fx('fling', src, { to: dst.id }); // his blow sends whoever it kills flying off the arena (BV1vgUYzsEg1 22:52.8)
        if (!dst.alive && src.side !== dst.side) {
          if (hasIt(src, 'rapid-firecannon')) src.range++; // only the range grows; the 8% Damage Amp are its stats
          if (!sub && hasIt(src, 'ludens-tempest')) foes(src).sort((a, b) => dist(a, dst) - dist(b, dst)).slice(0, 2).forEach(v => hit(src, v, over + 130, 'magic', true, true)); } }
      else { thresholds(dst); pykeCheck(dst); }
      if (ghoulAt) { const G = M19.pentakill || {}; const X = SIDE[src.side]; const maiden = X.penta.maiden && !X.penta.maidenDone; if (maiden) X.penta.maidenDone = true; const k = maiden ? (G.ironMaidenMult ?? 2.5) : 1;
        summon(src.side, { name: maiden ? '강철의 여인' : '구울', hp: ghoulAt.maxHp * (G.ghoulHpPct ?? 40) / 100 * k, ad: ghoulAt.ad * (G.ghoulAdPct ?? 40) / 100 * k, as: 0.8, armor: 30 * k, mr: 30 * k, range: 1 }, ghoulAt, { ghoul: true }); stats[src.side].ghouls++; }
      if (!sub && src.tango && dst.alive) { dst.deb.burn = { until: Math.max(t + 3, dst.deb.burn?.until || 0), src, pct: 1 }; dst.deb.wound = Math.max(dst.deb.wound || 0, t + 3); }
      if (!sub && src.goth && dst.alive && !dst.st.gothed) { dst.st.gothed = true; const st8 = dst.ad * 0.08; dst.baseAd *= 0.92; setAd(dst); src.baseAd += st8 / (1 + src.adp / 100); setAd(src); }
      if (crit && src.captOnCrit && dst.alive) captivate(src, dst, src.captOnCrit);
      if (!sub && !isAbility && emb(src, 'swiftstriker') && dst.alive) hit(src, dst, swiftDmg, 'true', false, true);
      if (isAbility && !sub && emb(src, 'classical') && dst.alive) captivate(src, dst, 3);
      if (!sub && !isAbility) { if (src.front12) { src.front12 = false; if (dst.alive) hit(src, dst, src.maxHp * .12, 'magic', false, true); } augs(dst.side, 'struck', dst, src); augs(src.side, 'strike', src, dst); }
      if (dst.alive) augs(src.side, 'harm', src, dst, isAbility);
      if (!sub && src.trueDmg) hit(src, dst, raw * src.trueDmg / 100, 'true', isAbility, true);
      if (src.ricochet && !sub) bounce(src, dst, raw, type, isAbility);
      return raw;
    }

    /* ---------- shapes, movement and timing of abilities ---------- */
    const RIM = [[4.25, -3.62], [-1.98, 2.2], [8.59, 3.86], [7.78, 8.17], [.78, -1.85], [7.63, -2.18]]; // where Zeri's shades stand, measured in Riot's video NCaLi3NL4Cw through the arena's camera
    const ROUND = [2, 3, 1, 4, 0, 5]; // the way she runs past them: the right side first, then the front (BV1YkkHzGERo 0:38.2)
    const LINE_W = 0.56, px = h => ({ x: h.c + (h.r & 1 ? 0.5 : 0), y: h.r * 0.8660254 }); // board plane, 1 = one hex
    const fx = (kind, u, o) => { if (rec) ev.push(['v', kind, u.id, o]); };
    const xy = h => { const q = h.x != null ? h : px(h); return [+q.x.toFixed(2), +q.y.toFixed(2)]; };
    const aimAt = (u, v) => ({ o: px(u), t: px(v), hex: { r: v.r, c: v.c } });
    function rel(a, v) { const p = px(v), dx = a.t.x - a.o.x, dy = a.t.y - a.o.y, L = Math.hypot(dx, dy) || 1, ex = dx / L, ey = dy / L, qx = p.x - a.o.x, qy = p.y - a.o.y; const d = qx * ex + qy * ey, w = qx * ey - qy * ex; return { d, w: Math.abs(w), ang: Math.abs(Math.atan2(w, d)) * 57.2958 }; }
    const inLine = (u, T, len, w, a = u.aim || (T && aimAt(u, T))) => !a ? [] : foes(u).map(v => ({ v, q: rel(a, v) })).filter(x => x.q.d > 0.05 && x.q.d <= len + 0.45 && x.q.w <= w).sort((x, y) => x.q.d - y.q.d).map(x => x.v);
    const inCone = (u, T, len, deg) => { const a = T ? aimAt(u, T) : u.aim; return !a ? [] : foes(u).filter(v => { const q = rel(a, v); return v === T || (Math.hypot(q.d, q.w) <= len + 0.3 && q.ang <= deg); }); };
    const later = []; // hits and moves that happen after the cast began: { at, u, ops, tgt, aim, free } (free: lands even if the caster has died)
    // A channel whose target is gone: what was still to come is dropped and the champion is free again
    const breakOff = () => all.forEach(u => { if (!u.chan) return; if (!u.alive || u.castLock <= 0) { u.chan = null; return; } if (u.chan.alive) return; for (let i = later.length - 1; i >= 0; i--) if (later[i].u === u && later[i].tgt === u.chan) later.splice(i, 1); u.chan = null; u.castLock = 0; u.manaLock = Math.min(u.manaLock, MANA_LOCK); fx('cut', u); });
    const plan = (dur, u, ops, tgt, free) => later.push({ at: t + dur, u, ops, tgt, aim: u.aim, free });
    function runLater() { if (!later.length) return; const due = later.filter(x => x.at <= t + 1e-6); if (!due.length) return; for (let i = later.length - 1; i >= 0; i--) if (later[i].at <= t + 1e-6) later.splice(i, 1);
      due.sort((a, b) => a.at - b.at).forEach(x => { if (!x.u.alive && !x.free) return; if (x.fly && x.tgt && !x.tgt.alive && onward(x)) return; const keep = x.u.aim; x.u.aim = x.aim; exec(x.u, x.ops, x.tgt, x); if (x.u.aim === x.aim) x.u.aim = keep; }); }
    // Whoever a missile was meant for has died while it was in the air: it flies on to the enemy next to that one
    function onward(x) { if (x.fly > 2) return false; const v = foes(x.u).filter(e => !(e.untarg > t)).sort((a, b) => dist(a, x.tgt) - dist(b, x.tgt))[0]; if (!v) return false;
      const d = Math.max(0.12, dist(v, x.tgt) / x.spd); fx('shot', x.u, { p: xy(x.tgt), to: v.id, d: +d.toFixed(2), ric: 1, ...(x.as ? { as: x.as } : {}) }); later.push({ ...x, at: t + d, tgt: v, aim: aimAt(x.tgt, v), fly: x.fly + 1 }); return true; }
    // An ability that is still going on turns to the next enemy the moment its target dies, not only when its next strike is due
    function turnOver() { for (const u of all) { const d = u.target; if (!u.alive || !d || d.alive || u.chan || !(u.castLock > 0 || later.some(x => x.u === u && !x.free && x.tgt === d))) continue;
      const v = next(u); if (!v || v === d) continue; later.forEach(x => { if (x.u === u && !x.free && x.tgt === d) x.tgt = v; }); fx('turn', u, { from: d.id, to: v.id }); } }
    const place = (u, h, how) => { if (!h || (u.r === h.r && u.c === h.c)) return; const from = xy(u); u.r = h.r; u.c = h.c; if (how) fx(how, u, { p: from, q: xy(h) }); };
    const freeHex = (ok, score) => { const oc = occ(); let best = null, bs = Infinity; for (let r = 0; r < 8; r++) for (let c = 0; c < 7; c++) { if (oc.has(r * 7 + c)) continue; const h = { r, c }; if (ok && !ok(h)) continue; const k = score(h); if (k < bs) { bs = k; best = h; } } return best; };
    function through(u, len) { // run along the aimed line and stop on the free hex behind the last enemy on it
      const a = u.aim; if (!a) return; const L = inLine(u, null, len, LINE_W); const end = L.length ? rel(a, L[L.length - 1]).d + 1 : 1;
      place(u, freeHex(h => rel(a, h).d > 0.3, h => { const q = rel(a, h); return Math.abs(q.d - end) + q.w * 1.6; }), 'dash');
    }
    function pull(u, v, max) { if (unstoppable(v) || dist(u, v) <= 1) return; const p = max && px(v); place(v, freeHex(h => dist(h, u) < dist(v, u) && (!max || Math.hypot(px(h).x - p.x, px(h).y - p.y) <= max), h => dist(h, u) * 3 + dist(h, v) * 0.5), 'pulled'); v.atkCd = Math.max(v.atkCd, 0.4); }
    function push(u, v, n) { if (unstoppable(v)) return; const a = u.aim || aimAt(u, v), d0 = rel(a, v).d; place(v, freeHex(h => dist(h, v) <= n && rel(a, h).d > d0 + 0.3, h => { const q = rel(a, h); return Math.abs(q.d - d0 - n) + q.w * 1.5; }), 'pulled'); }
    const isPainted = v => { const P = SIDE[v.side === 'P' ? 'E' : 'P'].paint; return !!P && (P.units.has(v.id) || P.hexes.has(v.r * 7 + v.c)); };
    const xTurn = (u, C) => { const a = px(u), b = px(C), x = b.x - a.x, y = b.y - a.y; return Math.hypot(x, y) < 0.1 ? 0 : Math.atan2(y, x); }; // the X stands at 45° to the way Pyke faces (BV12yCYzYE6Y 1:13.6)
    const shapeOf = (u, T, sel) => { let m; // what the ground effect of a selection looks like
      const C = T || (u.aim && u.aim.hex), a = u.aim || (T && aimAt(u, T));
      if ((m = sel.match(/^line([\d.]+)?(?:w([\d.]+))?/)) && a) { const dx = a.t.x - a.o.x, dy = a.t.y - a.o.y, L = Math.hypot(dx, dy) || 1, n = /\./.test(m[1]) ? +m[1] : Math.min(+(m[1] || 9) + 0.5, 9); return ['line', { p: xy(a.o), q: xy({ x: a.o.x + dx / L * n, y: a.o.y + dy / L * n }), w: +(m[2] || LINE_W) }]; }
      if ((m = sel.match(/^cone(\d)?|^semi/)) && a) return ['cone', { p: xy(a.o), q: xy(a.t), r: m[0] === 'semi' ? 1.5 : +(m[1] || 2) + 0.4, deg: m[0] === 'semi' ? 95 : 36 }];
      if (sel === 'row' && C) return ['line', { p: [-0.6, +px(C).y.toFixed(2)], q: [7.1, +px(C).y.toFixed(2)], w: 0.5 }];
      if (sel === 'xO' && C) return ['cross', { p: xy(C), r: 3, g: xTurn(u, C) }];
      if ((sel === 'adj' || /^(r|others)\d$/.test(sel)) && C) return ['ring', { p: xy(C), r: sel === 'adj' ? 1.4 : +sel.slice(-1) + 0.4 }];
      if (/^self\d$/.test(sel)) return ['ring', { p: xy(u), r: +sel[4] + 0.4 }];
      return null; };

    /* ---------- scripted abilities (js/abilities.js; numbers read from the ability text) ---------- */
    const adMult = u => u.ad0 ? u.ad / u.ad0 : 1; // 1 = the champion's own Attack Damage at its star level
    function NV(u, n, raw) {
      const e = u.nums && u.nums[n]; if (!e) return 0; const v = e.v[u.star - 1] ?? e.v[e.v.length - 1]; if (raw) return v; const L = e.lab;
      // Set 19 numbers are damage at 100 % Attack Damage / 100 Ability Power ("180/270/450 × AD + 60/90/135 × AP"), not a percentage of the champion's own AD
      const ad = adMult(u), ap = u.ap / 100;
      if (u.champ === 'yone') return Math.max(ad, ap) * v; // "scales Attack Damage or Ability Power, whichever is higher"
      if (e.terms) return e.terms.reduce((sum, [k, ...x]) => { const y = x[u.star - 1] ?? x[x.length - 1]; return sum + (k === 'AD' ? y * ad : k === 'AP' ? y * ap : k === 'HP' ? u.maxHp * y / 100 : k === 'ARMOR' ? u.armor * y / 100 : k === 'MR' ? u.mr * y / 100 : y); }, 0);
      if (/AD/.test(L)) return v * ad;
      if (/AP/.test(L)) return v * ap;
      return v;
    }
    function pick(u, tgt, s) {
      const F = foes(u); const byD = o => F.slice().sort((a, b) => dist(o, a) - dist(o, b)); const T = tgt && tgt.alive ? tgt : null;
      let m;
      if (s === 'tgt') return T ? [T] : [];
      const C = T || (u.aim && u.aim.hex); // an area still lands where it was aimed when its target has died meanwhile
      if (s === 'adj') return C ? F.filter(v => dist(v, C) <= 1) : [];
      if ((m = s.match(/^line([\d.]+)?(?:w([\d.]+))?(O)?$/))) return inLine(u, T, +(m[1] || 12), +(m[2] || LINE_W)).filter(v => !m[3] || v !== T);
      if ((m = s.match(/^cone(\d)?(O)?$/))) return inCone(u, T, +(m[1] || 2), 36).filter(v => !m[2] || v !== T);
      if (s === 'semiO') return inCone(u, T, 1, 95).filter(v => v !== T);
      if (s === 'row') return C ? F.filter(v => v.r === C.r) : [];
      if (s === 'xO') { if (!C) return []; const o = px(C), g = xTurn(u, C) + Math.PI / 4; return F.filter(v => { if (v === T) return false; const b = px(v), X = b.x - o.x, Y = b.y - o.y, m = X * Math.cos(g) + Y * Math.sin(g), n = Y * Math.cos(g) - X * Math.sin(g); return Math.min(Math.abs(m), Math.abs(n)) < 0.55 && Math.max(Math.abs(m), Math.abs(n)) <= 4.2; }); }
      if (s === 'firstFar' || s === 'firstTop') { const e = pick(u, T, s === 'firstFar' ? 'far' : 'top')[0]; return e ? inLine(u, e, 14, LINE_W, { o: px(u), t: px(e) }).slice(0, 1) : []; } // first enemy on the way
      if (s === 'line2hp') return inLine(u, T, 12, LINE_W).sort((a, b) => b.hp - a.hp).slice(0, 2);
      if (s === 'lineRest') { const h = u.aim?.top || []; return inLine(u, T, 12, LINE_W).filter(v => !h.includes(v)); }
      if (s === 'behindLeast') return T ? F.filter(v => v !== T && dist(u, v) >= dist(u, T)).sort((a, b) => a.items.length - b.items.length || dist(a, T) - dist(b, T)).slice(0, 1) : [];
      if (s === 'near2poi') return T ? byD(T).filter(v => v !== T).sort((a, b) => ((a.dots || []).some(d => d.src === u && d.until > t) ? 1 : 0) - ((b.dots || []).some(d => d.src === u && d.until > t) ? 1 : 0)).slice(0, 2) : [];
      if ((m = s.match(/^randSelf(\d)$/))) { const L = F.filter(v => dist(v, u) <= +m[1]); return L.length ? [L[Math.floor(Math.random() * L.length)]] : []; }
      if (s === 'painted') return F.filter(v => isPainted(v));
      if ((m = s.match(/^r(\d)$/))) return C ? F.filter(v => dist(v, C) <= +m[1]) : [];
      if ((m = s.match(/^others(\d)$/))) return C ? F.filter(v => v !== T && dist(v, C) <= +m[1]) : [];
      if ((m = s.match(/^self(\d)$/))) return F.filter(v => dist(v, u) <= +m[1]);
      if ((m = s.match(/^near(\d+)$/))) return byD(u).slice(0, +m[1]);
      if (s === 'near2o') return T ? byD(T).filter(v => v !== T).slice(0, 2) : [];
      if ((m = s.match(/^other(\d)$/))) return T ? byD(T).filter(v => v !== T).slice(+m[1], +m[1] + 1) : [];
      if (s === 'nearOther') return T ? byD(T).filter(v => v !== T).slice(0, 1) : [];
      if (s === 'adj3' || s === 'adj3w4') return T ? [T, ...byD(T).filter(v => v !== T && dist(v, T) <= (s === 'adj3' ? 2 : 4)).slice(0, 2)] : [];
      if (s === 'far') return F.length ? [byD(u).pop()] : [];
      if ((m = s.match(/^far(\d)$/))) return F.filter(v => dist(v, u) <= +m[1]).sort((a, b) => dist(u, b) - dist(u, a)).slice(0, 1);
      if (s === 'top') return F.length ? [F.slice().sort((a, b) => b.dealt - a.dealt)[0]] : [];
      if (s === 'top2hp') return F.slice().sort((a, b) => b.hp - a.hp).slice(0, 2);
      if (s === 'all') return F;
      if (s === 'allyAdj') { const a = u.st.ally && u.st.ally.alive ? u.st.ally : u; return F.filter(v => dist(v, a) <= 1); }
      return T ? [T] : [];
    }
    const dtype = (u, o) => o.t === 'p' ? 'physical' : o.t === 'm' ? 'magic' : o.t === 'true' ? 'true' : u.defType;
    function temp(u, key, v, dur, decay) { u[key] = (u[key] || 0) + v; (u.temps = u.temps || []).push({ key, v, cur: v, until: t + dur, dur, decay }); if (key === 'asB') setAs(u); if (key === 'adp') setAd(u); }
    function refreshChallengerGrace(u, dash = false) {
      const fx = u && u.augSpecials?.challengerGrace; if (!fx || !u.alive) return;
      if (!u.augGraceActive) { u.asB += fx.as || 30; setAs(u); u.augGraceActive = true; }
      u.augGraceUntil = t + (fx.duration || 4);
      if (dash) { const next = pickTarget(u); if (next) { u.target = next; moveTo(u, next); } }
    }
    function tumble(u) { u.tumble.cd = t; temp(u, 'drBase0', u.tumble.pct * u.ap / 100, 2); const from = xy(u); kite(u, u.target); fx('tumble', u, { p: from, q: xy(u), d: 2 }); } // Vayne passive (shared 4 s cooldown)
    function kite(u, T) { // "Dash to a nearby hex": stay in range of the target, step away from the closest enemies (ranged repositioning, not a gap-close)
      const oc = occ(); oc.delete(u.r * 7 + u.c); const F = foes(u); const tg = T && T.alive ? T : u.target;
      const cand = [[u.r, u.c], ...nbrs(u.r, u.c), ...nbrs(u.r, u.c).flatMap(([y, x]) => nbrs(y, x))].filter(([y, x], i, a) => !oc.has(y * 7 + x) && a.findIndex(q => q[0] === y && q[1] === x) === i);
      const score = ([y, x]) => { const h = { r: y, c: x }; const md = F.length ? Math.min(...F.map(v => dist(h, v))) : 9; const inR = !tg || dist(h, tg) <= u.range ? 100 : 0; return inR + md * 10 - dist(h, u); };
      const b = cand.sort((a, c) => score(c) - score(a))[0]; if (b) { u.r = b[0]; u.c = b[1]; }
    }
    function moveTo(u, o, behind) { const oc = occ(); const f = nbrs(o.r, o.c).filter(([y, x]) => !oc.has(y * 7 + x)); if (f.length) { const a0 = px(u), m = px(o), to = { x: 2 * m.x - a0.x, y: 2 * m.y - a0.y }, off = ([r, c]) => { const q = px({ r, c }); return Math.hypot(q.x - to.x, q.y - to.y) - (q.x - to.x) * Math.sign(to.y - a0.y) * 1e-3; /* of two equal ones the film takes the one on her left */ }; /* behind = on the side away from u (Evelynn) */ const b = f.sort((a, c) => behind ? off(a) - off(c) : dist({ r: a[0], c: a[1] }, u) - dist({ r: c[0], c: c[1] }, u))[0]; u.r = b[0]; u.c = b[1]; } }
    const kda3 = u => allies(u).filter(a => a.star >= 3 && a.isT && a.isT('K/DA')).length;
    const foxes = u => 6 + (u.star >= 3 ? 4 : 2) * (u.st.casts - 1);
    function hitsOf(u, o) {
      if (o.hitsFn === 'ahri') return Math.min(14, foxes(u)); // fox-fires: 6, +2 per cast (three stars: 4), up to 14
      if (o.hitsFn === 'jinx') return 16 + Math.floor(Math.max(0, u.asB) / 35); // 16 missiles, one more for every 35% bonus Attack Speed (the client's values)
      if (o.hitsFn === 'kayle') return u.st.swords || 0; // one for every attack since the cast
      if (o.hitsFn === 'viego') return 10 + Math.floor(((u.fx?.viego || 0) + (u.takedowns || 0)) / 8);
      return o.hits || o.k || 1;
    }
    function dmgOp(u, tgt, o) {
      let targets = pick(u, tgt, o.sel || 'tgt'); if (!targets.length && !o.sub && /^(line|cone)/.test(o.sel || '') && u.aim) { const v = next(u); if (v) { u.aim = aimAt(u, v); targets = pick(u, v, o.sel); } } // nobody left where it was going: what is still to come goes to the next one
      if (!targets.length) return;
      let base = o.ofHp ? u.maxHp * o.ofHp / 100 : o.ad ? u.ad * o.ad : NV(u, o.n); base *= o.mult || 1;
      if (o.kda3) base *= 1 + o.kda3 / 100 * kda3(u);
      if (o.beats) base += NV(u, 3) * (u.beats || 0);
      let hits = hitsOf(u, o);
      if (o.fx !== 0 && !o.sub) { const g = o.fx ? [o.fx, { p: xy(targets[0]), to: targets[0].id }] : shapeOf(u, tgt && tgt.alive ? tgt : null, o.sel || 'tgt') || ['hit', { to: targets[0].id, ids: targets.slice(0, 9).map(v => v.id) }]; fx(g[0], u, g[1]); }
      const type = dtype(u, o); const T0 = targets[0];
      const one = (v, val) => {
        if (!v.alive) return; let x = val;
        if (o.falloff && tgt) x *= Math.max(0, 1 - o.falloff * dist(v, tgt) / 100);
        if (o.vsTank && v.role === 'Tank') x *= 1 + o.vsTank / 100;
        if (o.pctHp) x = v.maxHp * NV(u, o.n) / 100;
        u.penNow = o.pen || 0; const hp0 = v.hp + shieldOf(v);
        if (o.pierceMult != null) x *= o.pierceMult;
        if (o.closest && targets.slice().sort((a, b) => dist(u, a) - dist(u, b)).indexOf(v) < o.closest.k) x *= 1 + o.closest.pct / 100;
        if (o.blues) { x *= 1 + 0.05 * Math.floor((v.st.blues || 0) / 3); v.st.blues = (v.st.blues || 0) + 1; }
        if (o.disc) { (v.discs = v.discs || []).push(x); fx('pile', u, { on: v.id, n: v.discs.length }); }
        u.landOps = o.land; hit(u, v, x, type, true, o.sub); u.landOps = null; u.penNow = 0;
        if (o.nail && v.alive) v.st.nails = (v.st.nails || 0) + 1;
        if (!v.alive) { if (o.manaOnKill) { u.mana += o.manaOnKill; } if (o.apOnKill) { u.ap += o.apOnKill; u.permAp = (u.permAp || 0) + o.apOnKill; } if (o.nextOnKill && u.next) u.next.k += o.nextOnKill;
          if (o.overkill) { const ex = Math.max(0, x - hp0); const nx = foes(u).filter(w => w !== v).sort((a, b) => dist(a, v) - dist(b, v))[0]; if (ex > 0 && nx) hit(u, nx, ex, type, true, true); }
          if (o.excess) { const ex = Math.max(0, x - hp0), L = foes(u).sort((a, b) => dist(a, v) - dist(b, v)).slice(0, o.excess); if (ex > 0) { L.forEach(w => { fx('shot', u, { p: xy(v), to: w.id, d: 0.2 }); hit(u, w, ex / L.length, type, true, true); }); } } }
        if (o.lifesteal) heal(u, Math.max(0, hp0 - Math.max(0, v.hp + shieldOf(v))) * o.lifesteal / 100);
        if (o.pctHpTrue) hit(u, v, v.maxHp * o.pctHpTrue / 100, 'true', true, true);
        if (o.resist) { if (o.resistType === 'armor') v.armor = Math.max(0, v.armor - o.resist); else v.mr = Math.max(0, v.mr - o.resist); }
        if (o.steal) { v.armor -= o.steal; v.mr -= o.steal; plan(0.8, u, [{ op: 'resist', v: o.steal }]); } // gained when the clones return
        if (o.markTrue) { if (v.st.leeMark) hit(u, v, x * o.markTrue, 'true', true, true); v.st.leeMark = true; }
      };
      if (o.bounce) { const step = (cur, prev, i) => { if (i >= o.bounce.n) return; const go = cur && cur.alive ? cur : foes(u).sort((a, b) => dist(a, prev || u) - dist(b, prev || u))[0]; if (!go) return; // the pinball flies on from enemy to enemy
          one(go, base * Math.max(o.bounce.min, Math.pow(1 - o.bounce.falloff, i))); const L = foes(u).filter(v => v !== go).sort((a, b) => dist(a, go) - dist(b, go)); const nx = (L.length > 1 ? L.filter(v => v !== prev) : L)[0] || (go.alive ? go : null), fly = nx ? Math.max(.1, dist(nx, go) * 212 / 1500) : 0; /* client: 1500 units a second between the enemies */
          if (nx && i + 1 < o.bounce.n) { fx('shot', u, { p: xy(go), to: nx.id, d: +fly.toFixed(2) }); later.push({ at: t + fly, u, ops: [{ op: 'call', f: () => step(nx, go, i + 1) }], tgt: nx, free: true }); } }; step(T0, null, 0); return; }
      if (o.split) base /= targets.length;
      if (o.pierce) { targets.slice().sort((a, b) => dist(u, a) - dist(u, b)).forEach((v, i) => { o.pierceMult = Math.max(o.pierce.min / 100, 1 - o.pierce.falloff * i / 100); const m = o.pierceMult, hit1 = () => { if (!v.alive) return; o.pierceMult = m; one(v, base); o.pierceMult = null; if (o.mark) fx('hit', u, { to: v.id, ids: [v.id] }); }, w = o.wave && dist(u, v) / o.wave; w ? later.push({ at: t + w, u, ops: [{ op: 'call', f: hit1 }], tgt: v, free: true }) : hit1(); }); o.pierceMult = null; return; } // wave: it hits each when it gets there
      if (o.spread) { for (let h = 0; h < hits; h++) { const L = targets.filter(v => v.alive); if (!L.length) break; one(L[h % L.length], base); } }
      else for (let h = 0; h < hits; h++) targets.forEach(v => one(v, base * (o.ramp ? Math.pow(1 + o.ramp, h) : 1)));
      if (u.encore && !o.sub && !o.noEnc && T0 && (o.sel || 'tgt') === 'tgt') { const n2 = foes(u).filter(v => v !== T0).sort((a, b) => dist(a, T0) - dist(b, T0))[0]; if (n2) one(n2, base * u.encore / 100); } // Encore: an extra projectile with reduced effectiveness (model: every single-target ability hit)
      if (o.recast && T0 && !T0.alive) { const nx = pickTarget(u); if (nx) { const d = u.script?.lock || CAST_T; u.target = nx; u.aim = aimAt(u, nx); u.castLock = d; u.manaLock = Math.max(u.manaLock, d); if (rec) ev.push(['c', u.id, nx.id, d, ++u.st.casts]); fx('doom', u, { to: nx.id }); plan(d, u, [{ ...o, mult: (o.mult || 1) * o.recast, noEnc: true }], nx); } } // "If they die, recast this ability at 70% effectiveness": the whole song again at once, on the next enemy, without any Mana
    }
    function exec(u, ops, tgt, ctx) { // ctx: a planned hit, which stays on the enemy it was meant for
      for (const o of ops || []) {
        if (!u.alive && !(ctx && ctx.free)) return;
        let T = ctx && tgt && tgt.alive ? tgt : (u.target && u.target.alive) && !(ctx && ctx.free) ? u.target : tgt;
        if (T && !T.alive && !(ctx && ctx.free)) T = next(u) || T; // the enemy it was meant for has died: the rest of the ability goes to another at once
        switch (o.op) {
          case 'hero': TL.augRules.heroes[u.champ].cast(API, u, T); break;
          case 'call': if (o.f === 'spendBeats') { u.beatsOut += u.beats; u.beats = 0; fx('beats', u, { n: 0 }); break; } o.f(); break;
          case 'flow': exec(u, foxes(u) > 14 ? o.b : o.a, T, ctx); break; // Ahri: once all 14 fox-fires have been gathered
          case 'mainOnly': if (!u.clone) exec(u, o.ops, T, ctx); break;
          case 'aimFar': { const e = pick(u, T, o.sel)[0] || T; if (e) { u.aim = aimAt(u, e); u.st.far = e; } break; }
          case 'fx': { if (o.star && u.star < o.star) break; const g = o.sel ? shapeOf(u, T && T.alive ? T : null, o.sel) : ['', {}]; if (g) fx(o.k || g[0], u, { ...(T ? { to: T.id } : {}), ...g[1], ...(o.d ? { d: o.d } : {}), ...(o.nFn ? { n: hitsOf(u, { hitsFn: o.nFn }) } : {}), ...(o.on ? { ids: pick(u, T && T.alive ? T : null, o.on).map(v => v.id) } : {}), ...(o.i != null ? { i: o.i, g: o.g } : {}) }); break; }
          case 'meeps': { const g = shapeOf(u, T && T.alive ? T : null, 'line'); if (!g) break; const { p, q } = g[1], v = [q[0] - p[0], q[1] - p[1]], far = (a, d, lo, hi) => d > 0 ? (hi - a) / d : d < 0 ? (lo - a) / d : 9; // to the edge of the board
            const k = Math.max(0.1, Math.min(1, far(p[0], v[0], -0.4, 6.9), far(p[1], v[1], -0.4, 6.5))), e = [+(p[0] + v[0] * k).toFixed(2), +(p[1] + v[1] * k).toFixed(2)]; fx('meeps', u, { p, q: e, d: +(Math.hypot(v[0], v[1]) * k / o.spd).toFixed(2) }); break; }
          case 'aim': { // best: the line through the most enemies (fresh: only counting unpainted ones)
            const L = foes(u); if (!L.length) break; const n = e => { const a = aimAt(u, e); return inLine(u, e, 12, LINE_W, a).filter(v => !o.fresh || !isPainted(v)).length + (e === T ? 0.5 : 0); };
            const e = o.best ? L.slice().sort((a, b) => n(b) - n(a))[0] : T; if (e) { u.aim = aimAt(u, e); u.aim.top = inLine(u, e, 12, LINE_W).sort((a, b) => b.hp - a.hp).slice(0, 2); } break; }
          case 'through': through(u, o.len || 12); break;
          case 'back': { const h = u.st.home; if (h) place(u, freeHex(null, x => dist(x, h)), 'dash'); break; }
          case 'home': u.st.home = { r: u.r, c: u.c }; break;
          case 'pull': pick(u, T, o.sel).sort((a, b) => dist(u, a) - dist(u, b)).slice(0, o.k || 9).forEach(v => { pull(u, v, o.max); if (o.stun && !unstoppable(v)) { v.stun = Math.max(v.stun, o.stun * otCut()); if (rec) ev.push(['s', v.id, +(o.stun * otCut()).toFixed(2), 0]); zap(u, v); } }); break;
          case 'push': if (T && T.alive) { push(u, T, o.k || 1); if (u.alive && dist(u, T) > 1) moveTo(u, T); } break;
          case 'resist': u.armor += o.v; u.mr += o.v; break;
          case 'hop': pick(u, T, o.sel).forEach(v => { fx('shot', u, { p: xy(T), to: v.id, d: o.d, hop: 1 }); later.push({ at: t + o.d, u, ops: o.ops, tgt: v, aim: aimAt(u, v), free: true }); }); break;
          case 'shot': { // projectiles: each flies to its enemy and only then takes effect
            const n = o.hitsFn ? hitsOf(u, o) : o.k || 1; let L = pick(u, T, o.sel || 'tgt'); if (!L.length) break; const aim3 = o.split && T ? (() => { const near = foes(u).filter(v => v !== T && dist(v, T) <= 2), rest = foes(u).filter(v => v !== T && dist(v, T) > 2), a = Math.round(n * o.split[1]), b = Math.round(n * o.split[2]), l = Array(n).fill(T); for (let i = 0; i < a + b; i++) { const k = Math.floor((i + 0.5) * n / (a + b)), g = i % 5 < 3 ? near : rest, h = g.length ? g : near.length ? near : rest; if (h.length) l[k] = h[i % h.length]; } return l; })() : null; // three quarters at the target, the rest on those round it and further away
            const list = aim3 || (o.spread ? Array.from({ length: n }, (_, i) => L[i % L.length]) : L.flatMap(v => Array(n).fill(v)).sort(() => 0));
            const per = o.spread || L.length === 1 ? 1 : L.length;
            list.forEach((v0, i) => { const due = t + (o.wait || 0) + (o.over ? o.over / list.length * per : o.gap || 0) * Math.floor(i / per), ops = i ? o.ops.map(q => ({ ...q, noEnc: true })) : o.ops;
              const go = () => { // it takes aim as it leaves: whoever has died by then is passed over for the nearest enemy left
                const v = v0.alive ? v0 : foes(u).sort((a, b) => dist(u, a) - dist(u, b))[0]; if (!v) return; const w = Math.max(0, due - t), way = o.path && TL.pick(Array.from({ length: TL.paths(o.path) }, (_, k) => k)), fly = o.fly || Math.max(0.1, (o.path ? TL.path(o.path, way, dist(u, v)).len : dist(u, v)) / (o.spd || 8));
                fx('shot', u, { ...(o.sky ? { sky: 1 } : { p: o.off && T ? xy(T) : xy(u) }), ...(o.off ? { off: 1 } : {}), ...(o.as ? { as: o.as } : {}), ...(o.path ? { way } : {}), to: v.id, d: +fly.toFixed(2), w: +w.toFixed(2) });
                later.push({ at: t + w + fly, u, ops, tgt: v, aim: aimAt(u, v), free: true, fly: 1, spd: o.spd || 9, as: o.as }); };
              if (due - t < DT) go(); else later.push({ at: due - DT, u, ops: [{ op: 'call', f: go }], tgt: null, aim: u.aim }); });
            break; }
          case 'rays': { const a = T ? aimAt(u, T) : u.aim; if (!a) break; const base = Math.atan2(a.t.y - a.o.y, a.t.x - a.o.x); // bullets of a shotgun blast: each stops at the first enemy in its way
            fx('cone', u, { p: xy(a.o), q: xy(a.t), r: o.len + 0.3, deg: o.deg });
            for (let i = 0; i < o.k; i++) { const g = base + (i / (o.k - 1) - 0.5) * 2 * o.deg / 57.2958; const v = inLine(u, null, o.len, LINE_W, { o: a.o, t: { x: a.o.x + Math.cos(g), y: a.o.y + Math.sin(g) } })[0] || (T && T.alive ? T : foes(u).filter(e => !(e.untarg > t) && dist(e, u) <= o.len + 1).sort((x, y) => dist(x, T || u) - dist(y, T || u))[0]); if (v) exec(u, o.ops, v, { free: true }); } break; }
          case 'burst': { if (!T) break; const o0 = px(T), seen = new Set(), go = () => { for (let i = 0; i < o.k; i++) { const g = i / o.k * 6.2832 + 0.4, a = { o: o0, t: { x: o0.x + Math.cos(g), y: o0.y + Math.sin(g) } }; fx('bolt', u, { p: xy(o0), q: xy({ x: o0.x + Math.cos(g) * o.len, y: o0.y + Math.sin(g) * o.len }) }); inLine(u, null, o.len, 0.45 * Math.min(1, 6 / o.k), a).filter(v => v !== T && !seen.has(v)).forEach(v => { seen.add(v); exec(u, o.ops, v, { free: true }); }); } }; if (o.wait) later.push({ at: t + o.wait, u, ops: [{ op: 'call', f: go }], tgt: null, aim: u.aim }); else go(); break; }
          case 'drain': { const N = Math.round(o.dur / .25), v0 = NV(u, o.n) / N, near = v => { const p = cube(u.r, u.c), q = cube(v.r, v.c), x = p[0] - q[0], y = p[1] - q[1]; return Math.sqrt(x * x + x * y + y * y) <= 2.8; }; /* client: true damage that never crits, four times a second, enemies within 2.8 hexes */ const L = pick(u, T, o.sel).filter(near); L.forEach(v => { fx('drain', u, { to: v.id, d: o.dur }); for (let k = 1; k <= N; k++) later.push({ at: t + k * .25, u, tgt: v, ops: [{ op: 'call', f: () => { if (!u.alive) return; if (!v.alive) { const w = foes(u).filter(e => !L.includes(e) && near(e)).sort((a, b) => dist(a, u) - dist(b, u))[0]; if (!w) return; L.push(w); v = w; fx('drain', u, { to: v.id, d: +(o.dur - (k - 1) * .25).toFixed(2) }); } const x = Math.min(v0, v.maxHp - 1), pr = u.precision; u.precision = false; hit(u, v, x, 'true', true, k > 1); u.precision = pr; v.maxHp = Math.max(1, v.maxHp - x); v.hp = Math.min(v.hp, v.maxHp); u.maxHp += x; u.hp += x; } }] }); }); break; }
          case 'discs': { if (!T || !T.discs || T.discs.length < 5) break; const sum = TL.sum(T.discs); T.discs = []; fx('pile', u, { on: T.id, n: 0 }); const L = foes(u).filter(v => v !== T).sort((a, b) => dist(a, T) - dist(b, T)).slice(0, 4); fx('ring', u, { p: xy(T), r: 1.6 }); hit(u, T, sum * 0.45, 'magic', true); L.forEach(v => { fx('shot', u, { p: xy(T), to: v.id, d: 0.25 }); hit(u, v, sum * 0.4 / L.length, 'magic', true); }); break; }
          case 'paint': { const P = SIDE[u.side].paint = SIDE[u.side].paint || { units: new Set(), hexes: new Set() }; const a = u.aim; if (!a) break; const L = inLine(u, null, 12, LINE_W), end = L.length ? rel(a, L[L.length - 1]).d : 1; L.forEach(v => P.units.add(v.id)); const hs = []; for (let r = 0; r < 8; r++) for (let c = 0; c < 7; c++) { const q = rel(a, { r, c }); if (q.d > -0.3 && q.d <= end + 0.5 && q.w <= 0.5) { P.hexes.add(r * 7 + c); hs.push(xy({ r, c })); } } fx('paint', u, { pts: hs }); break; }
          case 'refund': if (pick(u, T, o.sel).length <= o.max || (u.st.rowHit != null && u.st.rowHit <= o.max)) { u.mana = Math.min(u.maxMana * 2, u.mana + o.v); } break;
          case 'count': u.st.rowHit = pick(u, T, o.sel).length; break;
          case 'gold': coin(u, o.v); u.got = (u.got || 0) + o.v; break;
          case 'refreshAs': if ((u.atList || []).some(x => x.done)) { (u.temps || []).filter(x => x.key === 'asB' && x.decay).forEach(x => { u.asB += x.v - x.cur; x.cur = x.v; x.until = t + x.dur; }); if (!(u.temps || []).some(x => x.key === 'asB' && x.decay)) temp(u, 'asB', o.pct, o.dur, true); setAs(u); } break;
          /* Zeri: she stays on her hex; a shade of her shoots from the rim of the arena, each time from another side, through the target and a little further (Riot's own video of the Goth trait, NCaLi3NL4Cw) */
          case 'rim': { const V = T?.alive ? T : foes(u)[0]; if (V) fx('rim', u, { to: V.id, q: xy(V), n: ROUND, pts: ROUND.map(i => RIM[i]).map(([x, y]) => u.side === 'P' ? [x, y] : [+(6.5 - x).toFixed(2), +(6.06 - y).toFixed(2)]), g: o.g, w: o.w }); break; }
          case 'laser': { const V = T?.alive ? T : foes(u).sort((a, b) => dist(a, u) - dist(b, u))[0]; if (!V) break; const [x, y] = RIM[(u.rim = (u.rim ?? -1) + 1) % 6], p = u.side === 'P' ? { x, y } : { x: 6.5 - x, y: 6.06 - y }, c = px(V), a = { o: p, t: c }, L = Math.hypot(c.x - p.x, c.y - p.y) || 1, far = L + 1.7, H = inLine(u, V, far - .45, LINE_W, a);
            fx('line', u, { p: xy(p), q: xy({ x: p.x + (c.x - p.x) / L * far, y: p.y + (c.y - p.y) / L * far }), w: LINE_W, ids: H.map(v => v.id), rim: 1 }); plan(.16, u, [{ ...o, op: 'beam', H }], V); break; }
          case 'beam': u.penNow = o.pen; o.H.forEach(v => { if (v.alive) hit(u, v, NV(u, o.n), 'physical', true); }); u.penNow = 0; break;
          case 'hover': { const g = freeHex(h => T && dist(h, T) <= u.range && dist(h, T) >= 2, () => Math.random()); place(u, g, 'dash'); if (T) u.aim = aimAt(u, T); break; }
          case 'dmg': dmgOp(u, T, o); break;
          case 'shield': addShield(u, o.flat ?? NV(u, o.n), o.dur || 4); break;
          case 'shieldAllies': { const L = allies(u).filter(a => a !== u).sort((a, b) => o.close ? (hpPct(a) < 1 ? 0 : 1) - (hpPct(b) < 1 ? 0 : 1) || dist(a, u) - dist(b, u) : hpPct(a) - hpPct(b)).slice(0, o.k || 1); const v = NV(u, o.n) / (o.split ? Math.max(1, L.length) : 1); L.forEach(a => { addShield(a, v, o.dur || 4); }); break; }
          case 'heal': { let v = NV(u, o.n); if (o.missing) v *= 2 - hpPct(u); if (o.rewind) { v += TL.sum((u.rw || []).map(x => x.v * x.k)); u.rw = []; } heal(u, v); fx('heal', u, {}); break; }
          case 'hot': { const v = NV(u, o.n) * (o.kda3 ? 1 + o.kda3 / 100 * kda3(u) : 1); fx('heal', u, { d: o.dur }); (u.hots = u.hots || []).push({ v: o.total ? v / o.dur : v, until: t + o.dur }); break; }
          case 'hpGain': { const v = (o.flat ?? NV(u, o.n)) * (u.hpGainMult || 1); u.maxHp += v; u.hp += v; fx('heal', u, {}); break; }
          case 'stun': pick(u, T, o.sel).forEach(v => { if (o.wave) { later.push({ at: t + dist(u, v) / o.wave, u, tgt: v, ops: [{ ...o, wave: 0, sel: 'tgt' }] }); return; } if (!unstoppable(v)) { v.stun = Math.max(v.stun, o.dur * otCut()); if (rec) ev.push(['s', v.id, +(o.dur * otCut()).toFixed(2), o.up ? 1 : 0]); zap(u, v); } }); break;
          case 'as': { const p = o.n != null ? NV(u, o.n) : o.pct; if (!o.dur) { u.asB += p; setAs(u); } else temp(u, 'asB', p, o.dur, o.decay); fx('haste', u, { d: o.dur || 1.5 }); break; }
          case 'dr': { if (o.ifAllies && allies(u).length - 1 < o.ifAllies) break; temp(u, 'drBase0', o.ap ? o.pct * u.ap / 100 : o.pct, o.dur); break; }
          case 'amp': u.amp += o.pct; break;
          case 'vamp': u.vamp += o.pct; break;
          case 'adp': u.adp += o.pct; setAd(u); break;
          case 'range': if (!o.dur) u.range += o.k; else temp(u, 'range', o.k, o.dur); break;
          case 'slow': pick(u, T, o.sel).filter(v => !hasIt(v, 'mittens')).forEach(v => temp(v, 'asB', -o.pct, o.dur)); break;
          case 'weaken': pick(u, T, o.sel).forEach(v => temp(v, 'amp', -o.pct, o.dur)); break;
          case 'shred': pick(u, T, o.sel).forEach(v => { v.deb.shred = Math.max(v.deb.shred || 0, t + o.dur); }); break;
          case 'sunder': pick(u, T, o.sel).forEach(v => { v.deb.sunder = Math.max(v.deb.sunder || 0, t + o.dur); }); break;
          case 'burn': pick(u, T, o.sel).forEach(v => { v.deb.burn = { until: t + o.dur, src: u, pct: 1 }; v.deb.wound = Math.max(v.deb.wound || 0, t + o.dur); }); break;
          case 'dot': { const tot = NV(u, o.n) * (o.mult || 1); pick(u, T, o.sel).forEach(v => { (v.dots = v.dots || []).push({ src: u, per: tot / o.dur, until: t + o.dur, type: u.defType }); if (o.viral) { if (v.viral !== u) fx('viral', u, { to: v.id }); v.viral = u; } }); break; }
          case 'zone': { const C = o.at === 'self' ? u : o.at === 'tgt' ? T : null; if (C) fx('zone', u, { p: xy(C), r: o.rad + 0.4, d: o.dur || 30, ...(o.go ? { z: u.zoneN = (u.zoneN || 0) + 1 } : {}) }); else if (/^self/.test(o.sel)) fx('zone', u, { on: u.id, r: +o.sel[4] + 0.4, d: o.dur || 30 });
            (u.zones = u.zones || []).push({ n: o.n, sel: o.sel, until: o.dur ? t + o.dur : 99, split: o.split, t: o.t, tgt: T, bonus: 0, mult: o.mult || 1, rad: o.rad, heal: o.heal, at: C ? { r: C.r, c: C.c } : null, capt: o.capt, go: o.go && u.zoneN }); break; }
          case 'zoneUp': (u.zones || []).forEach(z => { z.bonus += NV(u, o.n); }); break;
          case 'next': if (o.as) temp(u, 'asB', o.as, 99); u.next = { k: o.k, ops: o.ops, as: o.as || 0 }; if (o.ready) { u.atkCd = 0; u.loose = true; } // Ashe looses the first flurry straight from the cast
            fx('haste', u, { d: 1.5 }); break;
          case 'onhit': (u.onhits = u.onhits || []).push({ n: o.n, t: o.t, kda3: o.kda3, until: o.dur ? t + o.dur : 99 }); fx('haste', u, { d: o.dur || 1.5 }); break;
          case 'allyAs': { const a = allies(u).filter(x => x !== u).sort((x, y) => y.dealt - x.dealt)[0] || u; u.st.ally = a; temp(a, 'asB', NV(u, o.n), o.dur, true); if (o.hit != null) (a.onhits = a.onhits || []).push({ n: o.hit, t: 'm', until: t + o.dur, by: u }); fx('haste', u, { on: a.id, d: o.dur }); break; }
          case 'allyHp': { const a = allies(u).sort((x, y) => hpPct(x) - hpPct(y))[0] || u; u.st.ally = a; const v = NV(u, o.n); a.maxHp += v; a.hp += v; fx('heal', u, { on: a.id, d: o.dur }); (a.temps = a.temps || []).push({ key: 'maxHp', v, cur: v, until: t + o.dur, dur: o.dur }); break; }
          case 'dash': { const from = xy(u); if (o.behind && !u.target) u.target = pickTarget(u); if (o.to === 'kite') { kite(u, T); fx('dash', u, { p: from, q: xy(u) }); break; } if (o.to === 'far3' || o.to === 'far4') { const f = u.st.far && u.st.far.alive ? u.st.far : pick(u, T, o.to)[0]; u.st.far = null; if (f) u.target = f; } if (u.target && u.target.alive && (dist(u, u.target) > 1 || o.hop)) moveTo(u, u.target, o.behind); if (u.target) u.aim = aimAt(u, u.target); fx('dash', u, { p: from, q: xy(u) }); break; }
          case 'rand': { let x = Math.random() * (o.w ? TL.sum(o.w) : o.list.length), i = 0; while (i < o.list.length - 1 && (x -= o.w ? o.w[i] : 1) >= 0) i++; exec(u, o.list[i], T); break; }
          case 'markDet': { if (T && T.marks && T.marks[u.id]) { delete T.marks[u.id]; exec(u, o.det, T); } else { exec(u, o.mark, T); if (T && T.alive) (T.marks = T.marks || {})[u.id] = true; } break; }
          case 'untarg': if (o.ifAllies && allies(u).length - 1 < o.ifAllies) break; u.untarg = Math.max(u.untarg || 0, t + o.dur); all.forEach(v => { if (v.target === u) v.target = null; }); break;
          case 'taunt': pick(u, T, o.sel).forEach(v => { v.target = u; }); break;
          case 'mana': u.mana = Math.min(u.maxMana * 2 || 999, u.mana + (o.flat ? o.n : NV(u, o.n, true))); break;
          case 'tumble': if (u.tumble && t - u.tumble.cd >= 4) tumble(u); break;
          case 'execute': { const p = NV(u, o.n); [...(T ? [T] : []), ...pick(u, T, 'xO')].filter(v => v.alive && hpPct(v) * 100 < p).forEach(v => { v.revive = null; v.hp = 0; kill(v, u); }); break; } // Pyke has his own cross
          case 'first': exec(u, u.st.casts === 1 ? o.a : o.b, T); break;
          case 'alt': exec(u, o.list[(u.st.casts - 1) % o.list.length], T); break;
          case 'every': { const hitK = u.st.casts % o.k === 0 && !(o.once && u.st['once' + o.k]); if (hitK && o.once) u.st['once' + o.k] = true; exec(u, hitK ? o.a : o.b, T); break; }
          case 'form': if (rec) ev.push(['v', 'form', u.id, { k: 1, ...(o.calm ? { calm: 1 } : {}) }]); break; // for the rest of the round: Elise a spider from the first cast, Shyvana the dragon
          case 'hpCheck': { const up = hpPct(u) * 100 > o.above; if (rec && u.champ === 'nidalee') ev.push(['v', 'form', u.id, { k: up ? 1 : 0 }]); exec(u, up ? o.a : o.b, T); break; }
          case 'delay': plan(o.dur, u, o.ops, T, o.free); break;
          case 'swords': u.st.swords = 0; u.st.swordsTill = t + 4.5; break;
          case 'act': u.castLock = Math.max(u.castLock, o.dur); if (rec) ev.push(['v', 'act', u.id, { d: o.dur }]); break; // the ability goes on with clips of its own (later in clips.js)
          case 'times': for (let i = 0, n = hitsOf(u, o); i < n; i++) { const ops = o.ops.map(q => ({ ...q, ...(o.ramp ? { mult: (q.mult || 1) * Math.pow(1 + o.ramp, i) } : {}), ...(i ? { noEnc: true } : {}) })); if (i || o.wait) plan((o.wait || 0) + i * o.gap, u, ops, T); else exec(u, ops, T, ctx); } break; // strikes one after another
          case 'combo': { const len = Math.min(99, NV(u, o.n0, true) + (u.st.casts - 1)); const k = u.star >= 3 ? .23 : Math.max(.4, 1 - (len - 2) * .06); let at = 0; for (let i = 0; i < Math.min(len, 40); i++) { const m = o.moves[i % o.moves.length]; m.at.forEach((a, j) => plan(at + a * k, u, j && m.then || m.ops, T)); at += m.dur * k; } u.castExtra = at + (u.star >= 3 ? 0 : .1); break; } // every cast starts from Dragon Slam
          case 'replaceAtk': u.replaceAtk = o.ops; break;
          case 'star3': exec(u, u.star >= 3 ? o.a : o.b, T); break;
          case 'busy': u.castLock = Math.max(u.castLock, o.dur); break; // Shyvana while she turns into the dragon
          case 'lock': u.castExtra = Math.max(u.castExtra || 0, o.dur); break; // this cast takes longer
          case 'spend': u.dry = true; u.maxMana = u.mana = 0; break; // no Mana for the rest of the fight
          case 'grow': u.grew = o.by ? Math.min(o.max, (u.grew || 1) + o.by) : o.k; fx('grow', u, { k: u.grew }); break;
          case 'setEveryN': u.everyN = { from: u.st.atk, k: o.k, ops: o.ops, keep: true }; break;
          case 'tickUp': u.tickMult = 1 + o.pct / 100; break;
          case 'capt': pick(u, T, o.sel).forEach(v => { if (o.lessHp && v.maxHp >= u.maxHp) return; captivate(u, v, o.starDur && v.star < u.star ? o.starDur : o.dur); }); break;
          case 'ifFlag': exec(u, u[o.f] ? o.a : o.b, T); break;
          case 'ballUp': if (u.ball) { if (u.star >= 3) { if (!u.ball.up) { u.ball.up = true; u.ball.beam = t + 1.3; u.ball.k = 0; fx('ballUp', u, {}); } } else { u.ball.v = Math.min(900, u.ball.v + 75); u.ball.mult *= 1 + o.pct / 100; } } break;
        }
      }
    }
    function startPassive(u) {
      const p = u.script && u.script.passive; if (!p) return;
      if (p.everyN) u.everyN = { k: p.everyN, ops: p.ops, keep: !!p.keepAttack };
      if (p.flatRed != null) u.flatRedN = p.flatRed;
      if (p.tick) u.tick = p.tick;
      if (p.onAtkHeal != null) u.onAtkHealN = p.onAtkHeal;
      if (p.onhit) (u.onhits = u.onhits || []).push({ n: p.onhit.n, t: p.onhit.t, until: 99 });
      if (p.onhit2) u.onhit2 = p.onhit2;
      if (p.manaRegen) u.manaRegen += p.manaRegen;
      if (p.vamp) u.vamp += p.vamp;
      if (p.unstoppable) u.unstop = 99;
      if (p.noAttack) u.noAttack = true;
      if (p.castEvery) { u.maxMana = 0; u.tick = { every: p.castEvery, cast: true }; }
      if (p.at) u.atList = p.at.map(x => ({ ...x }));
      if (p.revive) u.revive = p.revive;
      if (p.hookshot) u.hookshot = p.hookshot;
      if (p.pyke) { u.pyke = true; u.castOps = (TL.abilities && TL.abilities.pyke && TL.abilities.pyke.cast) || []; }
      if (p.tumble) u.tumble = { ...p.tumble, cd: -99 };
      if (p.rewind) u.rewindPct = p.rewind;
      if (p.chakram) u.chakram = { ...p.chakram, have: 0 };
      if (p.onhitDot) u.onhitDot = p.onhitDot;
      if (p.pumped) u.pump = { ...p.pumped }; // checked every second: he can also reach 3000 Health in the fight
      if (p.hpMult) { const g = Math.max(0, u.maxHp - u.hpBase) * p.hpMult / 100; u.maxHp += g; u.hp += g; u.hpGainMult = 1 + p.hpMult / 100; }
      if (p.dashNew) u.dashNew = true; if (p.beats) { u.beats = 0; u.beatsOut = u.fx.beats || 0; } if (p.violins) { if (u.star >= 3) { u.baseAs = Math.max(u.baseAs, 1.04); u.as = Math.max(u.as, u.baseAs); } /* client: BaseAttackSpeed .84/.84/1.04 */ u.violin = { seq: 0, k: 0 }; u.maxMana = u.mana = 4; }
      if (p.captOnCrit) u.captOnCrit = p.captOnCrit;
      if (p.captOnHit) u.captOnHit = p.captOnHit;
      if (p.captEvery) u.captEvery = p.captEvery;
      if (p.captDebuffed) u.captDebuffed = true;
      if (p.ball) { const p0 = px(u), d = u.side === 'P' ? -1 : 1; u.ball = { x: p0.x, y: p0.y, hx: 0, hy: d, n: p.ball.n, wait: 0.35, v: 250, mult: 1, tgt: null }; }
      if (p.start) exec(u, p.start, pickTarget(u));
    }

    function partVal(u, p) { const s = u.star - 1, v = p.v[s] ?? p.v[0]; return p.scale === 'AP' ? v * u.ap / 100 : v * adMult(u); }
    function castBaronEnsemble(u) {
      const targets = foes(u).filter(v => v.alive); if (!targets.length) return;
      const star = Math.min(3, Math.max(1, u.star || 1)) - 1;
      const physical = [550, 825, 2475][star] * u.ad / 100 / targets.length;
      const magic = [650, 1000, 3000][star] * u.ap / 100 / targets.length;
      const minionAttack = [35, 55, 250][star] * u.ad / 100;
      targets.forEach(v => {
        if (!unstoppable(v)) { v.stun = Math.max(v.stun, 1 * otCut()); if (rec) ev.push(['s', v.id]); zap(u, v); }
        hit(u, v, physical, 'physical', true);
        hit(u, v, magic, 'magic', true);
      });
      fx('orchestra', u, { p: xy(u), d: 2.4 });
      // Eight orchestra members attack four times each; attacks are distributed across living targets.
      for (let attack = 0; attack < 4; attack++) later.push({ at: t + 0.6 + attack * 0.5, u, free: true, ops: [{ op: 'call', f: () => { const L = foes(u); for (let member = 0; member < 8; member++) { const v = L[(member * 4 + attack) % Math.max(1, L.length)]; if (v && v.alive) { fx('shot', u, { p: xy({ x: u.c + (member % 4) * 0.9 - 1.3, y: u.r * 0.866 + (member < 4 ? -0.6 : 0.6) }), to: v.id, d: 0.2 }); hit(u, v, minionAttack, 'physical', false, true); } } } }] });
    }

    function cast(u) {
      const a = u.ab; const s = u.star - 1; const tgt = u.target && u.target.alive ? u.target : null; const spent = u.maxMana;
      const said = ['c', u.id, tgt ? tgt.id : null, CAST_T, u.st.casts + 1]; if (rec) ev.push(said); // … how long the cast takes, which one it is
      u.st.casts++; bling(u); onCast(u, spent); u.aim = tgt ? aimAt(u, tgt) : null; u.castExtra = 0;
      if (u.champ && !u.clone) stats[u.side].manaSpent += spent;
      const d0 = u.dealt; const ezB = u.bias && u.champ === 'ezreal'; if (ezB) u.amp += 25;
      if (u.champ === 'baron-nashor') castBaronEnsemble(u);
      else if (u.horn) { u.meeps = (u.meeps || 0) + 1; if (t > OT) { u.horn = false; u.maxMana -= 130; } }
      else if (u.script && u.script.cast) exec(u, u.script.cast, tgt);
      else {
        if (a.hpGain && !u.flags.hpGained) { u.flags.hpGained = true; const g = (a.hpGain[s] || a.hpGain[0]) * u.ap / 100; u.maxHp += g; u.hp += g; }
        if (a.heal) heal(u, (a.heal[s] || a.heal[0]) * (a.healScale === 'AD' ? u.ad / 100 : u.ap / 100));
        if (a.shield) addShield(u, (a.shield[s] || a.shield[0]) * u.ap / 100, 4);
        if (tgt) {
          if (a.parts.length) a.parts.forEach(p => {
            const val = partVal(u, p);
            const targets = p.area === 'all' ? foes(u) : p.area ? foes(u).filter(v => dist(v, tgt) <= p.area) : [tgt];
            for (let h = 0; h < p.hits; h++) targets.forEach(v => hit(u, v, val, p.type, true));
          });
          else if (!a.parsed) hit(u, tgt, [0, 180, 270, 450, 900][u.star] * u.ap / 100, 'magic', true);
          if (a.stun && tgt.alive && !unstoppable(tgt)) { tgt.stun = Math.max(tgt.stun, a.stun * otCut()); if (rec) ev.push(['s', tgt.id]); zap(u, tgt); }
        }
      }
      if (ezB) u.amp -= 25;
      postCast(u, tgt, d0);
      if (spent) foes(u).filter(v => iv(v, 'ionic-spark', 1, 2) && dist(v, u) <= 2).slice(0, 1).forEach(v => hit(v, u, spent * iv(v, 'ionic-spark', 1.5, 3), 'magic', true, true));
      all.forEach(v => { if (v.alive && v.pact === u) gainMana(v, 10); });
      if (hasIt(u, 'lich-bane')) u.st.lich = true;
      if (hasIt(u, 'manazane') && !u.st.zane) { u.st.zane = t + 5; }
      u.mana = Math.max(0, u.mana - u.maxMana); if (hasIt(u, 'dawncore') && spent && !u.dry) u.maxMana = Math.max(15, u.maxMana * 0.95); u.castLock = Math.max(CAST_T, u.castExtra, (u.script && u.script.lock) || 0); said[3] = +u.castLock.toFixed(2); if (u.script?.hold) said[5] = u.script.hold; /* the movement starts this much later */ u.manaLock = Math.max(u.castLock, MANA_LOCK, u.script?.hush || 0); u.chan = u.script?.chan && tgt ? tgt : null;
      const H = u.script?.held; u.hold = H ? { till: t + (H.s || H), shield: !!H.shield } : null;
    }
    function postCast(u, tgt, d0) { // EDM / Heartsteel Bias upgrades and summons' abilities (numbers = the "Upgrade" line of the ability text)
      const T = tgt && tgt.alive ? tgt : u.target && u.target.alive ? u.target : null;
      if (u.edm && u.champ === 'jax') pick(u, T, 'near2').forEach(v => { let k = 1; inLine(u, v, 12, LINE_W, aimAt(u, v)).forEach(w => { exec(u, [{ op: 'dmg', n: 1, sel: 'tgt', mult: k }], w); k *= 0.6; }); }); // "Fire beams at the 2 nearest enemies", 40% weaker for each one they pass through
      if (u.edm && u.champ === 'vi') { exec(u, [{ op: 'dmg', n: 2, sel: 'tgt', t: 'p' }, { op: 'dmg', n: 3, sel: 'others2', t: 'p' }], T); heal(u, (u.dealt - d0) * 0.15); } // "Slam one more time and heal 15% of damage dealt by this ability"
      if (u.bias && u.champ === 'alune') exec(u, [{ op: 'dmg', n: 2, sel: 'tgt', hits: 5 }], T); // "Fire 5 blasts at target"
      if (u.bias && u.champ === 'ezreal' && u.st.casts % 3 === 0) exec(u, [{ op: 'dmg', n: 1, sel: 'others2' }], T); // "Every 3rd cast hits enemies in a 2 hex radius"
      if (u.bias && u.champ === 'yone') exec(u, [{ op: 'dmg', n: 1, sel: 'tgt', t: 'p', hits: 2 }], T); // "Casts strike 2 more times"
      if (u.lane) { // Rock (5): "On cast, he fires a massive blast through the most enemies!": down the line with the most of them, 40% less for each one it has passed
        const F = foes(u), way = F.map(v => ({ a: aimAt(u, v), L: inLine(u, v, 9, LINE_W, aimAt(u, v)) })).sort((x, y) => y.L.length - x.L.length)[0];
        if (way) { const { o, t: q } = way.a, d = Math.hypot(q.x - o.x, q.y - o.y) || 1; fx('line', u, { p: [o.x, o.y], q: [o.x + (q.x - o.x) / d * 9, o.y + (q.y - o.y) / d * 9], w: LINE_W });
          way.L.forEach((v, i) => hit(u, v, u.lane.dmg * Math.pow(1 - u.lane.less / 100, i), 'magic', true)); }
        heal(u, u.lane.heal);
      }
    }
    /* Nunu & Willump push the disco ball along in front of them and never strike themselves (BV1xpmoz6EQo 1405-1413, BV1vgUYzsEg1 1369-1370): off slowly, then faster and faster (client: 250 to 900 units a second,
       +75 per cast; the gain of 130 a second is read off that fight), through everybody and round again in a curve. Whoever the ball touches is hit once a second.
       At three stars the first cast throws it into the air: a beam of 2000 about every third of a second (duel; one enemy after the other is a model, the duel has only one) */
    function roll(u) {
      const b = u.ball, here = px(u); if (Math.hypot(here.x - b.x, here.y - b.y) > 0.75) { b.x = here.x; b.y = here.y; } // pulled or pushed
      if ((b.wait -= DT) > 0) return; b.v = Math.min(900, b.v + 130 * DT); const L = foes(u).filter(v => !(v.untarg > t)), far = v => { const q = px(v); return Math.hypot(q.x - b.x, q.y - b.y); };
      if (!b.tgt || !b.tgt.alive || b.tgt.st.ballCd > t) b.tgt = L.filter(v => !(v.st.ballCd > t + 0.4)).sort((x, y) => far(x) - far(y))[0] || null;
      const to = b.tgt ? px(b.tgt) : b.x < 0.3 || b.x > 6.2 || b.y < 0.3 || b.y > 5.76 ? { x: 3.25, y: 3.031 } : null;
      if (to) { const w = Math.atan2(to.y - b.y, to.x - b.x), a = Math.atan2(b.hy, b.hx); let d = w - a; d = Math.atan2(Math.sin(d), Math.cos(d)); const n = a + Math.sign(d) * Math.min(Math.abs(d), 4.4 * DT); b.hx = Math.cos(n); b.hy = Math.sin(n); }
      const go = b.v / 212 * DT; b.x = Math.max(0, Math.min(6.5, b.x + b.hx * go)); b.y = Math.max(0, Math.min(6.062, b.y + b.hy * go));
      u.r = Math.max(0, Math.min(7, Math.round(b.y / 0.8660254))); u.c = Math.max(0, Math.min(6, Math.round(b.x - (u.r & 1 ? 0.5 : 0))));
      const cx = b.x + b.hx * 0.7, cy = b.y + b.hy * 0.7, R = 0.35 + 0.45 * Math.min(2.6, b.mult);
      L.forEach(v => { const q = px(v); if (v.st.ballCd > t || Math.min(Math.hypot(q.x - cx, q.y - cy), Math.hypot(q.x - b.x, q.y - b.y)) > R) return; v.st.ballCd = t + 1; hit(u, v, NV(u, b.n) * b.mult, 'magic', true); });
    }
    const wander = () => all.forEach(u => (u.zones || []).forEach(z => { // Draven's vortex: its target is dead and nobody else stands in it
      if (!z.go || z.until < t || t < (z.busy || 0) || z.tgt?.alive || foes(u).some(e => dist(e, z.at) <= z.rad)) return; const v = foes(u).filter(e => !(e.untarg > t)).sort((a, b) => dist(a, z.at) - dist(b, z.at))[0]; if (!v) return;
      const d = +Math.max(0.2, dist(v, z.at) / 6).toFixed(2); z.busy = t + d; z.tgt = v; z.at = { r: v.r, c: v.c }; fx('zoneGo', u, { z: z.go, q: xy(v), d }); }));
    const beams = () => all.forEach(u => { const b = u.ball; if (!u.alive || !b?.up || t < b.beam) return; b.beam = t + 1 / 3; const L = foes(u).sort((x, y) => dist(u, x) - dist(u, y)), v = L[b.k++ % L.length]; if (v) { hit(u, v, 2000 * u.ap / 100, 'magic', true); } });
    const BOLT = { ahri: 1750, alune: 1750, annie: 1200, aphelios: 3000, ashe: 2500, aurora: 1750, bard: 2000, 'baron-nashor': 1300, draven: 1600, ezreal: 2000, gnar: 1500, graves: 3000, janna: 1600, jhin: 2600, jinx: 2750, 'kai-sa': 2000, karthus: 1200, kayle: 2250, kennen: 1700, lucian: 2800, lulu: 1450, lux: 1600, malzahar: 2000, mel: 1600, 'miss-fortune': 2000, neeko: 2000, nidalee: 2500, 'renata-glasc': 1800, samira: 2800, senna: 4000, seraphine: 1300, 'seraphine-rising-star': 1300, 'seraphine-superstar': 1300, swain: 1800, syndra: 1800, taliyah: 1500, teemo: 1300, tristana: 2250, 'twisted-fate': 1500, varus: 2000, vayne: 2000, vladimir: 1600, xayah: 2500, yunara: 2000, yuumi: 1500, zeri: 2000, ziggs: 1500, zoe: 1900 }; // units a second, the client's MoveSpeed of every basic attack (gamefeatures 19.2, …19_AutoAttackProjectile); a hex is 212 units. Jinx's 4 hexes take 0.3 s in BV1pKkoz9ERT 28.2 as well
    function attack(u) {
      if (hasIt(u, 'fishbones')) { const L = foes(u).filter(v => dist(u, v) <= u.range && !(v.untarg > t)); if (L.length) u.target = TL.pick(L); }
      const tg = u.target, fl = flight(u, dist(u, tg)); let plain = false, more = 0; /* an attack changed by an ability or a passive */ u.st.atk++; u.chase = 0; u.aim = aimAt(u, tg); if (u.st.swordsTill > t) fx('sword', u, { i: u.st.swords++, g: +(t - u.st.swordsTill + 4.5).toFixed(2), d: +(u.st.swordsTill - t).toFixed(2) });
      if (u.beats != null) { const [a, b] = u.script.passive.beats; u.beats += a + Math.floor(Math.random() * (b - a + 1)); fx('beats', u, { n: u.beats }); }
      if (u.champ && !u.clone && u.isT && u.isT('Swiftstriker')) stats[u.side].swiftstrikerAttacks++;
      if (u.chakram && u.st.atk % u.chakram.every === 0 && u.chakram.have < u.chakram.max) { u.chakram.have++; if (u.chakram.have === u.chakram.max) { u.adp += 30; setAd(u); u.range = 8; } }
      if (u.chakram) fx('discs', u, { n: u.chakram.have, to: tg.id });
      const spell = held(u); // such an attack brings no mana
      if (u.next && u.next.k > 0) { exec(u, u.next.ops, tg); if (--u.next.k <= 0) { if (u.next.as) temp(u, 'asB', -u.next.as, 99); u.next = null; } more = 1; }
      else if (u.replaceAtk) { exec(u, u.replaceAtk, tg); more = 1; }
      else if (u.violin) violins(u, tg);
      else if (u.everyN && (u.st.atk - (u.everyN.from || 0)) % u.everyN.k === 0 && !u.everyN.keep) { exec(u, u.everyN.ops, tg); more = 1; }
      else if (u.ab.everyN && u.st.atk % u.ab.everyN === 0 && u.ab.parts.length) { const p = u.ab.parts[0]; hit(u, tg, partVal(u, p), p.type, true); more = 1; }
      else plain = true;
      if (u.everyN && u.everyN.keep && (u.st.atk - (u.everyN.from || 0)) % u.everyN.k === 0) exec(u, u.everyN.ops, tg);
      const land = () => { // what the missile brings is felt when it arrives
      if (plain) { u.lastCrit = false; hit(u, tg, u.ad, 'physical', false); if (u.lastCrit && iv(u, 'nashors-tooth', 1, 1)) gainMana(u, 2); } // Nashor: 2 → 4 Mana on crit
      if (tg.alive) (u.onhits || []).forEach(o => { if (o.until > t) hit(u, tg, NV(o.by || u, o.n) * (o.kda3 ? 1 + o.kda3 / 100 * kda3(u) : 1), o.t === 'p' ? 'physical' : 'magic', false, true); });
      if (u.pump && u.pump.on && tg.alive) hit(u, tg, NV(u, u.pump.n), 'magic', false, true);
      if (u.chakram && u.chakram.have && tg.alive) hit(u, tg, NV(u, u.chakram.n) * u.chakram.have, 'physical', false, true);
      if (u.onhit2) pick(u, tg, u.onhit2.sel).forEach(v => hit(u, v, NV(u, u.onhit2.n), 'magic', false, true));
      if (u.onhitDot && tg.alive) (tg.dots = tg.dots || []).push({ src: u, per: NV(u, u.onhitDot.n) / u.onhitDot.dur, until: t + u.onhitDot.dur, type: 'magic' }), tg.viral !== u && fx('viral', u, { to: tg.id }), tg.viral = u;
      }; if (plain && fl > DT) later.push({ at: t + fl, u, tgt: tg, aim: u.aim, free: true, ops: [{ op: 'call', f: land }] }); else land();
      if (u.onAtkHealN != null) heal(u, NV(u, u.onAtkHealN));
      if (u.captOnHit && tg.alive) captivate(u, tg, u.captOnHit);
      if (u.bias && u.champ === 'k-sante' && tg.alive) hit(u, tg, NV(u, 2), 'physical', false, true); // K'Sante Bias: Armor/MR-scaled bonus physical damage on attack
      if (u.mounted && u.beat && u.st.atk % 3 === 0 && tg.alive) { const v = (u.armor + u.mr) * (u.beat.pct[u.star - 1] ?? u.beat.pct[0]) / 100; foes(u).filter(e => dist(e, tg) <= 1).forEach(e => hit(u, e, v, 'magic', true, true)); }
      if (u.ab.onAtkHeal) heal(u, (u.ab.onAtkHeal[u.star - 1] || u.ab.onAtkHeal[0]) * u.ap / 100);
      if (!spell) gainMana(u, u.manaAtk + u.manaOnAtk + (u.horn ? ([2, 7, 20][u.star - 1] || 20) * u.ap / 100 : 0));
      const kf = iv(u, 'krakens-fury', 1, 2); if (kf && u.st.kraken < 15) { u.st.kraken++; u.adp += 3.5 * kf; setAd(u); if (u.st.kraken === 15) { u.asB += 15 * kf; setAs(u); } }
      if (hasIt(u, 'flickerblades')) { u.st.flick = (u.st.flick || 0) + 1; u.asB += 4; setAs(u); if (u.st.flick % 3 === 0) { u.adp += 2; u.ap += 2; setAd(u); } }
      if (hasIt(u, 'hellfire-hatchet') && tg.alive) hit(u, tg, u.maxHp * 0.03, 'physical', false, true);
      if (hasIt(u, 'titanic-hydra')) foes(u).filter(v => dist(v, tg) <= 1).forEach(v => hit(u, v, u.maxHp * 0.02 + u.ad * 0.04, 'physical', false, true));
      if (hasIt(u, 'wits-end') && tg.alive) hit(u, tg, [25, 25, 45, 65, 85, 100][Math.min(5, opts.stage || 4)], 'magic', false, true);
      if (u.st.lich && tg.alive) { u.st.lich = false; hit(u, tg, [175, 175, 275, 375, 475, 575][TL.clamp((opts.stage || 4) - 1, 0, 5)], 'magic', false, true); }
      if (hasIt(u, 'statikk-shiv') && u.st.atk % 3 === 0) foes(u).sort((a, b) => dist(a, tg) - dist(b, tg)).slice(0, 6).forEach(v => hit(u, v, 15 + 0.35 * u.ap, 'magic', false, true));
      if (hasIt(u, 'silvermere-dawn') && tg.alive && !unstoppable(tg)) { tg.stun = Math.max(tg.stun, 0.8 * otCut()); if (rec) ev.push(['s', tg.id]); zap(u, tg); }
      if (hasIt(u, 'gamblers-blade') && !u.clone && Math.random() < 0.06) coin(u, 1, 'gamblers-blade');
      titanStack(u);
      if (rec) ev.push(['a', u.id, tg.id, more || (u.onhits || []).some(o => o.until > t && (o.by || u) === u) || u.violin && u.violin.k % 4 === 0 ? (u.violin?.all ? 3 : 1) : u.violin?.all ? 2 : 0, ...(BOLT[u.champ] ? [+fl.toFixed(2)] : [])]);
    }
    function violins(u, tg) { // Jhin: one more violin plays with every attack, the 4th attack is empowered and sends them away; from the 4th sequence on all of them stay
      const V = u.violin, asc = u.star >= 3 ? 1 : 3 /* client: Num4thShotsToAscend 3/3/1 */, all4 = V.seq >= asc; V.k++; u.mana = 4 - V.k % 4; /* the bar shows the rounds left: 4 of 4 at the start (client data; 3/4 in BV1PYSEzTEHd) */ const last = V.k % 4 === 0, n = all4 ? 3 : last ? 3 : V.k % 4, L = all4 ? inLine(u, tg, 14, LINE_W, aimAt(u, tg)) : [tg]; if (!L.includes(tg)) L.unshift(tg); V.all = all4;
      if (last) { exec(u, [{ op: 'dmg', n: 1, sel: 'tgt', t: 'p' }], tg); V.seq++; if (V.seq === asc) { u.range = 12; fx('haste', u, { d: 2 }); } } else hit(u, tg, u.ad, 'physical', false);
      fx('violins', u, { to: tg.id, n, ...(last ? { n4: 1 } : {}), ...(all4 ? { all: 1 } : {}) });
      L.forEach((v, i) => { const k = Math.pow(0.4, i); if (i && v.alive) hit(u, v, (last ? NV(u, 1) : u.ad) * k, 'physical', false, true); for (let j = 0; j < n; j++) if (v.alive) hit(u, v, NV(u, 0) * k, 'physical', false, true); });
    }
    function next(u) { const v = pickTarget(u); if (v && v !== u.target) { u.target = v; if (rec) ev.push(['f', u.id, v.id]); } return v; }
    function pickTarget(u) {
      const F0 = foes(u).filter(v => !(v.untarg > t)); const F = F0.filter(v => !(v.mist > t)).length ? F0.filter(v => !(v.mist > t)) : F0; if (!F.length) return null;
      const rank = v => v.role === 'Tank' ? 0 : v.role === 'Assassin' ? 2 : 1, me = flat(u);
      const first = (L, d) => L.map(v => [d(v), rank(v), Math.hypot(flat(v)[0] - me[0], flat(v)[1] - me[1]), v]).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])[0]?.[3];
      const inR = F.filter(v => dist(u, v) <= u.range); if (inR.length) return first(inR, v => dist(u, v));
      const S = steps(u), far = v => S.reduce((m, d, i) => d >= 0 && d < m && dist({ r: i / 7 | 0, c: i % 7 }, v) <= u.range ? d : m, 99); // 99: walled in by others for now
      return first(F, far);
    }
    const flat = v => [v.c + (v.r % 2 ? 0.5 : 0), v.r * 0.866];
    function steps(from, seeds) { // hexes to walk to every free hex from a unit (or from the seeds), around the occupied ones; -1: cannot be reached
      const D = Array(56).fill(-1), o = occ(), q = seeds || [from.r * 7 + from.c]; q.forEach(i => { D[i] = 0; });
      for (let k = 0; k < q.length; k++) for (const [y, x] of nbrs(q[k] / 7 | 0, q[k] % 7)) { const i = y * 7 + x; if (D[i] < 0 && !o.has(i)) { D[i] = D[q[k]] + 1; q.push(i); } }
      return D;
    }
    function nextHex(u) { // the first hex of the shortest way to a place the target can be hit from; of equal ways the straightest
      const T = u.target, o = occ(), [x1, y1] = flat(T), goals = []; for (let i = 0; i < 56; i++) if (!o.has(i) && dist({ r: i / 7 | 0, c: i % 7 }, T) <= u.range) goals.push(i);
      const D = steps(u, goals), way = nbrs(u.r, u.c).filter(([r, c]) => !o.has(r * 7 + c)).map(([r, c]) => { const [x, y] = flat({ r, c }); return [D[r * 7 + c], Math.hypot(x - x1, y - y1), r, c]; });
      const open = way.filter(w => w[0] >= 0).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0]; if (open) return open.slice(2);
      const [x, y] = flat(u), d = Math.hypot(x - x1, y - y1), near = way.filter(w => w[1] < d - 0.3).sort((a, b) => a[1] - b[1])[0]; return near ? near.slice(2) : null; // no way through yet: close up, then wait
    }
    function second(sec) { // effects that tick every second
      if (sec === 10) all.forEach(u => { if (u.alive && u.champ && !u.clone && hasIt(u, 'tacticians-cape') && Math.random() < .1) coin(u, 1, 'tacticians-cape'); });
      all.forEach(u => {
        if (!u.alive || !u.augSpecials?.soulAwakening || sec < 1 || sec > (u.augSpecials.soulAwakening.seconds || 10) || u.augSoulStacks >= (u.augSpecials.soulAwakening.seconds || 10)) return;
        const fx = u.augSpecials.soulAwakening; u.augSoulStacks = (u.augSoulStacks || 0) + 1;
        u.adp += fx.perSecond || 1.5; u.ap += fx.perSecond || 1.5; setAd(u);
        if (u.augSoulStacks >= (fx.seconds || 10)) u.augSoulTrue = (fx.trueDamage || 10) / 100;
      });
      all.forEach(u => {
        if (!u.alive) return;
        const focused = u.augSpecials?.focusedFire;
        if (focused && sec % (focused.every || 5) === 0) { u.adp += focused.ad || 4; setAd(u); }
        const rockBonus = u.augSpecials?.rockAllNite;
        const rock = SIDE[u.side].rock;
        if (rockBonus && sec % (rockBonus.every || 2) === 0 && rock?.idol?.alive && u.isT?.(rockBonus.trait || 'Rock')) {
          u.adp += rockBonus.perSecond || 1; u.ap += rockBonus.perSecond || 1; setAd(u);
        }
      });
      ['P', 'E'].forEach(S => {
        const X = SIDE[S], fx = X.units.find(u => u.augSpecials?.theDrop)?.augSpecials?.theDrop;
        const arcane = X.units.find(u => u.augSpecials?.arcaneViktor)?.augSpecials?.arcaneViktor;
        if (arcane && arcane.at.includes(sec)) SIDE[S === 'P' ? 'E' : 'P'].units.filter(v => v.alive && !unstoppable(v)).forEach(v => { v.stun = Math.max(v.stun, arcane.stun * otCut()); if (rec) ev.push(['s', v.id]); });
        if (fx && !X.theDropDone && sec >= fx.after) {
          X.theDropDone = true;
          const team = X.units.filter(u => u.alive && !u.monster), source = team[0];
          team.forEach(u => heal(u, u.maxHp * fx.healPct / 100));
          if (source) SIDE[S === 'P' ? 'E' : 'P'].units.filter(u => u.alive).forEach(v => direct(source, v, v.maxHp * fx.enemyPct / 100));
        }
        const cor = X.units.find(u => u.augSpecials?.corrosion)?.augSpecials?.corrosion;
        if (cor && sec % (cor.every || 2) === 0) SIDE[S === 'P' ? 'E' : 'P'].units.forEach(v => {
          const row = v.side === 'P' ? v.r - 4 : 3 - v.r;
          if (v.alive && row >= 0 && row < (cor.rows || 2)) { v.armor -= cor.armor || 3; v.mr -= cor.mr || 3; }
        });
      });
      all.forEach(u => {
        if (!u.alive) return;
        if (u.augGraceActive && t >= u.augGraceUntil) { u.asB -= u.augSpecials.challengerGrace.as || 30; setAs(u); u.augGraceActive = false; }
        if (u.deb.burn && u.deb.burn.until > t) direct(u.deb.burn.src, u, u.maxHp * u.deb.burn.pct / 100);
        if (!u.alive) return;
        if (u.asRamp) { u.asB += u.asRamp; setAs(u); if (u.st && u.items.some(i => i.endsWith('guinsoos-rageblade') || i === 'radiant-quicksilver')) u.st.sec = (u.st.sec || 0) + 1; }
        if (sec % 5 === 0 && emb(u, 'frontman')) u.front12 = true;
        if (sec % 5 === 0) u.ap += 20 * nIt(u, 'archangels-staff') + 40 * nIt(u, 'radiant-archangels-staff');
        if (sec % 2 === 0) heal(u, u.maxHp * iv(u, 'dragons-claw', 0.025, 0.05));
        heal(u, (u.maxHp - u.hp) * iv(u, 'spirit-visage', 0.02, 0.04));
        const sf = iv(u, 'sunfire-cape', 1, 2); if (sec % 2 === 0 && sf) { const e = foes(u).filter(v => dist(u, v) <= 2).sort((a, b) => dist(u, a) - dist(u, b))[0]; if (e) { e.deb.burn = { until: t + 10, src: u, pct: sf }; e.deb.wound = Math.max(e.deb.wound || 0, t + 10); } }
        const es = iv(u, 'evenshroud', 2, 3), io = iv(u, 'ionic-spark', 2, 2); if (es) foes(u).forEach(v => { if (dist(u, v) <= es) v.deb.sunder = Math.max(v.deb.sunder || 0, t + 1.1); });
        if (io) foes(u).forEach(v => { if (dist(u, v) <= io) v.deb.shred = Math.max(v.deb.shred || 0, t + 1.1); });
        if (u.manaRegen) gainMana(u, u.manaRegen);
        (u.hots || []).forEach(h => { if (h.until >= t) heal(u, h.v); });
        (u.dots || []).forEach(d => { if (d.until >= t && u.alive) hit(d.src, u, d.per, d.type, true, true); });
        if (!u.alive) return;
        (u.zones || []).forEach(z => { if (z.until < t) return; const L = z.at ? foes(u).filter(e => dist(e, z.at) <= z.rad) : pick(u, z.tgt && z.tgt.alive ? z.tgt : u.target, z.sel); const v = (NV(u, z.n) + z.bonus) * z.mult / (z.split ? Math.max(1, L.length) : 1);
          if (z.heal != null) allies(u).forEach(a => { if (a !== u && dist(a, z.at || u) <= z.rad) heal(a, NV(u, z.heal)); }); // "allies within the field heal"
          L.forEach(e => { if (z.capt && e.maxHp < u.maxHp) captivate(u, e, 1.2); hit(u, e, v, dtype(u, z), true, true); }); });
        if (u.rw) { u.rw = u.rw.filter(x => { heal(u, x.v); return --x.k > 0; }); } // Ekko: 35% of the damage taken comes back over 4 seconds
        if (u.pump) { const on = u.maxHp >= u.pump.hp; if (on && !u.pump.on) { u.pump.on = true; u.maxHp *= 1 + u.pump.pct / 100; u.hp *= 1 + u.pump.pct / 100; if (rec) ev.push(['v', 'form', u.id, { k: 1, calm: 1 }]); fx('haste', u, { d: 2 }); } }
        if (u.discs && u.discs.length) u.mr = Math.max(0, u.mr - 1);
        if (u.tick && sec % u.tick.every === 0) { if (u.tick.cast) { const tg = u.target && u.target.alive ? u.target : pickTarget(u); if (tg) { u.target = tg; cast(u); } } else exec(u, u.tick.ops.map(o => o.op === 'dmg' && u.tickMult ? { ...o, mult: (o.mult || 1) * u.tickMult } : o), u.target); }
        if (u.drain) { direct(u, u, u.maxHp * u.drain / 100); if (!u.alive) return; }
        if (u.regen) heal(u, u.maxHp * u.regen / 100);
        if (u.swiftPer && sec % 2 === 0 && (u.st.swift || 0) < 5) { u.st.swift = (u.st.swift || 0) + 1; u.asB += u.swiftPer; setAs(u); fx('swift', u, { n: u.st.swift }); }
        if (u.ab.tick && sec % u.ab.tick.every === 0) { const v = partVal(u, { v: u.ab.tick.v, scale: 'AP' }); (u.ab.tick.area ? foes(u).filter(e => dist(e, u) <= 1) : (u.target && u.target.alive ? [u.target] : [])).forEach(e => hit(u, e, v, u.ab.tick.type, true, true)); }
        if (sec === iv(u, 'evenshroud', 15, 20)) { const d = iv(u, 'evenshroud', 15, 50); u.armor -= d; u.mr -= d; }
        itemSecond(u, sec); if (!u.alive) return;
        const gs = iv(u, 'gargoyle-stoneplate', 10, 20); if (gs) { const n = foes(u).filter(v => v.target === u).length; const d = (n - (u.st.garg || 0)) * gs; u.armor += d; u.mr += d; u.st.garg = n; }
        if (u.flags.hoj) { const hi = hpPct(u) >= 0.5; if (hi !== u.st.hojHi) { const d = (hi ? 1 : -1) * [0, 18, 35][u.flags.hoj]; u.adp += d; u.ap += d; setAd(u); u.st.hojHi = hi; } }
        if (u.missingScale && u.slayerBase) { const k = 1 - hpPct(u); const asNow = u.slayerBase.as * k; u.asB += asNow - (u.st.slAs || 0); u.st.slAs = asNow; setAs(u); u.slayerVamp = u.slayerBase.vamp * k; }
      });
    }
    const zap = (u, v) => { if (hasIt(u, 'horizon-focus') && v.alive) hit(u, v, v.maxHp * 0.3, 'magic', false, true); };
    function itemSecond(u, sec) { // artifacts that work by the clock
      const A = hasIt(u, 'aegis-of-dawn'), K = hasIt(u, 'aegis-of-dusk'), pct = [.15, .15, .2, .25, .3, .35, .4, .45, .5][Math.min(8, opts.stage || 4)];
      if (A || K) { const every = A && K ? 1.25 : 2.5, n = Math.floor(sec / every + 1e-6) - Math.floor((sec - 1) / every + 1e-6), near = foes(u).filter(v => dist(u, v) <= 1);
        if (n > 0 && A) { near.forEach(v => { v.armor -= 3; u.armor += 3; }); heal(u, armorOf(u) * pct); }
        if (n > 0 && K) { near.forEach(v => { v.mr -= 3; u.mr += 3; }); near.forEach(v => hit(u, v, mrOf(u) * pct, 'magic', true, true)); } }
      if (sec % 3 === 0 && hasIt(u, 'lightshield-crest')) { const lo = allies(u).sort((a, b) => hpPct(a) - hpPct(b))[0]; if (lo) addShield(lo, (armorOf(u) + mrOf(u)) * 0.7, 5); }
      if (sec % 6 === 0 && u.pact && u.pact.alive) addShield(u.pact, u.ap * 2, 6);
      if (u.st.zane >= t - 1 && u.st.zaneN !== 5) { u.st.zaneN = (u.st.zaneN || 0) + 1; gainMana(u, 22); }
      if (u.pain) u.pain = u.pain.filter(x => { u.hp = Math.max(1, u.hp - x.v); return --x.k > 0; });
      if (hasIt(u, 'hellfire-hatchet')) { const v = 150 * (1 - hpPct(u)); u.asB += v - (u.st.hatchet || 0); u.st.hatchet = v; setAs(u); }
      if (hasIt(u, 'moguls-mail') && u.st.mogulAt != null && !u.clone && t - u.st.mogulAt >= 11) { u.st.mogulAt += 11; coin(u, 1, 'moguls-mail'); }
      if (sec === 22 && hasIt(u, 'talisman-of-ascension')) { u.hp += u.maxHp; u.maxHp *= 2; u.manaRegen += 12; u.amp += 120; }
    }
    const API = { SIDE, stats, opts, get t() { return t; }, foes, allies, heal, addShield, hit, direct, kill, summon, temp, setAd, setAs, gainMana, hpPct, dist, coin, captivate, executed, addFx, takers, thresholds, armorOf, mrOf, nIt: hasIt, itemFx, spotOn, nv: NV, place, freeHex, exec,
      gain(u, f) { addFx(u, f); setAs(u); setAd(u); const g = u.gained ||= {}; for (const k in f) g[k] = (g[k] || 0) + f[k]; }, // for good: js/sim.js keeps it on the champion
      spotOf(S, kind, id) { const o = ((S === 'P' ? opts.pTr : opts.eTr)?.objs || []).find(o => o.kind === kind && (!id || o.id === 'obj:' + id)); return !o ? null : { r: S === 'P' ? 4 + Math.floor(o.pos / 7) : 3 - Math.floor(o.pos / 7), c: S === 'P' ? o.pos % 7 : 6 - o.pos % 7 }; },
      units: S => SIDE[S].units.filter(u => u.alive), champs: S => SIDE[S].units.filter(u => u.alive && u.champ && !u.monster && !u.clone), foe: S => S === 'P' ? 'E' : 'P', row: u => u.side === 'P' ? u.r - 4 : 3 - u.r, fx: (...a) => fx(...a), stun(v, d) { if (!unstoppable(v)) { v.stun = Math.max(v.stun, d * otCut()); if (rec) ev.push(['s', v.id, +(d * otCut()).toFixed(2)]); } }, later: (dur, u, f) => later.push({ at: t + dur, u, tgt: u, free: true, ops: [{ op: 'call', f }] }) };
    // combat start effects (item text, champion passives)
    /* What a role gives by itself (the client's role texts): Caster 2 Mana Regen, Fighter 5 to 30% Attack Speed from stage 1 to 6, Assassin 15% less damage from everyone but its target */
    const roleAs = TL.clamp(opts.stage || 4, 1, 6) * 5; all.forEach(u => { if (u.monster || u.clone || !u.champ) return; if (u.role === 'Caster') u.manaRegen += 2; if (u.role === 'Fighter') { u.asB += roleAs; setAs(u); } });
    all.forEach(u => {
      if (u.monster) return;
      if (iv(u, 'crownguard', 1, 1)) addShield(u, u.maxHp * iv(u, 'crownguard', 0.2, 0.3), 8);
      { const d = iv(u, 'evenshroud', 15, 50); u.armor += d; u.mr += d; u.unstop = Math.max(u.unstop || 0, iv(u, 'quicksilver', 18, 45)); }
      const mates = all.filter(v => v !== u && v.side === u.side && v.alive), row = n => mates.concat(u).filter(v => v.r === u.r && Math.abs(v.c - u.c) <= n);
      if (hasIt(u, 'hullcrusher') && !mates.some(v => dist(u, v) <= 1)) { u.maxHp += 500; u.hp += 500; u.adp += 15; u.ap += 15; setAd(u); }
      if (hasIt(u, 'gamblers-blade')) { u.asB += Math.min(30, (u.side === 'P' ? opts.pTr : opts.eTr)?.gold || 0); setAs(u); }
      if (hasIt(u, 'cappa-juice') && u.fx.hats) { u.adp += u.fx.hats; u.ap += u.fx.hats; setAd(u); } // the hats of the fights before
      if (hasIt(u, 'silvermere-dawn')) u.unstop = 999;
      if (hasIt(u, 'the-indomitable')) { u.maxHp *= 1.15; u.hp *= 1.15; u.unstop = 999; }
      if (hasIt(u, 'eternal-pact')) u.pact = mates.filter(v => v.champ && !v.clone).sort((a, b) => b.maxHp - a.maxHp)[0] || null;
      if (hasIt(u, 'chalice-of-power')) row(2).forEach(v => { v.ap += 25; v.manaRegen += 1; });
      if (hasIt(u, 'zekes-herald')) row(2).forEach(v => { v.asB += 33; setAs(v); });
      if (hasIt(u, 'randuins-omen')) mates.concat(u).filter(v => dist(u, v) <= 1).forEach(v => { v.armor += 40; v.mr += 40; });
      if (u.flags.hoj) { const d = [0, 36, 70][u.flags.hoj]; u.adp += d; u.ap += d; u.st.hojHi = true; setAd(u); } // 18 % ×2 while above 50 % Health
      startPassive(u); if (u.champ === 'jhin') setAs(u);
      if (u.missingScale) { const f = (pT.concat(eT).find(x => x.id === 'slayer' && u.traits.includes(x.name)) || {}).member || {}; u.slayerBase = { as: f.as || 0, vamp: f.vamp || 0 }; u.slayerVamp = 0; }
    });
    ['P', 'E'].forEach(S => { traitStart(S); kdaSongs(S, true); });
    all.slice().forEach(u => { if (u.champ && !u.clone) for (const i of u.items) if (i === 'zzrot-portal') voidspawn(u); });
    all.slice().forEach(u => { if (u.champ && !u.monster) emblemStart(u); }); ['P', 'E'].forEach(S => augs(S, 'start'));
    all.forEach(u => { if (u.augSpecials?.challengerGrace) refreshChallengerGrace(u, false); });
    if (rec) snap(0);
    /* Items put on during the fight: opts.equips = [{ t, pos, was, items, side, fx }]. The fight is run again with the same seed, so everything up to t is what
       the player saw; from then on the fighter has the stats and effects of the new items (an Emblem's trait counts from the next round). */
    const equips = (opts.equips || []).slice();
    /* Zz'Rot Portal: "a large Voidspawn. Its strength increases with each Stage" - by how much is not published (model) */
    function voidspawn(u) { const i = TL.clamp(opts.stage || 4, 1, 6) - 1; summon(u.side, { name: '공허 생물', hp: [500, 700, 1000, 1500, 2100, 2800][i], ad: [40, 50, 65, 85, 110, 140][i], as: .7, armor: 40, mr: 40, range: 1, cost: 1 }, { r: u.side === 'P' ? 4 : 3, c: u.c }); }
    function wear(q) {
      const foe = q.side === 'E', S = foe ? 'E' : 'P', T = foe ? eT : pT, src = (foe ? enemyBoard : playerBoard).find(x => x.pos === q.pos), u = src && SIDE[S].units.find(x => x.startPos === q.pos && !x.clone && x.champ); if (!u || !u.alive) return;
      const a = makeUnit({ ...src, items: q.was }, S, 0, T, CL); if (q.fx) src.fx = { ...src.fx, ...q.fx }; const b = makeUnit({ ...src, items: q.items }, S, 0, T, CL), old = u.items; if (q.fx) Object.assign(u.fx, q.fx);
      ['armor', 'mr', 'amp', 'ap', 'adp', 'asB', 'critDmg', 'vamp', 'manaRegen', 'manaOnAtk', 'asRamp', 'drBase0'].forEach(k => { u[k] = (u[k] || 0) + (b[k] || 0) - (a[k] || 0); });
      u.armor0 += b.armor - a.armor; u.mr0 += b.mr - a.mr; u.crit = Math.min(100, u.crit + b.crit - a.crit);
      const hp = b.maxHp - a.maxHp; u.maxHp += hp; u.hp = Math.max(1, u.hp + hp); if (u.maxMana) u.mana = Math.min(u.maxMana, u.mana + Math.max(0, b.mana - a.mana));
      u.precision = u.precision || b.precision; if (b.manaMult) u.manaMult = b.manaMult; u.items = b.items; Object.assign(u.flags, b.flags);
      const fresh = id => b.items.includes(id) && !old.includes(id); if (fresh(TL.HORN)) horn(u, foe ? P : Eb);
      if (fresh('crownguard') || fresh('prismatic-crownguard')) addShield(u, u.maxHp * iv(u, 'crownguard', 0.2, 0.3), 8);
      if (fresh('evenshroud') && t < 15) { u.armor += 15; u.mr += 15; } if (fresh('radiant-evenshroud') && t < 20) { u.armor += 50; u.mr += 50; }
      if (fresh('quicksilver')) u.unstop = t + 18; if (fresh('radiant-quicksilver')) u.unstop = t + 45; if (fresh('silvermere-dawn') || fresh('the-indomitable')) u.unstop = 999; if (fresh('the-indomitable')) { u.maxHp *= 1.15; u.hp *= 1.15; }
      if (fresh('gamblers-blade')) u.asB += Math.min(30, (foe ? opts.eTr : opts.pTr)?.gold || 0); if (fresh('dawncore') && u.maxMana) u.maxMana = Math.max(15, u.maxMana - 10); if (fresh('zzrot-portal')) voidspawn(u); if (fresh('cappa-juice') && u.fx.hats) { u.adp += u.fx.hats; u.ap += u.fx.hats; }
      { const mates = allies(u).filter(v => v !== u && v.champ), row = mates.concat(u).filter(v => v.r === u.r && Math.abs(v.c - u.c) <= 2); // what these give, they give from the moment they are worn
        if (fresh('eternal-pact')) u.pact = mates.filter(v => !v.clone).sort((x, y) => y.maxHp - x.maxHp)[0] || null; if (fresh('chalice-of-power')) row.forEach(v => { v.ap += 25; v.manaRegen += 1; }); if (fresh('zekes-herald')) row.forEach(v => { v.asB += 33; setAs(v); }); if (fresh('randuins-omen')) mates.concat(u).filter(v => dist(u, v) <= 1).forEach(v => { v.armor += 40; v.mr += 40; }); }
      u.range = Math.max(1, u.range + b.range - a.range);
      if (fresh('hand-of-justice') || fresh('radiant-hand-of-justice')) { const hi = hpPct(u) >= 0.5, d = [0, 18, 35][u.flags.hoj] * (hi ? 2 : 1); u.adp += d; u.ap += d; u.st.hojHi = hi; }
      setAd(u); setAs(u);
    }
    let lastSec = 0, done = false;
    /* Heavenly power (the scroll of The Beast at level 11): no fight, but a finale that always runs the same way. Times from the client's chronicle of it, checked against the owner's video (12:54, 13:34 of it).
       The Beast stamps: everybody of the own side falls but Xayah, Wukong, Lee Sin and Janna, who go to the middle; eight enemies are drawn into a ring round them, thrown up by Wukong's clones, held by Janna's
       storm, pinned by Xayah's feathers and kicked into the maw one after the other by Lee Sin's shades, the last one by himself. What happens when one of the four is missing is published nowhere: then it is an ordinary fight */
    const HEROES = ['xayah', 'wukong', 'lee-sin', 'janna'], heaven = ['P', 'E'].map(S => {
      const U = SIDE[S].units.filter(u => u.alive), four = HEROES.map(c => U.filter(u => u.champ === c && !u.clone).sort((a, b) => b.star - a.star)[0]);
      return SIDE[S].level >= 11 && four.every(Boolean) && SIDE[S].units.some(u => u.fx?.scroll === 'beast' || u.items?.includes(TL.SCROLL.beast)) && { S, four };
    }).filter(Boolean)[0];
    if (heaven) {
      const { S, four } = heaven, [x, w, l, j] = four, own = SIDE[S].units, all2 = foes(x), dir = S === 'P' ? 1 : -1, mid = { x: 3.25, y: 3.0310889 }, R = 500 / 212, set = (u, p) => { let b = null, bd = 9; for (let r = 0; r < 8; r++) for (let c = 0; c < 7; c++) { const q = px({ r, c }), d = Math.hypot(q.x - p[0], q.y - p[1]); if (d < bd) { bd = d; b = [r, c]; } } u.r = b[0]; u.c = b[1]; };
      // the ring, counted from the last one's place (right in front) round to the Beast's side; whoever is nearest takes a place
      const spots = [1, 0, 7, 6, 5, 4, 3, 2].map(i => { const a = i * Math.PI / 4; return [mid.x + dir * R * Math.cos(a), mid.y + dir * R * Math.sin(a)]; }), left = all2.slice(), ring = [];
      spots.slice(0, left.length).forEach(p => { left.sort((a, b) => Math.hypot(px(a).x - p[0], px(a).y - p[1]) - Math.hypot(px(b).x - p[0], px(b).y - p[1])); ring.push([left.shift(), p]); });
      const last = ring.shift(), kicked = ring.slice().sort((a, b) => dir * (a[1][0] - b[1][0])); /* those next to the Beast go first */
      const cues = [], at = (s, f) => cues.push([s, f]), num = (v, n, crit, type, maw) => { if (rec) ev.push(['d', v.id, Math.max(1, Math.round(n)), crit ? 1 : 0, 0, type, ...(maw ? [S] : [])]); }, fell = v => { if (!v.alive) return; v.alive = false; v.hp = 0; v.shields = []; if (rec) ev.push(['k', v.id]); };
      at(.1, () => fx('finale', x, { w: w.id, l: l.id, j: j.id, ring: [...kicked, last].map(r => r[0].id), pts: [...kicked, last].map(r => r[1].map(v => +v.toFixed(3))), t: .1 }));
      at(.6, () => { own.filter(u => u.alive && !four.includes(u)).forEach(u => { num(u, u.maxHp, 0, 't'); fell(u); }); [...kicked, last].forEach(([v, p]) => set(v, p)); const c = [[-.55, .5], [.55, -.5], [-.55, -.5], [.55, .5]]; four.forEach((u, i) => set(u, [mid.x + dir * c[i][0], mid.y + dir * c[i][1]])); });
      [...kicked, last].forEach(([v], i) => at(4.7 + [0, .04, .07, .11, .14, .17, .2, .23][i], () => { const n = Math.min(v.hp - 1, 70 * 100 / (100 + Math.max(0, armorOf(v)))); v.deb.sunder = t + 99; if (n > 0) { v.hp -= n; x.dealt += n; by(x, 'physical', n); num(v, n, 1, 'p'); } })); // 500 damage each, a tenth of it in the finale, critical
      const ate = v => { if (!v.alive) return; const n = v.hp; l.dealt += n; by(l, 'true', n); num(v, n, 0, 't', 1); fell(v); const st = stats[S]; st.kills++; l.kills = (l.kills || 0) + 1; };
      kicked.forEach(([v], i) => at(KICK(i) + .6, () => ate(v)));
      at(12.5, () => { if (last) ate(last[0]); all2.forEach(ate); });
      while (cues.length) { t += DT; for (let i = 0; i < cues.length; i++) if (cues[i][0] <= t + 1e-6) { cues[i][1](); cues.splice(i--, 1); } if (rec) snap(t); }
      done = true;
    }
    while (!done && t < MAX_T) {
      t += DT; while (equips.length && t >= equips[0].t) wear(equips.shift());
      const sec = Math.floor(t + 1e-6); if (sec > lastSec) { lastSec = sec; second(sec); traitSecond('P', sec); traitSecond('E', sec); augs('P', 'second', sec); augs('E', 'second', sec); }
      ['P', 'E'].forEach(S => { const X = SIDE[S]; if (!X.ionic || X.ionic.tier < 3 || t + 1e-6 < 1.5 * ((X.ionic.waves || 0) + 1)) return; // 10 Ionic Spark: a wave of fans every 1.5 s for 700 magic damage past half the Magic Resist (patch 19.2). It "ramps up over combat": +10 % a wave is a model
        const w = X.ionic.waves = (X.ionic.waves || 0) + 1, by = X.units.find(u => u.alive && u.isT(X.ionic.name)) || X.units.find(u => u.alive); if (!by) return; if (rec) ev.push(['x', 'fans', S]);
        foes(by).forEach(v => { const mr = Math.max(0, v.mr || 0); hit(by, v, 700 * (1 + .1 * (w - 1)) * (100 + mr) / (100 + mr / 2), 'magic', true, true); }); });
      all.forEach(u => {
        if (u.timed && u.alive) u.timed.forEach(b => { if (!b.on && t >= b.after) { b.on = true; addFx(u, b.fx); } });
        u.shields = u.shields.filter(s => s.until > t && s.v > 0.5); u.shields.forEach(s => { if (s.decay) s.v = Math.min(s.v, s.v0 * (s.until - t) / s.decay); });
        if (!u.alive) return;
        if (u.temps) u.temps = u.temps.filter(x => {
          if (t >= x.until) { u[x.key] -= x.cur; if (x.key === 'maxHp') u.hp = Math.min(u.hp, u.maxHp); if (x.key === 'asB') setAs(u); if (x.key === 'adp') setAd(u); return false; }
          if (x.decay) { const nv = x.v * (x.until - t) / x.dur; u[x.key] += nv - x.cur; x.cur = nv; if (x.key === 'asB') setAs(u); } return true; });
      });
      ['P', 'E'].forEach(S => { const g = SIDE[S].gust; if (!g || t > g.until + DT) return; const y = g.y + g.dir * g.v * t; foes(g.u).forEach(v => { const q = px(v); if (g.met.has(v) || Math.abs(q.x - g.x) > 0.8 || (y - q.y) * g.dir < -0.45 || (y - q.y) * g.dir > 0.9) return; g.met.add(v); if (!unstoppable(v)) { v.stun = Math.max(v.stun, g.dur); if (rec) ev.push(['s', v.id, g.dur, 1]); zap(g.u, v); } }); }); // Janna's tornado
      beams(); wander(); breakOff(); turnOver(); runLater(); breakOff(); turnOver();
      const order = shuffle(all.filter(u => u.alive)); // Fisher-Yates: sort() with a random comparator is not reproducible across JIT tiers (breaks seeded multiplayer replays)
      for (const u of order) {
        if (!u.alive) continue;
        if (u.manaLock > 0) u.manaLock -= DT; if (u.dry) u.mana = 0;
        if (u.stun > 0) { if (unstoppable(u)) u.stun = 0; else { u.stun -= DT; continue; } }
        if (u.castLock > 0) { u.castLock -= DT; u.atkCd -= DT; if (u.castLock <= 1e-9 && u.loose) { u.loose = false; u.atkCd = 0; } else if (u.castLock <= 1e-9) u.atkCd = Math.max(u.atkCd, 0.3 / Math.max(0.2, Math.min(5, u.as))); continue; }
        if (!foes(u).length) break;
        if (rolls(u)) { if (u.maxMana && u.mana >= u.maxMana) { cast(u); if (rolls(u)) u.castLock = 0; else continue; } roll(u); continue; }
        if (u.stand) continue; // a Training Dummy, a statue
        if (!u.target || !u.target.alive || u.target.untarg > t) { const prev = u.target; u.target = pickTarget(u); u.chase = 0; if (u.hookshot && prev && !prev.alive && u.target) { const from = xy(u); moveTo(u, u.target); fx('dash', u, { p: from, q: xy(u) }); exec(u, u.hookshot, u.target); } else if (u.dashNew && prev && u.target && dist(u, u.target) > u.range) { const from = xy(u); moveTo(u, u.target); fx('dash', u, { p: from, q: xy(u) }); } } // Camille: "When the target dies, hookshot to the next one"
        if (!u.target) continue;
        if (dist(u, u.target) > 1 && hasIt(u, 'the-indomitable') && u.reeled !== u.target) { u.reeled = u.target; pull(u, u.target); }
        if (dist(u, u.target) > u.range) {
          if (u.met !== u.target || u.chase >= 1) { if (u.moveCd <= DT) { u.target = pickTarget(u); u.chase = 0; if (u.met !== u.target) u.met = null; } } // on the way: whoever is closest now
          else { const near = pickTarget(u); if (near && dist(u, near) <= u.range) { u.target = near; u.chase = 0; } }
          if (!u.target) continue;
        }
        if (dist(u, u.target) <= u.range) {
          u.met = u.target; u.chase = 0; if (u.moveCd > 0) { u.moveCd -= DT; if (u.walked) continue; } u.walked = false; // it arrives before it strikes
          if (u.maxMana && !u.violin && u.mana >= u.maxMana && !(t - u.struck < AFTER - 1e-6)) { cast(u); continue; }
          if (u.noAttack) continue;
          u.atkCd -= DT;
          if (u.atkCd <= 0) { u.atkCd += 1 / Math.max(0.2, Math.min(5, u.as * (1 + 0.1 * otN()))); attack(u); u.struck = t; }
        } else {
          u.moveCd -= DT;
          if (u.moveCd <= 0) {
            const best = nextHex(u);
            if (best) { u.r = best[0]; u.c = best[1]; u.moveCd = Math.max(u.moveCd, -DT) + MOVE_T * (u.quick ? (u.quick === 2 ? .64 : .8) : u.items.includes('mittens') ? .75 : u.items.includes('the-indomitable') ? 1.4 : 1); u.walked = true; if (u.met === u.target) u.chase = (u.chase || 0) + 1; } else u.moveCd = 0;
          }
        }
      }
      if (rec && Math.abs(t * 10 - Math.round(t * 10)) < 1e-6) snap(t);
      const pa = P.some(u => u.alive), ea = Eb.some(u => u.alive);
      if (!pa || !ea) break;
    }
    const pa = P.filter(u => u.alive), ea = Eb.filter(u => u.alive);
    // no draws: overtime keeps stacking until one side is wiped. Safety cap (model): if both still stand at MAX_T, the side with more remaining Health % wins
    const hpf = side => { const l = all.filter(u => u.side === side); return TL.sum(l.filter(u => u.alive).map(u => u.hp)) / Math.max(1, TL.sum(l.map(u => u.maxHp))); };
    const winner = pa.length && !ea.length ? 'P' : ea.length && !pa.length ? 'E' : !pa.length && !ea.length ? (Math.random() < 0.5 ? 'P' : 'E') : hpf('P') >= hpf('E') ? 'P' : 'E';
    all.forEach(u => { if (u.alive && u.champ && !u.clone && winner === u.side && hasIt(u, 'tacticians-crown') && Math.random() < .1) coin(u, 1, 'tacticians-crown'); });
    ['P', 'E'].forEach(S => augs(S, 'end', winner === S));
    if (rec) snap(t);
    return { insts: ['P', 'E'].flatMap(s => (SIDE[s].inst || []).map((h, i) => ({ side: s, i, r: h.r, c: h.c }))), spots: ['P', 'E'].filter(s => SIDE[s].spotAt).flatMap(s => [SIDE[s].spotAt, ...(SIDE[s].spots2 || [])].map(h => ({ side: s, ...h }))), biases: all.filter(u => u.bias).map(u => u.id), link: ['P', 'E'].map(s => SIDE[s].link).filter(Boolean).map(l => [l.mel.id, l.rell.id]), winner, time: +t.toFixed(1), survivors: { P: winner === 'P' ? pa.length : 0, E: winner === 'E' ? ea.length : 0 }, units: all.map(u => ({ id: u.id, champ: u.champ, name: u.name, side: u.side, star: u.star, startPos: u.startPos, itsMeKills: u.itsMeKills || 0, maxHp: Math.round(u.maxHp), maxMana: u.maxMana, ...(u.big ? { big: u.big } : {}), ...(u.augScienceSize ? { sci: u.augScienceSize } : {}), ...(u.hypeHp ? { hypeHp: u.hypeHp } : {}), items: u.items, dealt: Math.round(u.dealt), taken: Math.round(u.taken), kills: u.kills || 0, casts: u.st?.casts || 0, takedowns: u.takedowns || 0, ...(u.hats || u.hatsLost ? { hats: [u.hats || 0, !!u.hatsLost] } : {}), ...(u.gained ? { gain: u.gained } : {}), ...(u.face ? { face: u.face } : {}), ...(u.meeps ? { meeps: u.meeps } : {}), ...(u.fame != null ? { fame: u.fame } : {}), ...(u.got ? { got: u.got } : {}), ...(u.beatsOut ? { beats: u.beatsOut } : {}), ...(u.alone ? { alone: 1 } : {}), ...(u.tango || u.dances ? { tango: 1 } : {}), ...(u.fx?.hand ? { cards: u.fx.hand, drawn: u.fx.drawn } : {}), alive: u.alive, cost: u.cost, monster: !!u.monster, summon: !!u.summon, clone: !!u.clone, armor: Math.round(u.armor0), mr: Math.round(u.mr0), ad: +(+u.ad || 0).toFixed(2), baseAd: +(+u.baseAd || 0).toFixed(2), ap: +(+u.ap || 0).toFixed(2), as: +(+u.as || 0).toFixed(3), baseAs: +(+u.baseAs || 0).toFixed(3), crit: +(+u.crit || 0).toFixed(2), role: u.role })), frames, stats };
  }


  /* ---------- multiplayer helpers ---------- */
  function seeded(seed, fn) { // deterministic Math.random for a block (same seed + same boards = same battle on every client)
    let a = seed >>> 0; const orig = Math.random;
    Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    try { return fn(); } finally { Math.random = orig; }
  }
  const turn = e => { if (e[0] === 'x' && e[1] === 'fans') return ['x', 'fans', e[2] === 'P' ? 'E' : 'P']; if (e[0] !== 'v') return e; const o = { ...e[3] }, m = ([x, y]) => [+(6.5 - x).toFixed(2), +(6.0621778 - y).toFixed(2)]; if (o.p) o.p = m(o.p); if (o.q) o.q = m(o.q); if (o.pts) o.pts = o.pts.map(m); return [e[0], e[1], e[2], o]; };
  function flip(res) { // view the same battle from the other side (rotate the board 180°)
    const sw = x => (x === 'P' ? 'E' : x === 'E' ? 'P' : x);
    const over = l => (l || []).map(h => ({ ...h, side: sw(h.side), r: 7 - h.r, c: 6 - h.c })); // Beach Pop's instruments and the Manager's hexes turn with their owner
    return { ...res, insts: over(res.insts), spots: over(res.spots), winner: sw(res.winner), survivors: { P: res.survivors.E, E: res.survivors.P }, units: res.units.map(u => ({ ...u, side: sw(u.side) })), stats: res.stats ? { P: res.stats.E, E: res.stats.P } : undefined,
      frames: res.frames.map(f => ({ ...f, u: f.u.map(([id, r, c, ...rest]) => [id, 7 - r, 6 - c, ...rest]), e: (f.e || []).map(turn), ...(f.b ? { b: f.b.map(([id, x, y, hx, hy, m]) => [id, +(6.5 - x).toFixed(3), +(6.0621778 - y).toFixed(3), -hx, -hy, m]) } : {}) })) };
  }

  /* ---------- playback (in-game style arena) ---------- */
  function play(el, res, o = {}) {
    let i = 0, speed = o.speed || 1, timer = null, done = false, asleep = false; // asleep: nobody looks, the fight only goes on
    const U = Object.fromEntries(res.units.map(u => [u.id, u]));
    const view = TL.arena.view(o.near ?? (el.clientWidth > 0 && el.clientWidth < 560), undefined, o.look);
    el.innerHTML = `<div class="arena${view.near ? ' near' : ''}"><div class="ar-field" style="aspect-ratio:${view.crop.w}/${view.crop.h}">${view.hexes()}
      ${res.units.map(u => { const art = !u.monster && TL.img.champ(u.champ); return `<div class="ar-u ${u.side === 'P' ? 'me' : 'en'} cost-${u.cost || 1}" data-u="${u.id}">${art ? `<img src="${art}" alt="" draggable="false">` : TL.img.thing(u)}${TL.ui.unitBar({ star: u.monster ? 0 : u.star, maxHp: u.maxHp, hasMana: !!u.maxMana, items: u.items })}</div>`; }).join('')}<div class="ar-fx"></div></div>
      <div class="ar-bar"><span class="ar-time">0.0s</span><button class="xs" data-sp="1">1×</button><button class="xs" data-sp="2">2×</button><button class="xs" data-sp="4">4×</button><button class="xs" data-sp="skip">결과로 건너뛰기</button><button class="xs ar-3dbtn" type="button" hidden>3D</button></div></div>`;
    const fx = el.querySelector('.ar-fx'); const nodes = Object.fromEntries([...el.querySelectorAll('[data-u]')].map(n => [n.dataset.u, n]));
    view.paint(el.querySelector('.ar-field'));
    const view3d = TL.battle3d?.attach(el.querySelector('.ar-field'), view, res, nodes, el.querySelector('.ar-3dbtn'));
    view.hands = id => view3d?.hands?.(id); // where a figure holds its hands on the screen
    const tfx = TL.traitFx?.battle(el.querySelector('.ar-field'), view, res), vfx = TL.abilityFx?.(el.querySelector('.ar-field'), view, res);
    const pos = (r, c) => view.style(r, c) + ';z-index:' + (2 + r); // nearer rows in front
    // Only what changed is written, and nothing asks for the layout while the models are drawn: ten times a second this adds up
    const parts = Object.fromEntries(Object.entries(nodes).map(([id, n]) => [id, { hp: n.querySelector('.ar-hp i'), sh: n.querySelector('.ar-hp b'), mp: n.querySelector('.ar-mp i'), ct: n.querySelectorAll('.ub-n'), was: {} }]));
    const put = (p, k, el, w) => { if (el && p.was[k] !== w) { p.was[k] = w; el.style.width = w + '%'; } };
    const swing = (id, cls) => { const n = nodes[id]; if (n && !n.classList.contains('is3d')) { n.classList.remove(cls); void n.offsetWidth; n.classList.add(cls); } };
    function draw(f) {
      if (asleep) { view3d?.note(f); if (f.n) o.onMeter?.(f.n); return void o.onFrame?.(f); }
      const seen = new Set(f.u.map(x => x[0])); Object.keys(nodes).forEach(id => { const v = seen.has(id) ? '' : 'hidden', p = parts[id]; if (p.was.v !== v) { p.was.v = v; nodes[id].style.visibility = v; } }); // summons appear mid-combat
      f.u.forEach(([id, r, c, hp, sh, mp, al, ct]) => { const n = nodes[id]; if (!n) return; const u = U[id], p = parts[id], at = r * 99 + c; if (ct) { const k = ct.join(); if (p.was.ct !== k) { p.was.ct = k; ct.forEach((v, i) => { if (p.ct[i]) p.ct[i].textContent = v; }); } } if (p.was.at !== at) { p.was.at = at; n.style.cssText = pos(r, c); } if (p.was.al !== !!al) { p.was.al = !!al; n.classList.toggle('dead', !al); }
        put(p, 'hp', p.hp, +(hp / u.maxHp * 100).toFixed(2)); put(p, 'sh', p.sh, +Math.min(100, sh / u.maxHp * 100).toFixed(2));
        put(p, 'mp', p.mp, u.maxMana ? +Math.min(100, mp / u.maxMana * 100).toFixed(2) : 0); });
      tfx?.frame(f); if (!done) vfx?.frame(f, speed);
      f.e.forEach(e => {
        if (e[0] === 'x') tfx?.on(e);
        if (e[0] === 'c') swing(e[1], 'cast');
        if (e[0] === 'a') swing(e[1], 'atk');
        if ((e[0] === 'd' || e[0] === 'h') && speed <= 2) { const n = nodes[e[1]]; if (!n) return; const s = document.createElement('span'), up = e[0] === 'h'; s.className = up ? 'ar-dmg heal' : 'ar-dmg' + (e[3] ? ' crit' : '') + (e[4] ? ' ab' : '') + ' t-' + (e[5] || 'p'); s.textContent = (up ? '+' : '') + e[2]; s.style.cssText = n.style.cssText; if (e[6]) { const k = U[e[1]].side === 'E' ? 1 : -1, j = Math.random() - .5, p = view.at(2000 - k * 640 + j * 90, 560, 2000 - k * 520 + j * 60); s.style.cssText = `left:${p.x / view.crop.w * 100}%;top:${p.y / view.crop.h * 100}%;width:auto;height:auto;translate:-50% 0`; s.classList.add('maw'); } /* swallowed: the number shows at the Beast's neck */ fx.appendChild(s); setTimeout(() => s.remove(), 700); }
      });
      el.querySelector('.ar-time').textContent = f.t.toFixed(1) + 's' + (f.t > OT ? ' 연장전' : '');
      if (f.n) o.onMeter && o.onMeter(f.n);
      o.onFrame && o.onFrame(f);
      if (!done) view3d?.frame(f, speed, i === 1 ? [1, 2, 3, 4, 5].map(k => [res.frames[k], k / 10]) : i ? [[res.frames[i + 4], .5]] : null); // i is already one on; at the start also what comes sooner
    }
    function step() { if (i >= res.frames.length) return finish(); draw(res.frames[i++]); }
    function finish() { if (done) return; done = true; clearTimeout(wait); clearInterval(timer); vfx?.end(); draw(res.frames[res.frames.length - 1]); view3d?.end(res.frames[res.frames.length - 1]); o.onEnd && o.onEnd(); }
    function start() { // ten frames a second by the clock: a slow device catches up instead of falling behind the round timer
      clearInterval(timer); const from = i, t0 = performance.now(); timer = setInterval(() => { const due = from + (performance.now() - t0) / 100 * speed; for (let n = 0; n < 8 && i < due && !done; n++) step(); }, 50 / speed);
    }
    el.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { if (b.dataset.sp === 'skip') { i = res.frames.length; return finish(); } speed = +b.dataset.sp; if (!wait) start(); });
    /* Before the fight: { go: when it begins, kind: 'home' | 'away' | 'pve' }. At home the opponent's units come 2.3 s after the end of planning; away from home
       the player's own vanish at once and stand on the other field at 2.45 s (measured in a Set 19 game) */
    let wait = null, on = null;
    const seen = ms => o.hold.kind === 'guest' ? ms < 2300 ? 'E' : 'PE' : o.hold.kind === 'home' ? ms < 2300 ? 'P' : 'PE' : o.hold.kind === 'away' ? ms < 130 ? 'P' : ms < 1900 ? '' : ms < 2450 ? 'E' : 'PE' : 'PE';
    function hold() {
      const left = o.hold.go - Date.now(); if (left <= 0) { wait = null; draw(res.frames[0]); return start(); }
      const v = seen(TL.data.shift * 1000 - left), f = res.frames[0];
      if (v !== on) {
        const was = on; on = v; draw({ ...f, e: [], u: f.u.filter(x => v.includes(U[x[0]].side)) });
        if (was != null) f.u.forEach(x => { const s = U[x[0]].side, a = was.includes(s), b = v.includes(s); if (a === b || left < 200) return; const w = document.createElement('i'); w.className = 'ar-warp ' + (b ? 'in' : 'out'); w.style.cssText = nodes[x[0]].style.cssText + ';visibility:visible'; w.innerHTML = '<b></b><b></b><b></b>'; fx.append(w); setTimeout(() => w.remove(), 700); });
      }
      wait = setTimeout(hold, 30);
    }
    if (o.hold && o.hold.go > Date.now() && !o.from) { hold(); } else { draw(res.frames[0]); start(); } if (o.from) { i = Math.min(o.from, res.frames.length - 1); for (let k = 0; k < i; k++) view3d?.note(res.frames[k]); draw(res.frames[i]); start(); }
    /* The same fight with another ending (an item was put on): goes on from the frame on screen. False when units appear that are not drawn yet. */
    function swap(next) {
      if (done || next.units.some(u => !nodes[u.id] || U[u.id].champ !== u.champ)) return false;
      next.units.forEach(u => {
        const was = U[u.id], n = nodes[u.id]; U[u.id] = u; if (u.maxHp === was.maxHp && String(u.items) === String(was.items)) return;
        const bar = n.querySelector('.ub'), head = bar.style.getPropertyValue('--head'); bar.insertAdjacentHTML('afterend', TL.ui.unitBar({ star: u.monster ? 0 : u.star, maxHp: u.maxHp, hasMana: !!u.maxMana, items: u.items })); bar.remove();
        if (head) n.querySelector('.ub').style.setProperty('--head', head); Object.assign(parts[u.id], { hp: n.querySelector('.ar-hp i'), sh: n.querySelector('.ar-hp b'), mp: n.querySelector('.ar-mp i'), ct: n.querySelectorAll('.ub-n'), was: {} });
      });
      res = next; if (wait) on = null; return true;
    }
    function sleep(z) { if (z === asleep) return; asleep = z; view3d?.rest(z); if (!z) { const f = res.frames[Math.max(0, i - 1)]; Object.values(parts).forEach(p => { p.was = {}; }); if (wait) on = null; else draw({ ...f, e: [] }); } }
    return { swap, sleep, at: () => i, time: () => res.frames[Math.max(0, i - 1)].t, over: () => done, nodes, stop: () => { clearTimeout(wait); clearInterval(timer); vfx?.clear(); view3d?.stop(); }, finish, view, statics: list => view3d?.statics(list), star: (id, ms) => view3d?.star(id, ms), put: (id, p) => view3d?.put(id, p), boom: (id, o) => view3d?.boom(id, o) || 0, act: (id, name, o) => view3d?.act(id, name, o), glow: (id, fighter) => view3d?.glow(id, fighter) };
  }
  // The client's damage panel: one column, longest bar first. n: [[unit id, physical, magic, true, taken, healed]]
  const METER = [['가한 피해량', r => r[1] + r[2] + r[3]], ['받은 피해량', r => r[4]], ['회복량', r => r[5]]];
  function meterHTML(res, n, side = 'P', kind = 0) {
    const last = n || [...res.frames].reverse().find(f => f.n)?.n || [], U = Object.fromEntries(res.units.map(u => [u.id, u])), val = METER[kind][1];
    const rows = last.filter(r => U[r[0]]?.side === side && !U[r[0]].clone).sort((x, y) => val(y) - val(x)).slice(0, 12), mx = Math.max(1, ...rows.map(val));
    return rows.map(r => { const u = U[r[0]], v = val(r), art = TL.img.champ(u.champ), part = kind ? `<i class="k${kind}" style="width:${v / mx * 100}%"></i>` : ['p', 'm', 't'].map((c, i) => `<i class="${c}" style="width:${r[i + 1] / mx * 100}%"></i>`).join('');
      return `<div class="dm-row" title="${TL.esc(u.name)}"><span class="dm-ic cost-${u.cost || 1}">${art ? `<img src="${art}" alt="">` : ''}<em class="s${u.star}">${'★'.repeat(u.star || 1)}</em></span><b>${v.toLocaleString()}</b><span class="dm-bar">${part}</span></div>`; }).join('');
  }
  const STAT = ['id', 'maxHp', 'ad', 'adp', 'ap', 'armor', 'mr', 'as', 'crit', 'vamp', 'amp', 'dr', 'regen', 'range', 'tale', 'gun'], stat = l => Object.fromEntries((l || []).map((v, i) => [STAT[i], v]).slice(1));
  TL.battle = { stat, counts: id => !!COUNT[id], STAR_HP, STAR_AD, hpOf, run, play, meterHTML, METER: METER.map(m => m[0]), ability, itemFx, traitFx, teamTraitFx, numsOf, dist, seeded, flip };
})(window.TL);
