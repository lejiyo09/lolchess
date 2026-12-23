/* TFT Lab — props and effects a trait adds to the arena, as seen in Set 19 footage (links: docs/CHANGES.md, 2.48.0).
   Hyperpop: the device by the right gold column with "now / next level", and the glowing orbs that fly into it after a player combat.
   True Damage: the record player by the left gold column with its bling. Ionic Spark: the star stage with cheering fans.
   Pentakill: cracked lava under its units. Disco: the lit dance floor and Nunu's mirror ball. One Monster Band: the ring of notes.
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

  let run = 0, shown = null; // the counter keeps climbing while the screen redraws
  // Cheering fans on their stage: the outline is a long octagon with a notch at both ends; more members, more fans
  const FANS = [[-20, 215], [45, 165], [-75, 130], [70, 40], [-5, 60], [-90, 10], [30, -45], [-60, -80], [80, -110], [0, -150], [-85, -190], [50, -225]];
  function pad(view, n) {
    const [cx, cz] = view.arena.props.fans, on = a => a.map(([x, z]) => view.at(cx + x, 0, cz + z)), half = [[14, 300], [40, 288], [150, 225], [160, 90], [185, 60], [168, -170], [40, -292], [14, -304]];
    const star = r => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2 + 0.25, q = i % 2 ? r * 0.47 : r; return [q * Math.sin(a), q * 1.25 * Math.cos(a)]; });
    const fans = FANS.slice(0, n).sort((a, b) => b[1] - a[1]).map(([x, z], i) => stand(view, [cx + x, cz + z], 66, 66, `fx-fan f${i % 2 + 1}`, `<i style="animation-delay:${-i * 0.17}s"></i>`)).join('');
    return svg(view, 'fx-pad', `<polygon class="p0" points="${pts(on([...half, ...half.map(([x, z]) => [-x, z]).reverse()]))}"/><polyline class="ln" points="${pts(on(half))}"/><polyline class="ln" points="${pts(on(half.map(([x, z]) => [-x, z])))}"/><polygon class="s0" points="${pts(on(star(122)))}"/><polygon class="s1" points="${pts(on(star(88)))}"/><polygon class="s2" points="${pts(on(star(44)))}"/>`) + fans;
  }
  const lava = (view, at) => `<i class="fx-lava" style="${view.box(at, 300)}"></i>`;

  TL.traitFx = {
    /* Props of the player's active traits. o: { hype, next, bling } with null for "not active", ionic: number of fans; ground: [[x, z]] under Pentakill units */
    props(field, view, o, ground = []) {
      const { hype: DEVICE, table: TABLE } = view.arena.props;
      const l = layer(field, 'ar-props'), key = [o.hype != null, o.bling != null, o.ionic, view.near].join();
      if (l.dataset.key !== key) { l.dataset.key = key;
        l.innerHTML = (o.ionic ? pad(view, o.ionic) : '')
          + (o.bling != null ? stand(view, TABLE, 172, 172, 'fx-table') + stand(view, TABLE, 172, 104, 'fx-num', '<b data-bling></b>') : '')
          + (o.hype != null ? stand(view, DEVICE, 185, 175, 'fx-device') + stand(view, DEVICE, 215, 232, 'fx-num', '<b data-hype></b>') : ''); }
      const set = (k, t) => { const n = l.querySelector(k); if (n) n.textContent = t; };
      set('[data-bling]', `${o.bling}${o.blingNext ? ' / ' + o.blingNext : ''}`); l.querySelector('.fx-table')?.classList.toggle('side-b', o.side === 'B'); if (!run) shown = o.hype; set('[data-hype]', `${shown ?? o.hype}${o.next ? ' / ' + o.next : ''}`);
      if (ground) layer(field, 'ar-under', true).innerHTML = ground.map(at => lava(view, at)).join('');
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
      function disco() {
        if (under.querySelector('.fx-disco')) return; const COLS = 11, ROWS = 9, X0 = 1175, X1 = 2825, Z0 = 1235, Z1 = 2765, sx = (X1 - X0) / COLS, sz = (Z1 - Z0) / ROWS, at = (x, z) => view.at(x, 0, z), m = 16; let h = `<polygon class="base" points="${pts([at(X0, Z1), at(X1, Z1), at(X1, Z0), at(X0, Z0)])}"/>`;
        for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const x = X0 + c * sx, z = Z0 + r * sz, v = (c * 37 + r * 61 + c * r * 13) % 10; h += `<polygon class="${v < 2 ? 'o' : v < 5 ? 'p' : 'v'}" style="animation-delay:${-(v * 0.37 + r * 0.11).toFixed(2)}s" points="${pts([at(x + m, z + sz - m), at(x + sx - m, z + sz - m), at(x + sx - m, z + m), at(x + m, z + m)])}"/>`; }
        under.insertAdjacentHTML('afterbegin', svg(view, 'fx-disco', h));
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
      return {
        on(e) { if (e[1] === 'disco') disco(); if (e[1] === 'omb') band(); },
        frame(f) {
          f.u.forEach(([id, r, c, , , , al]) => { const n = units[id]; if (n) { n.style.cssText = view.box(view.centre(r, c), 300); n.style.opacity = al ? '' : 0; } });
          (f.b || []).forEach(([id, r, c]) => { let n = ball[id]; if (!n) { n = ball[id] = document.createElement('div'); n.className = 'fx-ball'; n.innerHTML = '<i></i><b></b>'; over.append(n); disco(); }
            const [x, z] = view.centre(r, c), p = view.at(x, 0, z), d = 330 * p.scale; n.style.cssText = `left:${pct(p.x - d / 2, view.crop.w)};top:${pct(p.y - d * 0.86, view.crop.h)};width:${pct(d, view.crop.w)};height:${pct(d, view.crop.h)};z-index:${2 + r}`; });
          Object.keys(ball).forEach(id => { ball[id].hidden = !(f.b || []).some(x => String(x[0]) === id); });
        },
      };
    },
  };
})(window.TL);
