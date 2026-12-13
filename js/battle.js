/* Battle engine — real-time hex auto-battle for the Game Simulator (training model built on real Set 19 numbers).

   Uses from the data: champion base stats (HP / AD / AS / armor / MR / range / mana start & cost), ability numbers parsed
   from the ability text (AP x/y/z, AD x/y/z %, heal / shield / stun / area words), item stats (stat line of every
   completed item) plus a few item effects found in the description, active trait tier numbers (Health, Attack Speed,
   Armor, MR, Damage Amp, AD/AP %, Durability, Omnivamp, Crit), star scaling (HP ×1.8 / AD ×1.5 per star).
   Model (not data): movement 1 hex per 0.5 s, 10 mana per attack + mana from damage taken (1 % pre + 3 % post
   mitigation), 25 % base crit (140 %), single-target fallback when the text has no number, 30 s combat + 15 s
   overtime (damage +25 %/s stacking), then draw.

   Board: 8 rows × 7 cols. Rows 0-3 = enemy (row 3 = enemy front line), rows 4-7 = player (row 4 = player front line).
   Player pos p (row r = p/7, col c) → (4 + r, c). Enemy pos → (3 - r, 6 - c) (the opponent's board is rotated). */
'use strict';
(function (TL) {
  const DT = 0.1, MOVE_T = 0.5, MAX_T = 45, OT = 30;
  const STAR_HP = [1, 1, 1.8, 3.24, 5.83], STAR_AD = [1, 1, 1.5, 2.25, 3.375];
  const cube = (r, c) => { const x = c - (r - (r & 1)) / 2; return [x, r, -x - r]; };
  const dist = (a, b) => { const p = cube(a.r, a.c), q = cube(b.r, b.c); return Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2])); };
  function nbrs(r, c) {
    const d = r & 1 ? [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]] : [[0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0]];
    return d.map(([a, b]) => [r + a, c + b]).filter(([y, x]) => y >= 0 && y < 8 && x >= 0 && x < 7);
  }

  /* ---------- parsing real numbers ---------- */
  const num3 = s => s.split('/').map(Number);
  const abCache = {};
  function ability(ch) {
    if (abCache[ch.id]) return abCache[ch.id];
    const d = (ch.ability && ch.ability.desc) || ''; const a = { dmg: null, scale: 'AP', type: 'magic', aoe: 0, heal: null, shield: null, stun: 0, all: false, parsed: false };
    const act = d.includes('Active:') ? d.slice(d.indexOf('Active:')) : d;
    const m = act.match(/(AP|AD)\s+([\d.]+\/[\d.]+\/[\d.]+)[^.]{0,60}?(magic|physical|true) damage/);
    if (m) { a.dmg = num3(m[2]); a.scale = m[1]; a.type = m[3]; a.parsed = true; }
    const h = act.match(/[Hh]eal(?:s|ing)?(?: for)?\s+(?:Health\s+)?(AP|AD)?\s*([\d.]+\/[\d.]+\/[\d.]+)/); if (h) { a.heal = num3(h[2]); a.healScale = h[1] || 'AP'; a.parsed = true; }
    const sh = act.match(/(?:gain|grant)[^.]{0,30}?Shield[^.]{0,20}?(AP|AD)?\s*([\d.]+\/[\d.]+\/[\d.]+)|Shield\s+(AP|AD)?\s*([\d.]+\/[\d.]+\/[\d.]+)/); if (sh) { a.shield = num3(sh[2] || sh[4]); a.parsed = true; }
    const st = act.match(/[Ss]tun[^.]{0,40}?for\s+([\d.]+)(?:\/([\d.]+))?/); if (st) a.stun = +st[1];
    if (/all enemies/i.test(act)) a.all = true;
    const w = act.match(/within\s+(\d)\s+hex/i); if (w) a.aoe = +w[1]; else if (/adjacent|wave|cone|line|nearby|around/i.test(act)) a.aoe = 1;
    return (abCache[ch.id] = a);
  }
  const KO = [['공격력', 'adp'], ['주문력', 'ap'], ['공격 속도', 'as'], ['치명타 확률', 'crit'], ['방어력', 'armor'], ['마법 저항력', 'mr'], ['체력', 'hp'], ['마나', 'mana'], ['피해 증폭', 'amp'], ['내구력', 'dr'], ['모든 피해 흡혈', 'vamp']];
  const itCache = {};
  function itemFx(id) {
    if (itCache[id]) return itCache[id];
    const it = TL.data.item(id); const fx = { adp: 0, ap: 0, as: 0, crit: 0, armor: 0, mr: 0, hp: 0, mana: 0, amp: 0, dr: 0, vamp: 0, hpPct: 0, manaOnAtk: 0, asRamp: 0, precision: false };
    if (it) {
      String((it && it.stats) || '').split(',').forEach(part => { const k = KO.find(([ko]) => part.includes(ko)); const v = parseFloat((part.match(/[-+]?[\d.]+/) || [0])[0]); if (k && !isNaN(v)) fx[k[1]] += v; });
      const d = (it && it.description) || '';
      let m = d.match(/Gain (\d+)% max Health/); if (m) fx.hpPct += +m[1];
      m = d.match(/Attacks grant (\d+) bonus Mana/); if (m) fx.manaOnAtk += +m[1];
      m = d.match(/Gain (\d+)% stacking Attack Speed every second/); if (m) fx.asRamp += +m[1];
      if (/Precision/.test(d)) fx.precision = true;
    }
    return (itCache[id] = fx);
  }
  function traitFx(effect) { // numbers of the active trait tier → stat bonus (only plain stat lines)
    const e = String(effect || ''); const fx = {}; let m;
    if ((m = e.match(/(?:^|[;,.]\s*)Health\s+(\d+)(%?)/))) fx[m[2] ? 'hpPct' : 'hp'] = +m[1];
    if ((m = e.match(/Attack Speed\s+(\d+)%/))) fx.as = +m[1];
    if ((m = e.match(/Armor\s+(\d+)/))) fx.armor = +m[1];
    if ((m = e.match(/Magic Resist\s+(\d+)/))) fx.mr = +m[1];
    if ((m = e.match(/Damage Amp\s+(\d+)%/))) fx.amp = +m[1];
    if ((m = e.match(/AD AP\s+(\d+)%|(\d+)% AD AP/))) fx.adap = +(m[1] || m[2]);
    if ((m = e.match(/Durability\s+(\d+)%|(\d+)% Durability/))) fx.dr = +(m[1] || m[2]);
    if ((m = e.match(/Omnivamp\s+(\d+)%/))) fx.vamp = +m[1];
    if ((m = e.match(/Crit Chance\s+(\d+)%/))) fx.crit = +m[1];
    if ((m = e.match(/Crit Damage\s+(\d+)%/))) fx.critDmg = +m[1];
    if ((m = e.match(/^(\d+) Shield/))) fx.shield = +m[1];
    return fx;
  }

  /* ---------- units ---------- */
  function makeUnit(u, side, k, tfx) {
    if (u.monster) { const m = u.monster, r0 = Math.floor(u.pos / 7), c0 = u.pos % 7;
      return { id: side[0] + k, champ: null, name: m.name, side, star: 1, cost: 1, r: side === 'P' ? 4 + r0 : 3 - r0, c: side === 'P' ? c0 : 6 - c0, hp: m.hp, maxHp: m.hp, ad: m.ad, ap: 100, as: m.as, armor: m.armor, mr: m.mr, range: m.range || 1,
        mana: 0, maxMana: 0, crit: 0, critDmg: 140, amp: 0, dr: 0, vamp: 0, shield: 0, stun: 0, atkCd: 0.3, moveCd: 0, castLock: 0, asRamp: 0, manaOnAtk: 0, precision: false, items: [], ab: { parsed: true }, dealt: 0, taken: 0, alive: true, target: null, traits: [], monster: true }; }
    const ch = TL.data.champ(u.champ); if (!ch || !ch.stats) return null;
    const st = ch.stats; const star = Math.max(1, Math.min(4, u.star || 1));
    const pos = u.pos; const r0 = Math.floor(pos / 7), c0 = pos % 7;
    const x = {
      id: side[0] + k, champ: ch.id, name: TL.data.name(ch), side, star, cost: ch.cost,
      r: side === 'P' ? 4 + r0 : 3 - r0, c: side === 'P' ? c0 : 6 - c0,
      hp: (st.hp || 500) * STAR_HP[star], ad: (st.ad || 40) * STAR_AD[star], ap: 100, as: st.as || 0.7, armor: st.armor || 20, mr: st.mr || 20,
      range: Math.max(1, st.range || 1), mana: (ch.ability && ch.ability.manaStart) || 0, maxMana: (ch.ability && ch.ability.manaCost) || 0,
      crit: 25, critDmg: 140, amp: 0, dr: 0, vamp: 0, shield: 0, stun: 0, atkCd: 0.2 + Math.random() * 0.3, moveCd: 0, castLock: 0, asRamp: 0, manaOnAtk: 0, precision: false,
      items: (u.items || []).filter(i => TL.data.item(i)), ab: ability(ch), dealt: 0, taken: 0, alive: true, target: null, traits: ch.traits,
    };
    let adp = 0, hpPct = 0, asB = 0;
    x.items.forEach(i => { const f = itemFx(i); adp += f.adp; x.ap += f.ap; asB += f.as; x.crit += f.crit; x.armor += f.armor; x.mr += f.mr; x.hp += f.hp; x.mana += f.mana; x.amp += f.amp; x.dr += f.dr; x.vamp += f.vamp; hpPct += f.hpPct; x.manaOnAtk += f.manaOnAtk; x.asRamp += f.asRamp; x.precision = x.precision || f.precision; });
    (tfx || []).forEach(t => { if (!t.all && !ch.traits.includes(t.name)) return; const f = t.fx; x.hp += f.hp || 0; hpPct += f.hpPct || 0; asB += f.as || 0; x.armor += f.armor || 0; x.mr += f.mr || 0; x.amp += f.amp || 0; adp += f.adap || 0; x.ap += f.adap || 0; x.dr += f.dr || 0; x.vamp += f.vamp || 0; x.crit += f.crit || 0; x.critDmg += f.critDmg || 0; x.shield += f.shield || 0; });
    x.hp *= 1 + hpPct / 100; x.ad *= 1 + adp / 100; x.as *= 1 + asB / 100; x.maxHp = x.hp; x.dr = Math.min(60, x.dr); x.crit = Math.min(100, x.crit);
    return x;
  }
  function teamTraitFx(board) {
    try { return TL.engine.traits(board).filter(t => t.active >= 0 && t.trait && t.trait.tiers && t.trait.tiers[t.active]).map(t => ({ name: t.name, all: /your team|allies/i.test(t.trait.tiers[t.active].effect || ''), fx: traitFx(t.trait.tiers[t.active].effect) })); } catch (e) { return []; }
  }

  /* ---------- simulation ---------- */
  function run(playerBoard, enemyBoard, opts = {}) {
    const P = playerBoard.map((u, k) => makeUnit(u, 'P', k, teamTraitFx(playerBoard))).filter(Boolean);
    const Eb = enemyBoard.map((u, k) => makeUnit(u, 'E', k, opts.enemyNoTraits ? [] : teamTraitFx(enemyBoard.filter(x => !x.monster)))).filter(Boolean);
    const all = [...P, ...Eb]; const frames = [], ev = []; const rec = opts.record !== false;
    const occ = () => { const o = new Set(); all.forEach(u => { if (u.alive) o.add(u.r * 7 + u.c); }); return o; };
    const foes = u => all.filter(v => v.alive && v.side !== u.side);
    const snap = t => frames.push({ t: +t.toFixed(1), u: all.map(u => [u.id, u.r, u.c, Math.max(0, Math.round(u.hp)), Math.round(u.shield), Math.round(u.mana), u.alive ? 1 : 0]), e: ev.splice(0) });
    function hit(src, dst, raw, type, isAbility) {
      if (!dst.alive) return 0;
      let crit = false;
      if ((!isAbility || src.precision) && Math.random() * 100 < src.crit) { raw *= src.critDmg / 100; crit = true; }
      raw *= 1 + src.amp / 100; if (t > OT) raw *= 1 + (t - OT) * 0.25;
      const res = type === 'true' ? 0 : type === 'physical' ? dst.armor : dst.mr; let post = raw * 100 / (100 + Math.max(-50, res)) * (1 - dst.dr / 100);
      if (dst.shield > 0) { const a = Math.min(dst.shield, post); dst.shield -= a; post -= a; dst.hp -= post; } else dst.hp -= post;
      src.dealt += raw; dst.taken += raw;
      if (src.vamp) src.hp = Math.min(src.maxHp, src.hp + post * src.vamp / 100);
      if (dst.maxMana && dst.castLock <= 0) dst.mana = Math.min(dst.maxMana, dst.mana + Math.min(42.5, raw * 0.01 + post * 0.03));
      if (rec && (isAbility || crit)) ev.push(['d', dst.id, Math.round(raw), crit ? 1 : 0, isAbility ? 1 : 0]);
      if (dst.hp <= 0) { dst.alive = false; dst.hp = 0; if (rec) ev.push(['k', dst.id]); }
      return raw;
    }
    function cast(u) {
      const a = u.ab; const s = u.star - 1; const tgt = u.target && u.target.alive ? u.target : null;
      if (rec) ev.push(['c', u.id, tgt ? tgt.id : null]);
      if (a.heal) u.hp = Math.min(u.maxHp, u.hp + (a.heal[s] || a.heal[0]) * (a.healScale === 'AD' ? u.ad / 100 : u.ap / 100));
      if (a.shield) u.shield += (a.shield[s] || a.shield[0]) * u.ap / 100;
      let dmg = a.dmg ? (a.dmg[s] || a.dmg[0]) : (a.parsed ? 0 : [0, 180, 270, 450, 900][u.star]);
      if (dmg && tgt) {
        const val = a.scale === 'AD' ? u.ad * dmg / 100 : dmg * u.ap / 100;
        const targets = a.all ? foes(u) : [tgt, ...(a.aoe ? foes(u).filter(v => v !== tgt && dist(v, tgt) <= a.aoe) : [])];
        targets.forEach((v, i) => hit(u, v, i === 0 ? val : val * 0.6, a.type || 'magic', true));
        if (a.stun) { tgt.stun = Math.max(tgt.stun, a.stun); if (rec) ev.push(['s', tgt.id]); }
      }
      u.castLock = 0.5;
    }
    let t = 0; if (rec) snap(0);
    while (t < MAX_T) {
      t += DT;
      const order = all.filter(u => u.alive).sort(() => Math.random() - 0.5);
      for (const u of order) {
        if (!u.alive) continue;
        if (u.stun > 0) { u.stun -= DT; continue; }
        if (u.castLock > 0) { u.castLock -= DT; if (u.castLock <= 0) u.mana = 0; continue; }
        const F = foes(u); if (!F.length) break;
        if (!u.target || !u.target.alive || dist(u, u.target) > u.range + 1) u.target = F.reduce((b, v) => (!b || dist(u, v) < dist(u, b) ? v : b), null);
        if (u.asRamp) u.as *= 1 + u.asRamp / 100 * DT;
        if (dist(u, u.target) <= u.range) {
          if (u.maxMana && u.mana >= u.maxMana) { cast(u); continue; }
          u.atkCd -= DT;
          if (u.atkCd <= 0) { u.atkCd += 1 / Math.min(5, u.as); hit(u, u.target, u.ad, 'physical', false); if (rec) ev.push(['a', u.id, u.target.id]); if (u.maxMana) u.mana = Math.min(u.maxMana, u.mana + 10 + u.manaOnAtk); }
        } else {
          u.moveCd -= DT;
          if (u.moveCd <= 0) {
            const o = occ(); const d0 = dist(u, u.target); let best = null, bd = d0;
            nbrs(u.r, u.c).forEach(([y, x]) => { if (o.has(y * 7 + x)) return; const d = dist({ r: y, c: x }, u.target); if (d < bd) { bd = d; best = [y, x]; } });
            if (best) { u.r = best[0]; u.c = best[1]; u.moveCd = MOVE_T; }
          }
        }
      }
      if (rec && Math.abs(t * 10 - Math.round(t * 10)) < 1e-6) snap(t);
      const pa = P.some(u => u.alive), ea = Eb.some(u => u.alive);
      if (!pa || !ea) break;
    }
    const pa = P.filter(u => u.alive), ea = Eb.filter(u => u.alive);
    const winner = pa.length && !ea.length ? 'P' : ea.length && !pa.length ? 'E' : 'draw';
    if (rec) snap(t);
    return { winner, time: +t.toFixed(1), survivors: { P: pa.length, E: ea.length }, units: all.map(u => ({ id: u.id, champ: u.champ, name: u.name, side: u.side, star: u.star, maxHp: Math.round(u.maxHp), maxMana: u.maxMana, items: u.items, dealt: Math.round(u.dealt), taken: Math.round(u.taken), alive: u.alive, cost: u.cost, monster: !!u.monster })), frames };
  }

  /* ---------- playback (in-game style arena) ---------- */
  function play(el, res, o = {}) {
    let i = 0, speed = o.speed || 1, timer = null, done = false;
    const U = Object.fromEntries(res.units.map(u => [u.id, u]));
    el.innerHTML = `<div class="arena"><div class="ar-field">${Array.from({ length: 56 }, (_, k) => { const r = Math.floor(k / 7), c = k % 7; return `<span class="ar-hex ${r < 4 ? 'en' : 'me'}" style="${pos(r, c)}"></span>`; }).join('')}
      ${res.units.map(u => { const art = !u.monster && TL.img.champ(u.champ); return `<div class="ar-u ${u.side === 'P' ? 'me' : 'en'} cost-${u.cost || 1}" data-u="${u.id}">${art ? `<img src="${art}" alt="" draggable="false">` : `<span class="ar-mon">${TL.esc((u.name || '?').slice(0, 2))}</span>`}<span class="ar-st">${u.monster ? '' : '★'.repeat(u.star)}</span><span class="ar-hp"><i></i><b></b></span>${u.maxMana ? '<span class="ar-mp"><i></i></span>' : ''}</div>`; }).join('')}<div class="ar-fx"></div></div>
      <div class="ar-bar"><span class="ar-time">0.0s</span><button class="xs" data-sp="1">1×</button><button class="xs" data-sp="2">2×</button><button class="xs" data-sp="4">4×</button><button class="xs" data-sp="skip">결과로 건너뛰기</button></div></div>`;
    const fx = el.querySelector('.ar-fx'); const nodes = Object.fromEntries([...el.querySelectorAll('[data-u]')].map(n => [n.dataset.u, n]));
    function pos(r, c) { return `left:${(c + (r & 1 ? 0.5 : 0)) / 7.5 * 100}%;top:${r / 8 * 100}%`; }
    function draw(f) {
      f.u.forEach(([id, r, c, hp, sh, mp, al]) => { const n = nodes[id]; if (!n) return; const u = U[id]; n.style.cssText = pos(r, c); n.classList.toggle('dead', !al);
        n.querySelector('.ar-hp i').style.width = (hp / u.maxHp * 100) + '%'; n.querySelector('.ar-hp b').style.width = Math.min(100, sh / u.maxHp * 100) + '%';
        const m = n.querySelector('.ar-mp i'); if (m) m.style.width = (u.maxMana ? Math.min(100, mp / u.maxMana * 100) : 0) + '%'; });
      f.e.forEach(e => {
        if (e[0] === 'c') { const n = nodes[e[1]]; if (n) { n.classList.remove('cast'); void n.offsetWidth; n.classList.add('cast'); } }
        if (e[0] === 'a') { const n = nodes[e[1]]; if (n) { n.classList.remove('atk'); void n.offsetWidth; n.classList.add('atk'); } }
        if (e[0] === 'd' && speed <= 2) { const n = nodes[e[1]]; if (!n) return; const s = document.createElement('span'); s.className = 'ar-dmg' + (e[3] ? ' crit' : '') + (e[4] ? ' ab' : ''); s.textContent = e[2]; s.style.cssText = n.style.cssText; fx.appendChild(s); setTimeout(() => s.remove(), 700); }
      });
      el.querySelector('.ar-time').textContent = f.t.toFixed(1) + 's' + (f.t > OT ? ' 연장전' : '');
    }
    function step() { if (i >= res.frames.length) return finish(); draw(res.frames[i++]); }
    function finish() { if (done) return; done = true; clearInterval(timer); draw(res.frames[res.frames.length - 1]); o.onEnd && o.onEnd(); }
    function start() { clearInterval(timer); timer = setInterval(step, 100 / speed); }
    el.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { if (b.dataset.sp === 'skip') { i = res.frames.length; return finish(); } speed = +b.dataset.sp; start(); });
    draw(res.frames[0]); start();
    return { stop: () => clearInterval(timer), finish };
  }
  function meterHTML(res) {
    const side = s => res.units.filter(u => u.side === s).sort((a, b) => b.dealt - a.dealt);
    const mx = Math.max(1, ...res.units.map(u => u.dealt));
    const row = u => `<div class="dm-row ${u.alive ? '' : 'dead'}">${u.monster ? `<span class="cp cpf xs">${TL.esc(u.name.slice(0, 2))}</span>` : TL.ui.champ(TL.data.champ(u.champ), 'xs')}<span class="dm-n">${TL.esc(u.name)}${u.monster ? '' : ' ' + '★'.repeat(u.star)}</span><span class="dm-bar"><i style="width:${u.dealt / mx * 100}%"></i></span><b>${u.dealt.toLocaleString()}</b></div>`;
    return `<div class="grid g2 dmeter"><div><div class="tiny green-t">내 유닛 피해량</div>${side('P').map(row).join('')}</div><div><div class="tiny red-t">상대 유닛 피해량</div>${side('E').map(row).join('')}</div></div>`;
  }
  TL.battle = { run, play, meterHTML, ability, itemFx, traitFx, dist };
})(window.TL);
