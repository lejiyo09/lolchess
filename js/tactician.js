/* TFT Lab — what the tacticians do: portals, the leap through them, the boom of a won fight, emotes.
   Timing, colours and places are measured in a Set 19 game (the owner's video: 1-1 to 1-2 at 2:29, the default boom at 1:41:28).
   Movements are the clips of the tactician's own model. A new tactician needs an entry in WHO, a new boom one in BOOM. */
'use strict';
(function (TL) {
  const WHO = {
    1: { emotes: [['Joke', '농담'], ['Taunt', '도발'], ['Dance', '춤'], ['Celebrate', '환호']], leap: 'Dive_In', land: 'Dive_Out', shoot: 'Cast_Damage', hurt: 'Damage_Hurt', death: 'Death', boom: 'default' }, // River Sprite
  };
  const PIC = 'https://raw.communitydragon.org/16.24/game/assets/maps/particles/tft/tft_playerdamagemis_';
  const BOOM = {
    // a flying shot: how long, how thick (game units), how many seconds it takes; hit: size of the flash
    default: {
      unit: { long: 95, wide: 17, fly: 1.15, hit: 62, tail: ['#fff3c9', '#ffb340', '#ff6a1400'] },
      main: { long: 330, wide: 44, fly: 1.35, hit: 105, tail: ['#fff1d6', '#ff7a1c', '#ff2a0800'] }, wait: .68, /* seconds from the first shot of a unit to the tactician's own */
    },
  };
  /* The prestige tacticians have booms of their own, played in 3D (tools/model-viewer/boom.js): seconds until the blow that counts */
  const OWN = { 38003: 1.9, 44003: .9, 45003: 2.5, 49004: 2.3, 54003: 2.4, 68003: 2.3, 68006: 2.7, 77004: 2.3, 79003: 2, 80003: 1.7, 113003: 3 };
  const USUAL = { leap: 'Dive_In', land: 'Dive_Out', shoot: 'Cast_Damage', hurt: 'Damage_Hurt', death: 'Death', star3: 'Reaction_3Star', streak: 'Reaction_WinStreakStart', top4: 'Reaction_Top4', boom: 'default' }, MORE = window.TFT_TACS || {};
  // The one the player chose, if its model is there; the River Sprite otherwise
  const has = id => String(id) === '1' || !!(MORE[id] && (TL.models.file('tacticians', id) || TL.localModels?.has('tacticians', id))), use = id => has(id) ? String(id) : '1';
  const mine = () => use(TL.state?.settings?.tactician || '1'), list = () => ['1', ...Object.keys(MORE)].filter(has);
  const who = (id = mine()) => WHO[id] || (MORE[id] ? { ...USUAL, ...MORE[id] } : WHO[1]), R = 268; // a portal is about two and a half hexes across
  const face = (id = mine()) => MORE[id]?.pic ? 'https://raw.communitydragon.org/16.24/game/assets/characters/pet' + MORE[id].pic : TL.img.TACICON; // its round portrait
  // Everyone else at the table brings one of their own
  const deal = n => { const l = navigator.onLine === false ? [] : list().filter(x => x !== mine()), out = []; for (let i = 0; i < n; i++) out.push(l.length ? l.splice(Math.floor(Math.random() * l.length), 1)[0] : '1'); return out; };
  /* The boom a tactician strikes with. Worn is '<id>:<level>' of assets/booms.json, '0' the client's default; nothing chosen: a prestige tactician has its own. Whoever is no person brings its own or the default.
     → the key of TL.battle3d.readyBoom, or null for the default */
  const TIED = { 202: 49004, 164: 54003, 143: 68003, 171: 80003, 235: 77004, 226: 113003, 186: 79003, 107: 44003, 51: 38003, 53: 45003, 270: 68006 }, BOOMID = /^\d{1,3}(:[1-3])?$/, worn = () => { const b = String(TL.state?.settings?.boom ?? ''); return BOOMID.test(b) ? b : ''; };
  const blast = (id, b) => { b = BOOMID.test(b) ? String(b) : ''; if (!b) return OWN[id] ? String(id) : null; const n = b.split(':')[0]; return n === '0' ? null : TIED[n] ? String(TIED[n]) : 'b' + b; }, lasts = key => OWN[key] || TL.battle3d?.boomHit?.(key) || 0;
  /* The portal it travels through: the file name of one of TL.looks.gates, '' for the client's default */
  const GATE = 'defaultzoom', gateOf = f => TL.looks?.gates.some(g => g[0] === f) ? f : '', wornGate = () => gateOf(TL.state?.settings?.portal);
  // What the others at the table wear: some have bought one of their own
  const dealLook = () => { const any = l => l[Math.floor(Math.random() * l.length)], b = Math.random() < .6 && navigator.onLine !== false && any(TL.looks.booms.filter(x => !TIED[x[0]])), g = Math.random() < .6 && navigator.onLine !== false && any(TL.looks.gates); return { ...(b ? { boom: b[4].length > 1 ? `${b[0]}:${1 + Math.floor(Math.random() * b[4].length)}` : String(b[0]) } : {}), ...(g ? { gate: g[0] } : {}) }; };
  const pct = (v, of) => (v / of * 100).toFixed(3) + '%';

  /* What is seen through a portal: heavy sand clouds under a dark violet sky. Drawn once. */
  let sand = null;
  function clouds() {
    if (sand) return sand; const N = 192, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N);
    const h = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); }, s = v => v * v * (3 - 2 * v);
    const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = s(x - i), v = s(y - j), a = h(i, j), b = h(i + 1, j), d = h(i, j + 1), e = h(i + 1, j + 1); return a + (b - a) * u + (d - a) * v + (a - b - d + e) * u * v; };
    const heap = (x, y) => { let r = 0, a = .5; for (let k = 0; k < 4; k++) { r += a * (1 - Math.abs(2 * noise(x, y) - 1)); x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; a *= .5; } return r; };
    const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), sky = [72, 54, 78], dusk = [126, 94, 92], body = [170, 130, 104], lit = [222, 178, 118];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N, a = heap(u * 2.3 + 4.2, v * 2.1 + 1.3), up = heap(u * 2.3 + 4.16, v * 2.1 + 1.24), hill = v + (a - .55) * .95 + (.5 - u) * .22; // cloud bank rising to the left
      let p = mix(sky, dusk, TL.clamp(v * .9 + a * .3, 0, 1)); const in_ = TL.clamp((hill - .36) * 5, 0, 1); p = mix(p, mix(body, lit, TL.clamp((v - .45) * 1.2 + (a - up) * 5, 0, 1)), s(in_) * .92);
      const k = (y * N + x) * 4; im.data[k] = p[0]; im.data[k + 1] = p[1]; im.data[k + 2] = p[2]; im.data[k + 3] = 255;
    }
    g.putImageData(im, 0, 0); return sand = `url(${c.toDataURL('image/jpeg', .9)})`;
  }
  if (window.requestIdleCallback) setTimeout(() => requestIdleCallback(clouds, { timeout: 3000 }), 2500); // before the first portal opens
  /* A portal lying on the ground at [x, z]; opens at once, closes by itself after `stay` ms */
  function portal(into, view, [x, z], stay, r = R) {
    const n = document.createElement('i'), p = view.at(x, 0, z), a = view.at(x, 0, z + r).y, b = view.at(x, 0, z - r).y, w = 2 * r * p.scale; n.className = 'tac-portal';
    n.style.cssText = `left:${pct(p.x - w / 2, view.crop.w)};top:${pct(a, view.crop.h)};width:${pct(w, view.crop.w)};height:${pct(b - a, view.crop.h)}`; n.innerHTML = '<b></b>'; n.firstChild.style.backgroundImage = clouds(); into.append(n);
    if (stay) setTimeout(() => { n.classList.add('shut'); setTimeout(() => n.remove(), 260); }, stay); return n;
  }
  /* The small swirl that turns where the portal will open: seven streaks of light bent around the middle (texture of the game) */
  const RAW = 'https://raw.communitydragon.org/16.24/game/assets/maps/particles/tft/', STREAK = RAW + 'tft14_summonlevel2_base_swirl.png';
  let arms = null;
  function drawArms() {
    if (arms) return arms; const c = arms = document.createElement('canvas'), N = 220, i = new Image(); c.width = c.height = N; i.crossOrigin = 'anonymous';
    i.onload = () => { const g = c.getContext('2d'), n = 96; g.globalCompositeOperation = 'lighter'; for (let a = 0; a < 7; a++) for (let k = 0; k < n; k++) { const q = k / n, r = (.06 + q * .92) * N / 2, w = a / 7 * 2 * Math.PI + q * 1.9; g.setTransform(Math.cos(w + .9), Math.sin(w + .9), -Math.sin(w + .9), Math.cos(w + .9), N / 2 + Math.cos(w) * r, N / 2 + Math.sin(w) * r); g.drawImage(i, (1 - q) * 254, 0, 2, 64, -1.6, -17, 3.2, 34); } document.querySelectorAll('.tac-swirl canvas').forEach(x => x.getContext('2d').drawImage(c, 0, 0)); };
    i.src = STREAK; return c;
  }
  function swirl(into, view, [x, z], stay, r = 185) {
    const n = document.createElement('i'), p = view.at(x, 0, z), a = view.at(x, 0, z + r).y, b = view.at(x, 0, z - r).y, w = 2 * r * p.scale, c = document.createElement('canvas'); n.className = 'tac-swirl'; c.width = c.height = 220; c.getContext('2d').drawImage(drawArms(), 0, 0);
    n.style.cssText = `left:${pct(p.x - w / 2, view.crop.w)};top:${pct(p.y - w / 2, view.crop.h)};width:${pct(w, view.crop.w)};height:${pct(w, view.crop.h)};--flat:${((b - a) / w).toFixed(3)}`; n.append(c); into.append(n);
    if (stay) setTimeout(() => { n.classList.add('shut'); setTimeout(() => n.remove(), 200); }, stay); return n;
  }
  /* A jump from a to b. put({ at, y, angle, done }) is called every frame; y in hexes. */
  function leap(a, b, o, put) {
    let t0 = 0; const angle = Math.atan2(b[0] - a[0], -(b[1] - a[1])), tick = now => {
      t0 = t0 || now; const q = Math.min(1, (now - t0) / o.ms), x = q; put({ at: [a[0] + (b[0] - a[0]) * x, a[1] + (b[1] - a[1]) * x], y: 4 * o.high * q * (1 - q), angle, done: q >= 1 }); if (q < 1) requestAnimationFrame(tick);
    }; requestAnimationFrame(tick);
  }

  // The game's own textures. Those drawn on black get their brightness as opacity, or "lighter" would paint black squares on the clear canvas.
  const pics = {}, pic = n => {
    if (!pics[n]) { const p = pics[n] = {}, i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => {
      const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = i.naturalWidth; c.height = i.naturalHeight; const d = TL.dots(i, c.width, c.height), v = d.data;
      if (v[3] === 255) { for (let k = 0; k < v.length; k += 4) { const m = Math.max(v[k], v[k + 1], v[k + 2]); if (m) for (let j = 0; j < 3; j++) v[k + j] = v[k + j] / m * 255; v[k + 3] = m; } } g.putImageData(d, 0, 0); p.c = c;
    }; i.src = PIC + n + '.png'; }
    return pics[n].c || null;
  };
  /* The end of a lost fight, seen from either side. Every unit that still stands sends a small burning shot, then the winner's tactician a big one.
     o: { field, view, from: [x, z], to: () => [x, z], units: [[x, z]], stage: damage of the stage, boom, onHit(total, last), shoot(), } */
  function boom(o) {
    const B = BOOM[o.boom] || BOOM.default, V = o.view, W = V.crop.w, H = V.crop.h, c = document.createElement('canvas'), k = TL.pace.fine(Math.min(2, (o.field.clientWidth || W) * (devicePixelRatio || 1) / W)); let t0 = 0, total = 0, stop = false, fired = false;
    ['spray_flare', 'spray_flash_yellow', 'spray_flame_ring'].forEach(pic); c.className = 'tac-boom'; c.width = W * k; c.height = H * k; o.field.append(c); const g = c.getContext('2d'); g.scale(k, k);
    const shots = o.units.map((at, i) => ({ at, t: .06 * (i % 3) + Math.random() * .12, S: B.unit, n: 1, side: (Math.random() - .5) * 60 })), own = o.own?.({ from: o.from, to: o.to, shots: shots.map(s => ({ at: s.at, t: s.t, fly: s.S.fly })), hurt: () => o.hurt?.(), hit: () => { if (wait) { wait = false; blow = true; } } }) || 0; let wait = !!own, blow = false;
    if (own) { fired = true; o.shoot?.(); if (own > 1) shots.forEach(s => { s.bare = true; }); } else shots.push({ at: o.from, t: o.units.length ? B.wait : .15, S: B.main, n: o.stage, side: 0, big: true });
    const tall = 75, hits = [], marks = [], ground = [], where = (s, q) => { const [x, z] = o.to(), e = q * q * .35 + q * .65; return V.at(s.at[0] + (x - s.at[0]) * e + s.side * Math.sin(Math.PI * e), 70 + (tall - 70) * e, s.at[1] + (z - s.at[1]) * e); };
    const text = (s, x, y, px, a, fill, edge) => { g.globalAlpha = a; g.font = `700 ${px}px "Beaufort for LOL",Georgia,serif`; g.textAlign = 'center'; g.lineWidth = px * .16; g.strokeStyle = edge; g.fillStyle = fill; g.lineJoin = 'round'; g.strokeText(s, x, y); g.fillText(s, x, y); };
    const tick = now => {
      if (stop || !c.isConnected) return; if (!TL.pace.turn(now)) return void requestAnimationFrame(tick); t0 = t0 || now; const t = (now - t0) / 1000; g.clearRect(0, 0, W, H); if (t > 9) blow ||= wait; if (blow && wait !== null) { blow = false; wait = null; shots.push({ at: o.from, t: t - B.main.fly, S: B.main, n: o.stage, side: 0, big: true, bare: true }); } let busy = !!wait;
      for (const s of shots) {
        const q = (t - s.t) / s.S.fly; if (q < 0) { busy = true; continue; } if (s.big && !fired) { fired = true; o.shoot?.(); }
        if (q < 1 && s.bare) busy = true; else if (q < 1) {
          busy = true; const p = where(s, q), b = where(s, Math.max(0, q - .02)), a = Math.atan2(p.y - b.y, p.x - b.x), L = s.S.long * p.scale * Math.min(1, q * 7), w = s.S.wide * p.scale; g.save(); g.translate(p.x, p.y); g.rotate(a);
          g.globalCompositeOperation = 'lighter'; const h = g.createRadialGradient(0, 0, 0, 0, 0, w * 2.2); h.addColorStop(0, '#ff8a2a88'); h.addColorStop(1, '#ff3a0000'); g.fillStyle = h; g.fillRect(-w * 2.2, -w * 2.2, w * 4.4, w * 4.4); g.globalCompositeOperation = 'source-over';
          for (const [m, col] of [[1, 1], [.55, 0]]) { const T = g.createLinearGradient(w * .8, 0, -L * m, 0); T.addColorStop(0, s.S.tail[0]); T.addColorStop(.22, col ? s.S.tail[1] : s.S.tail[0]); T.addColorStop(1, s.S.tail[2]); g.fillStyle = T; g.globalAlpha = col ? .95 : .85; const y = w * (col ? .5 : .24); g.beginPath(); g.moveTo(w * .95, 0); g.quadraticCurveTo(w * .25, -y, -L * m * .35, -y * .8); g.lineTo(-L * m, 0); g.lineTo(-L * m * .35, y * .8); g.quadraticCurveTo(w * .25, y, w * .95, 0); g.fill(); }
          if (s.big) for (let j = 0; j < 5; j++) { const f = (t * 2.3 + j * .37) % 1; g.globalAlpha = (1 - f) * .8; g.strokeStyle = '#ffd08a'; g.lineWidth = 2 * p.scale; g.beginPath(); const y = Math.sin(j * 2.4) * w * .6; g.moveTo(-L * f, y); g.lineTo(-L * f - 34 * p.scale, y * 1.3); g.stroke(); }
          g.restore();
        } else if (!s.hit) { s.hit = 1; const p = where(s, 1), dx = (Math.random() - .5) * (s.big ? 10 : 90) * p.scale, dy = (Math.random() - .5) * (s.big ? 10 : 70) * p.scale; total += s.n; if (!s.bare) hits.push({ t, x: p.x + dx, y: p.y + dy, k: p.scale, big: s.big, S: s.S, r: Math.random() * 6 }); marks.push({ t, x: p.x + dx * 1.2 + (s.big ? 22 : 0) * p.scale, y: p.y + dy - (s.big ? 40 : 0) * p.scale, k: p.scale, n: s.n, big: s.big }); ground[0] = { t: ground[0]?.t ?? t, last: t, n: total }; o.onHit?.(total, !!s.big); }
      }
      for (const h of hits) {
        const a = (t - h.t) / (h.big ? .5 : .38); if (a > 1) continue; busy = true; const d = h.S.hit * h.k * (.75 + a * .7); g.save(); g.translate(h.x, h.y); g.rotate(h.r);
        g.globalAlpha = (1 - a) * .45; const m = g.createRadialGradient(0, 0, d * .2, 0, 0, d * .8); m.addColorStop(0, '#8d8f9600'); m.addColorStop(.6, '#8d8f96'); m.addColorStop(1, '#8d8f9600'); g.fillStyle = m; g.fillRect(-d, -d, d * 2, d * 2); // smoke
        const f = Math.max(0, 1 - a * 1.7); g.globalAlpha = f; const w = g.createRadialGradient(0, 0, 0, 0, 0, d * .62); w.addColorStop(0, '#fff'); w.addColorStop(.45, h.big ? '#ffe9a8' : '#fff'); w.addColorStop(.7, h.big ? '#ff8a1ecc' : '#ffffff77'); w.addColorStop(1, '#ff7a1000'); g.fillStyle = w; g.fillRect(-d, -d, d * 2, d * 2);
        g.globalCompositeOperation = 'lighter'; const star = pic(h.big ? 'spray_flash_yellow' : 'spray_flare'); if (star) { g.globalAlpha = f * .9; g.drawImage(star, -d, -d, d * 2, d * 2); } const ring = h.big && pic('spray_flame_ring'); if (ring) { g.globalAlpha = f; g.drawImage(ring, -d * 1.1, -d * 1.1, d * 2.2, d * 2.2); }
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1 - a; g.lineCap = 'round'; for (let j = 0; j < (h.big ? 16 : 9); j++) { const an = j * 2.4 + h.r, r0 = d * (.3 + a * (.6 + (j * 7 % 5) * .13)), r1 = r0 + d * .22 * (1 - a); g.strokeStyle = j % 3 ? '#ffd45e' : '#fff6c8'; g.lineWidth = 2.6 * h.k; g.beginPath(); g.moveTo(Math.cos(an) * r0, Math.sin(an) * r0); g.lineTo(Math.cos(an) * r1, Math.sin(an) * r1); g.stroke(); }
        g.restore();
      }
      for (const m of marks) { const a = (t - m.t) / .75; if (a > 1) continue; busy = true; const px = (m.big ? 62 : 38) * m.k * (a < .12 ? 1.5 - a * 4 : 1); text(m.n, m.x, m.y, px, a < .6 ? 1 : (1 - a) / .4, m.big ? '#8d2a1f' : '#6d3a35', '#ffe3cfcc'); }
      const G = ground[0]; if (G) { const a = t - G.last; if (a < 1.6) { busy = true; const [x, z] = o.to(), p = V.at(x, 0, z); text(G.n, p.x, p.y + 46 * p.scale, 42 * p.scale, a < 1.1 ? 1 : (1.6 - a) / .5, '#f3c9c2', '#4a2226cc'); } } // the sum stays at its feet
      g.globalAlpha = 1; if (busy) requestAnimationFrame(tick); else c.remove();
    };
    requestAnimationFrame(tick); return () => { stop = true; c.remove(); };
  }

  /* Emotes: T opens the wheel, as in the client; a click or 1–4 plays one, T or Escape closes it. */
  let wheel = null;
  function emotes(host, at, play) {
    if (wheel) { wheel.remove(); wheel = null; return; } if (!host) return; const w = wheel = document.createElement('div'); w.className = 'tac-wheel'; w.style.left = at[0] + 'px'; w.style.top = at[1] + 'px';
    w.innerHTML = who().emotes.map(([, ko], i) => `<button type="button" class="hb" data-emote="${i}"><small>${i + 1}</small>${ko}</button>`).join(''); host.append(w);
    const shut = () => { w.remove(); if (wheel === w) wheel = null; document.removeEventListener('keydown', key, true); document.removeEventListener('pointerdown', out, true); }, pick = i => { shut(); if (who().emotes[i]) play(who().emotes[i][0]); };
    const key = e => { const k = e.key.toLowerCase(); if (!w.isConnected) return shut(); if (/^[1-4]$/.test(k) || k === 'escape' || k === 't') { e.preventDefault(); e.stopPropagation(); /[1-4]/.test(k) ? pick(+k - 1) : shut(); } }, out = e => { if (!w.contains(e.target)) shut(); };
    document.addEventListener('keydown', key, true); document.addEventListener('pointerdown', out, true); w.onclick = e => { const b = e.target.closest('[data-emote]'); if (b) pick(+b.dataset.emote); };
  }

  TL.tactician = { GATE, gateOf, wornGate, dealLook, OWN, TIED, BOOMID, worn, blast, lasts, has, use, mine, list, face, deal, swirl, STREAK, WHO, BOOM, ART: ['spray_flash_yellow', 'spray_flare', 'spray_flame_ring'].map(n => PIC + n + '.png'), who, portal, leap, boom, emotes, R };
})(window.TL);
