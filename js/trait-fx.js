/* TFT Lab — props and effects a trait adds to the arena, as seen in Set 19 footage (links: docs/CHANGES.md, 2.48.0).
   Hyperpop: the device by the right gold column with "now / next level", and the glowing orbs that fly into it after a player combat.
   True Damage: the record player by the left gold column with its bling. Ionic Spark: the star stage with cheering fans.
   Pentakill: cracked lava under its units. Nunu's mirror ball. One Monster Band: the ring of notes.
   Set 19's own models are not published, so the props are pictures; everything is placed with the arena camera. */
'use strict';
(function (TL) {
  const ORB = 'assets/ui/fx-orb.webp';
  const pct = (v, of) => (v / of * 100).toFixed(3) + '%';
  const pts = a => a.map(p => p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ');
  // A picture that stands on the ground at x,z; w and h in game units
  const stand = (view, [x, z], w, h, cls, inner = '') => { const p = view.at(x, 0, z), W = view.crop.w, H = view.crop.h; return `<div class="${cls}" style="left:${pct(p.x - w * p.scale / 2, W)};top:${pct(p.y - h * p.scale, H)};width:${pct(w * p.scale, W)};height:${pct(h * p.scale, H)}">${inner}</div>`; };
  const svg = (view, cls, inner) => `<svg class="${cls}" viewBox="0 0 ${view.crop.w} ${view.crop.h}" aria-hidden="true">${inner}</svg>`;
  const layer = (field, cls, before) => { let l = field.querySelector(':scope > .' + cls); if (!l) { l = document.createElement('div'); l.className = cls; const at = before && field.querySelector(':scope > .ar-grid'); at ? at.after(l) : field.append(l); } return l; };
  const has = (u, trait) => !!TL.data.champ(u.champ)?.traits?.includes(trait);

  /* A champion of five gold or more reaches three stars: it turns gold and dances (js/battle3d.js) on the celebration picture of its trait. The pictures are
     the client's own ("trait_celebration", or the champion's floor picture); a trait without one shows the gold alone. Seen in stills of Set 19 games:
     the gold figure, the dance, the picture at its feet. How long it takes and how the picture moves are not published. [picture, 1 = white: takes the colour (2 = white on black), turns] */
  const GF = 'https://explore.communitydragon.org/tft/19.1.0/tft/plugins/gamefeatures/set_19/content/', TC = GF + 'shared/vfx/trait_celebration/', CH = GF + 'champions/', STAR_MS = 5000;
  const STAR = {
    Heartsteel: [[TC + 'heartsteel/textures/t_tft19_heartsteel_heart_celebration_glow', 1], [TC + 'heartsteel/textures/t_tft19_heartsteel_heart_celebration_back']],
    'Gu Feng': [[TC + 'heavenscale/textures/t_janna_skin56_r_cloud01', 0, 1]],
    Manager: [[TC + 'manager/textures/t_hex_base', 1], [TC + 'manager/textures/t_manager_logo', 1]],
    'Beach Pop': [[TC + 'oceansong/textures/t_base_innerglowbg'], [TC + 'oceansong/textures/t_base_shieldring', 0, 1]],
    Classical: [[TC + 'virtuoso/textures/t_demacia_decal_backer', 1], [TC + 'virtuoso/textures/t_demacia_decal', 0, 1]],
    EDM: [[TC + 'edm/textures/t_trait_edm_celebration_icon', 1]],
    'R&B': [[TC + 'rnb/textures/trait_icon_19_r_b_large_white_blur', 1], [TC + 'rnb/textures/trait_icon_19_r_b_large_white', 1]],
    Pentakill: [[TC + 'pentakill/textures/t_leona_skin21_dust_128', 1, 1]],
    Hyperpop: [[TC + 'glitterbomb/textures/t_r_decal_flower_01', 2, 1]],
    nidalee: [[CH + 'nidalee/vfx/textures/t_nidalee_set19_decal_v02', 1, 1]], pyke: [[CH + 'pyke/vfx/textures/t_pyke_set19_decal_spell']],
  };
  function star(field, view, champ, at) {
    const c = TL.data.champ(champ), key = STAR[champ] ? champ : (c?.traits || []).find(t => STAR[t]); if (!key) return;
    const col = TL.abilityFx.look(champ)[0], d = document.createElement('i'); d.className = 'fx-star'; d.style.cssText = view.box(at, 330) + `;--t:${STAR_MS}ms`;
    d.innerHTML = STAR[key].map(([src, white, turn]) => { const u = `url(${src}.png)`; return `<b class="${turn ? 'turn' : ''}" style="${white ? `background:${col};-webkit-mask:${u} center/contain no-repeat;mask:${u} center/contain no-repeat${white === 2 ? ';mask-mode:luminance' : ''}` : `background:${u} center/contain no-repeat`}"></b>`; }).join('');
    layer(field, 'ar-star', true).append(d); setTimeout(() => d.remove(), STAR_MS);
  }

  let run = 0, shown = null; // the counter keeps climbing while the screen redraws
  // Cheering fans on their stage: a long octagon with a notch at both ends and a big pastel star, on which they dance in a ring
  const FANS = n => Array.from({ length: n }, (_, i) => { const a = i / (n - 1) * 6.2832 + 0.5; return i ? [118 * Math.sin(a), 150 * Math.cos(a)] : [6, 6]; }); // one in the middle, the others around it
  function pad(view, n) {
    const [cx, cz] = view.arena.props.fans, on = (a, dx = 0) => a.map(([x, z]) => view.at(cx + x + dx, 0, cz + z)), half = [[10, 300], [34, 284], [150, 225], [168, 60], [196, 24], [186, -24], [172, -170], [40, -292], [10, -304]], back = a => a.map(([x, z]) => [-x, z]);
    const star = r => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2 + 0.42, q = i % 2 ? r * 0.5 : r; return [q * Math.sin(a), q * 1.12 * Math.cos(a)]; }), at = view.at(cx, 0, cz), r = 230 * at.scale;
    const fans = FANS(n).sort((a, b) => b[1] - a[1]).map(([x, z], i) => stand(view, [cx + x, cz + z], 66, 66, `fx-fan f${i % 2 + 1}`, `<i style="animation-delay:${-i * 0.17}s"></i>`)).join('');
    return svg(view, 'fx-pad', `<defs><radialGradient id="padGlow" gradientUnits="userSpaceOnUse" cx="${at.x.toFixed(1)}" cy="${at.y.toFixed(1)}" r="${r.toFixed(1)}"><stop offset="0" stop-color="#ffc7a8" stop-opacity=".95"/><stop offset=".5" stop-color="#b06ab0" stop-opacity=".4"/><stop offset="1" stop-color="#5a3f96" stop-opacity="0"/></radialGradient></defs><polygon class="p0" points="${pts(on([...half, ...back(half).reverse()]))}"/><polygon fill="url(#padGlow)" points="${pts(on([...half, ...back(half).reverse()]))}"/><polyline class="ln" points="${pts(on(half))}"/><polyline class="ln" points="${pts(on(back(half)))}"/><polygon class="s0" points="${pts(on(star(172), 9))}"/><polygon class="s1" points="${pts(on(star(160)))}"/><polygon class="s2" points="${pts(on(star(92)))}"/>`) + fans;
  }
  const lava = (view, at) => `<i class="fx-lava" style="${view.box(at, 300)}"></i>`;

  /* The Manager's spotlight: a lit glass hex with a grid, light rising from its rim and paper in the air */
  const hexAt = (view, [x, z], r, y = 0) => Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3; return view.at(x + r * Math.sin(a), y, z + r * Math.cos(a)); });
  function spotlight(view, at) {
    const R = 122, rim = hexAt(view, at, R), top = hexAt(view, at, R * 1.04, 95), id = 'sp' + Math.round(at[0] + at[1]), wall = [0, 1, 2, 3, 4, 5].map(i => `<polygon fill="url(#${id})" points="${pts([rim[i], rim[(i + 1) % 6], top[(i + 1) % 6], top[i]])}"/>`).join('');
    const grid = [-80, -40, 0, 40, 80].map(d => { const h = Math.sqrt(R * R - d * d) * .84; return `<polyline points="${pts([view.at(at[0] + d, 0, at[1] - h), view.at(at[0] + d, 0, at[1] + h)])}"/><polyline points="${pts([view.at(at[0] - h, 0, at[1] + d), view.at(at[0] + h, 0, at[1] + d)])}"/>`; }).join(''), y0 = Math.max(...rim.map(p => p.y)), y1 = Math.min(...top.map(p => p.y));
    const paper = Array.from({ length: 8 }, (_, i) => { const p = view.at(at[0] + ((i * 53) % 190 - 95), 20 + (i * 37) % 120, at[1] + ((i * 71) % 160 - 80)); return `<rect class="pp" style="animation-delay:${-i * .7}s;transform-origin:${p.x.toFixed(1)}px ${p.y.toFixed(1)}px" x="${(p.x - 5).toFixed(1)}" y="${(p.y - 4).toFixed(1)}" width="11" height="8"/>`; }).join('');
    return svg(view, 'fx-spot', `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${y0.toFixed(1)}" x2="0" y2="${y1.toFixed(1)}"><stop offset="0" stop-color="#28f0ff" stop-opacity=".62"/><stop offset=".45" stop-color="#5dffc8" stop-opacity=".22"/><stop offset="1" stop-color="#8dff9a" stop-opacity="0"/></linearGradient></defs><polygon class="fl" points="${pts(rim)}"/><g class="gr">${grid}</g>${wall}<polygon class="rm" points="${pts(rim)}"/><polygon class="rw" points="${pts(rim)}"/>${paper}`);
  }
  /* A Heartsteel Bias stands on a small heart-shaped stage: a grate in an orange, stickered frame */
  const HEART = [[0, -125], [62, -68], [118, -8], [122, 45], [98, 84], [58, 92], [26, 78], [0, 44], [-26, 78], [-58, 92], [-98, 84], [-122, 45], [-118, -8], [-62, -68]];
  const heart = (view, [x, z]) => {
    const on = k => HEART.map(([a, b]) => view.at(x + a * k, 0, z + b * k)), id = 'ht' + Math.round(x) + '_' + Math.round(z), inner = on(.8), bars = Array.from({ length: 9 }, (_, i) => { const d = -150 + i * 38; return `<polyline points="${pts([view.at(x + d - 60, 0, z - 120), view.at(x + d + 90, 0, z + 110)])}"/>`; }).join('');
    const out = on(.9), tags = ['#7fd0c0', '#5b73d8', '#e8563f', '#8d5ad0', '#4fae62', '#e8c23c', '#7a3f2a', '#e07ab0'].map((c, i) => { const p = out[(i * 2 + 1) % 14], q = out[(i * 2 + 2) % 14]; return `<line stroke="${c}" x1="${p.x.toFixed(1)}" y1="${p.y.toFixed(1)}" x2="${((p.x + q.x) / 2).toFixed(1)}" y2="${((p.y + q.y) / 2).toFixed(1)}"/>`; }).join('');
    return svg(view, 'fx-heart', `<clipPath id="${id}"><polygon points="${pts(inner)}"/></clipPath><polygon class="gl" points="${pts(on(1))}"/><polygon class="fr" points="${pts(on(1))}"/><polygon class="in" points="${pts(inner)}"/><g class="ba" clip-path="url(#${id})">${bars}</g><g class="tg">${tags}</g>`);
  };
  /* The hexes an instrument reaches, on its own half */
  const hexes = view => Array.from({ length: 56 }, (_, i) => view.centre(Math.floor(i / 7), i % 7));
  const reach = (view, at) => svg(view, 'fx-reach', [0, 1, 2, 3, 4, 5].map(i => { const a = Math.PI / 6 + i * Math.PI / 3, p = [at[0] + 212 * Math.sin(a), at[1] + 212 * Math.cos(a)]; return !hexes(view).some(h => (h[1] > 2000) === (at[1] > 2000) && Math.hypot(h[0] - p[0], h[1] - p[1]) < 60) ? '' : `<polygon points="${pts(hexAt(view, p, 104))}"/>`; }).join('') + `<polygon class="me" points="${pts(hexAt(view, at, 104))}"/>`);
  const marks = (view, m) => (m.inst || []).map(a => reach(view, a)).join('') + (m.spot || []).map(a => spotlight(view, a)).join('') + (m.bias || []).map(a => heart(view, a)).join('');

  TL.traitFx = { star, STAR_MS, STAR_ART: Object.values(STAR).flat().map(x => x[0] + '.png'),
    /* Places of the fans, for their models */
    fans: (view, n) => { const [cx, cz] = view.arena.props.fans; return FANS(n).map(([x, z]) => ({ at: [cx + x, cz + z] })); },
    /* Props of the player's active traits. o: { hype, next, bling } with null for "not active", ionic: number of fans; ground: [[x, z]] under Pentakill units */
    props(field, view, o, ground = []) {
      const { hype: DEVICE, table: TABLE } = view.arena.props;
      const l = layer(field, 'ar-props'), key = [o.hype != null, o.bling != null, o.ionic, view.near].join();
      if (l.dataset.key !== key) { l.dataset.key = key;
        layer(field, 'ar-pad', true).innerHTML = o.ionic ? pad(view, o.ionic) : ''; // below the models
        l.innerHTML = (o.bling != null ? stand(view, TABLE, 172, 172, 'fx-table') + stand(view, TABLE, 172, 104, 'fx-num', '<b data-bling></b>') : '')
          + (o.hype != null ? stand(view, DEVICE, 185, 175, 'fx-device') + stand(view, DEVICE, 215, 232, 'fx-num', '<b data-hype></b>') : ''); }
      const set = (k, t) => { const n = l.querySelector(k); if (n) n.textContent = t; };
      set('[data-bling]', `${o.bling}${o.blingNext ? ' / ' + o.blingNext : ''}`); l.querySelector('.fx-table')?.classList.toggle('side-b', o.side === 'B'); if (!run) shown = o.hype; set('[data-hype]', `${shown ?? o.hype}${o.next ? ' / ' + o.next : ''}`);
      if (ground) { const u = layer(field, 'ar-under', true), h = ground.map(at => lava(view, at)).join('') + marks(view, o.marks || {}); if (u.dataset.html !== h) { u.dataset.html = h; u.innerHTML = h; } }
    },

    /* Hype gathered in the last combat: from = [{ at: [x, z], n }] flies into the device while the counter climbs from o.was to o.hype */
    gather(field, view, from, o) {
      const DEVICE = view.arena.props.hype;
      const my = ++run, W = view.crop.w, H = view.crop.h, c = document.createElement('canvas'), k = Math.min(2, devicePixelRatio || 1); c.className = 'ar-gather'; c.width = W * k; c.height = H * k;
      field.querySelectorAll(':scope > .ar-gather').forEach(x => x.remove()); field.append(c); const g = c.getContext('2d'); g.scale(k, k);
      const img = new Image(); img.src = ORB; const end = view.at(DEVICE[0], 95, DEVICE[1]), S = end.scale, orbs = [], bits = [], hits = []; let t0 = 0;
      from.forEach((f, i) => { const p = view.at(f.at[0], 110, f.at[1]); for (let j = 0; j < f.n; j++) orbs.push({ x: p.x, y: p.y, s: p.scale, t: 0.15 + i * 0.13 + j * 0.115, up: 150 + 60 * ((i * 7 + j * 3) % 5) / 4, side: ((i + j) % 2 ? 1 : -1) * 26 }); });
      const FLY = 0.85, last = Math.max(0, ...orbs.map(b => b.t)) + FLY; shown = o.was;
      const where = (b, q) => { const e = q * q * (3 - 2 * q), a = Math.sin(Math.PI * e); return { x: b.x + (end.x - b.x) * e + b.side * a * S, y: b.y + (end.y - b.y) * e - b.up * a * S, s: b.s + (S - b.s) * e }; };
      const tick = now => {
        if (my !== run) return c.remove(); t0 = t0 || now; const t = (now - t0) / 1000; g.clearRect(0, 0, W, H);
        let in_ = 0;
        orbs.forEach(b => {
          const q = (t - b.t) / FLY; if (q >= 1) { in_++; if (!b.hit) { b.hit = 1; hits.push(t); for (let n = 0; n < 7; n++) { const a = Math.random() * 6.28, v = (90 + Math.random() * 210) * S; bits.push({ t, x: end.x, y: end.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120 * S, c: ['#ff3ad0', '#6dff4a', '#c04bff', '#ffd54a'][n % 4], r: Math.random() * 6, note: n === 6 }); } } }
          if (q <= 0 || q > 1.25) return;
          g.lineCap = 'round'; // ribbon: purple, a green edge on one side, thinner towards its end
          for (let j = 15; j >= 0; j--) { const e = q - j * 0.02; if (e <= 0.02 || e > 1) continue; const p = where(b, e), o = where(b, e - 0.02), f = 1 - j / 16; [['#7a22e0', 46, 0, 0.42], ['#c46bff', 18, 0, 0.55], ['#5dff6a', 6, 22, 0.75]].forEach(([col, w, off, al]) => { g.globalAlpha = al * f; g.strokeStyle = col; g.lineWidth = w * p.s * f; g.beginPath(); g.moveTo(o.x, o.y + off * p.s * f); g.lineTo(p.x, p.y + off * p.s * f); g.stroke(); }); }
          if (q <= 1) { const p = where(b, q), d = 86 * p.s; g.globalAlpha = 1; g.save(); g.translate(p.x, p.y); g.globalCompositeOperation = 'lighter'; const h = g.createRadialGradient(0, 0, 0, 0, 0, d * 0.95); h.addColorStop(0, '#ff5ad8aa'); h.addColorStop(1, '#ff2fd000'); g.fillStyle = h; g.fillRect(-d, -d, d * 2, d * 2); g.globalCompositeOperation = 'source-over'; g.rotate(t * 3 + b.t * 9); if (img.complete && img.naturalWidth) g.drawImage(img, -d / 2, -d / 2, d, d); g.restore(); }
        });
        hits.forEach(h => { const a = (t - h) / 0.55; if (a > 1) return; for (let r = 0; r < 2; r++) for (let n = 0; n < 16; n++) { if ((n * 7 + r * 5) % 4 === 0) continue; const s = n / 16 * 6.283 + (r ? -1 : 1) * t * 2.2, R = (70 + r * 34 + a * 60) * S; g.globalAlpha = (1 - a) * 0.95; g.strokeStyle = (n + r) % 3 ? '#e23ad8' : '#5dff3f'; g.lineWidth = (r ? 9 : 15) * S; g.beginPath(); g.ellipse(end.x, end.y, R, R, 0, s, s + 0.3); g.stroke(); } });
        bits.forEach(b => { const a = (t - b.t) / 0.9; if (a > 1) return; const x = b.x + b.vx * a, y = b.y + b.vy * a + 260 * S * a * a; g.globalAlpha = 1 - a; g.fillStyle = b.c; g.save(); g.translate(x, y); g.rotate(b.r + a * 5); if (b.note) { g.font = `${40 * S}px sans-serif`; g.fillText('♪', 0, 0); } else g.fillRect(-7 * S, -4 * S, 14 * S, 8 * S); g.restore(); });
        g.globalAlpha = 1; shown = Math.round(o.was + (o.hype - o.was) * (orbs.length ? in_ / orbs.length : 1)); const next = (o.levels || []).find(x => x > shown), n = document.querySelector('.ig .ar-props [data-hype]'); if (n) n.textContent = shown + (next ? ' / ' + next : '');
        const d = document.querySelector('.ig .ar-props .fx-device'); if (d) d.style.transform = hits.length && t - hits[hits.length - 1] < 0.16 ? 'scale(1.09)' : '';
        if (t < last + 1) requestAnimationFrame(tick); else { run = 0; shown = null; if (d) d.style.transform = ''; c.remove(); }
      };
      requestAnimationFrame(tick);
    },

    /* Effects of a running battle. on(event) and frame(f) are called by the playback. */
    battle(field, view, res) {
      const under = layer(field, 'ar-under', true), over = layer(field, 'ar-over'), need = (TL.data.traits().find(t => t.name === 'Pentakill')?.tiers || [])[0]?.min || 2, ball = {}, floor = {};
      const units = {}; ['P', 'E'].forEach(s => { const m = res.units.filter(u => u.side === s && !u.monster && has(u, 'Pentakill')); if (new Set(m.map(u => u.champ)).size >= need) m.forEach(u => { const i = document.createElement('i'); i.className = 'fx-lava'; under.append(i); units[u.id] = i; }); });
      under.insertAdjacentHTML('afterbegin', marks(view, { inst: (res.insts || []).map(h => view.centre(h.r, h.c)), spot: (res.spots || []).map(h => view.centre(h.r, h.c)) }));
      const hearts = {}; (res.biases || []).forEach(id => { const g = document.createElement('div'); g.className = 'fx-hearts'; under.append(g); hearts[id] = { g, at: '' }; });
      // R&B: a ribbon of light ties Mel to Rell for as long as both stand. The waves are Mel's own (vfx/textures/t_mel_trail4, 5)
      const ties = (res.link || []).map(ids => { const n = document.createElement('div'); n.className = 'fx-tie'; n.innerHTML = '<i></i><i></i><b></b>'; n.hidden = true; over.append(n); return { ids, n }; });
      function tie(f) {
        ties.forEach(({ ids, n }) => {
          const on = ids.every(id => f.u.some(y => y[0] === id && y[6])), a = on && spotOf(ids[0]), b = on && spotOf(ids[1]); n.hidden = !a || !b; if (n.hidden) return;
          const sx = over.clientWidth / view.crop.w, sy = over.clientHeight / view.crop.h, dx = (b.x - a.x) * sx, dy = (b.y - a.y) * sy, key = [a.x, a.y, b.x, b.y].map(Math.round).join(); if (n.dataset.at === key) return; n.dataset.at = key;
          n.style.cssText = `left:${pct(a.x, view.crop.w)};top:${pct(a.y, view.crop.h)};width:${Math.hypot(dx, dy).toFixed(1)}px;--h:${(64 * (a.scale + b.scale) / 2 * sx).toFixed(1)}px;transform:rotate(${Math.atan2(dy, dx).toFixed(4)}rad)`;
        });
      }
      function band() {
        over.querySelector('.fx-band')?.remove(); under.querySelector('.fx-band')?.remove();
        const R = 1130, arc = (y, a0, a1, r = R) => Array.from({ length: 41 }, (_, i) => { const a = a0 + (a1 - a0) * i / 40; return view.at(2000 + r * Math.cos(a), y, 2000 + r * 0.9 * Math.sin(a)); });
        const half = (a0, a1, front) => { const lines = [60, 95, 130, 165, 200].map(y => `<polyline class="ln" points="${pts(arc(y, a0, a1))}"/>`).join(''), path = 'M' + arc(120, front ? a1 : a0, front ? a0 : a1).map(p => p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join('L');
          const notes = Array.from({ length: 9 }, (_, i) => `<text class="nt" font-size="${(front ? 58 : 42) + i % 3 * 8}">${'♪♫♩♬𝄞'[Symbol.iterator] ? [...'♪♫♩♬'][i % 4] : '♪'}<animateMotion dur="6s" begin="${-(i * 6 / 9).toFixed(2)}s" repeatCount="indefinite" path="${path}"/></text>`).join('');
          return svg(view, 'fx-band', `<polygon class="wall" points="${pts([...arc(0, a0, a1), ...arc(260, a1, a0)])}"/>${lines}${notes}`); };
        under.insertAdjacentHTML('beforeend', half(0, Math.PI, false)); over.insertAdjacentHTML('beforeend', half(Math.PI, Math.PI * 2, true));
        clearTimeout(floor.t); floor.t = setTimeout(() => field.querySelectorAll('.fx-band').forEach(x => x.remove()), 5200);
      }
      const where = {}, spotOf = id => { const p = where[id]; if (!p) return null; const [x, z] = view.centre(p[0], p[1]); return view.at(x, 95, z); };
      // A ricochet's streak or a rose, from one unit to another
      function fly(from, to, cls, ms) {
        const a = spotOf(from), b = spotOf(to); if (!a || !b || over.childElementCount > 60) return; const n = document.createElement('i'), k = 100 / view.crop.w, q = 100 / view.crop.h; n.className = cls; n.style.left = a.x * k + '%'; n.style.top = a.y * q + '%'; n.style.setProperty('--a', Math.atan2(b.y - a.y, b.x - a.x) + 'rad'); over.append(n);
        const W = over.clientWidth, H = over.clientHeight, dx = (b.x - a.x) * k / 100 * W, dy = (b.y - a.y) * q / 100 * H, up = cls === 'fx-rose' ? -H * .09 : 0;
        n.animate([{ transform: 'translate(-50%,-50%)' }, { transform: `translate(-50%,-50%) translate(${dx / 2}px,${dy / 2 + up}px)` }, { transform: `translate(-50%,-50%) translate(${dx}px,${dy}px)` }], { duration: ms }).onfinish = () => n.remove();
      }
      // Ten Ionic Spark: a wave of fans runs over the board
      function rush(side) {
        const W = over.clientWidth, H = over.clientHeight; for (let i = 0; i < 14; i++) { const x = 1150 + (i * 677) % 1700, a = view.at(x, 0, side === 'P' ? 1150 : 2850), b = view.at(x, 0, side === 'P' ? 2900 : 1100), n = document.createElement('div'), d = 92 * a.scale; n.className = `fx-fan fx-rush f${i % 2 + 1}`; n.innerHTML = '<i></i>'; n.style.cssText = `left:${pct(a.x - d / 2, view.crop.w)};top:${pct(a.y - d, view.crop.h)};width:${pct(d, view.crop.w)};height:${pct(d, view.crop.h)}`; over.append(n);
          n.animate([{ transform: 'none', opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: 1, offset: .85 }, { transform: `translate(${(b.x - a.x) / view.crop.w * W}px,${(b.y - a.y) / view.crop.h * H}px) scale(${(b.scale / a.scale).toFixed(2)})`, opacity: 0 }], { duration: 1500 + i * 60, delay: (i % 5) * 90, fill: 'both' }).onfinish = () => n.remove(); }
      }
      return {
        on(e) {
          if (e[1] === 'omb') band();
          if (e[1] === 'ricochet') fly(e[2], e[3], 'fx-ric', 260); if (e[1] === 'rose') fly(e[2], e[3], 'fx-rose', 620); if (e[1] === 'fans') rush(e[2]);
        },
        frame(f) {
          f.u.forEach(([id, r, c]) => { where[id] = [r, c]; });
          if (ties.length) tie(f);
          f.u.forEach(([id, r, c, , , , al]) => { const n = units[id]; if (n) { n.style.cssText = view.box(view.centre(r, c), 300); n.style.opacity = al ? '' : 0; } });
          Object.entries(hearts).forEach(([id, h]) => { const x = f.u.find(y => y[0] === id), at = x && x[6] ? x[1] + ',' + x[2] : 'gone'; if (at === h.at) return; h.at = at; h.g.innerHTML = at === 'gone' ? '' : heart(view, view.centre(x[1], x[2])); });
          (f.b || []).forEach(([id, r, c]) => { let n = ball[id]; if (!n) { n = ball[id] = document.createElement('div'); n.className = 'fx-ball'; n.innerHTML = '<i></i><b></b>'; under.append(n); /* it stands among the figures: it must not hide them */ }
            const [x, z] = view.centre(r, c), p = view.at(x, 0, z), d = 330 * p.scale; n.style.cssText = `left:${pct(p.x - d / 2, view.crop.w)};top:${pct(p.y - d * 0.86, view.crop.h)};width:${pct(d, view.crop.w)};height:${pct(d, view.crop.h)};z-index:${2 + r}`; });
          Object.keys(ball).forEach(id => { ball[id].hidden = !(f.b || []).some(x => String(x[0]) === id); });
        },
      };
    },
  };
})(window.TL);
