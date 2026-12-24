/* TFT Lab — abilities rebuilt frame by frame from footage of Set 19 games, with the pictures the Set 19 client uses for them.
   Each entry replaces what js/ability-fx.js would draw for one champion's event ('v', kind, …); sizes and times are read off the recording
   (hexes and seconds). Everything on the ground goes to the lower layer, so the units stand on top of it.
   Seen on video: Braum, Draven, Mordekaiser, Aurora, Pyke, Swain, Dr. Mundo, Alune, Garen, Ahri, Mel, Ekko. Gwen's shears are put together from the pieces on their own texture; how they open and close is not from footage. */
'use strict';
(function (TL) {
  const TAU = Math.PI * 2, T = { // pictures, by champion folder
    ring: 'braum/vfx/textures/t_braum19_aoe_ring00', spin: 'draven/vfx/textures/t_draven19_spell_tar_spinning01', star: 'draven/vfx/textures/t_draven19_spell_tar_impact01',
    lane: 'aurora/vfx/textures/t_s19_aurora_lv000_other_com_044', dots: 'aurora/vfx/textures/t_s19_aurora_lv000_other_com_008', notes: 'aurora/vfx/textures/t_s19_aurora_lv000_other_com_045',
    cross: 'pyke/vfx/textures/t_pyke_set19_decal_spell', crossGrey: 'pyke/vfx/textures/t_pyke_set19_decal_spell_alpha', crossGlow: 'pyke/vfx/textures/t_pyke_skin45_r_indicator_glow_init',
    outline: 'swain/vfx/textures/t_tft19_swain_floor_outline_skinny', down: 'drmundo/vfx/textures/t_drmundo_line1', up: 'drmundo/vfx/textures/t_drmundo_line2',
    hit: 'alune/vfx/textures/t_alune_heartsteel_hit', head: 'garen/vfx/textures/tft19_garenhead3', bits: 'garen/vfx/textures/petdsswordguy_project_shapes01', swipe: 'mordekaiser/vfx/textures/t_mordekaiser_skin54_claw_gradient',
    flame: 'ahri/vfx/textures/t_ahri_skin97_vfx_orb_10', sigil: 'mel/vfx/textures/t_mel_weapon',
    shears: 'gwen/vfx/textures/t_s19_gwen_lv000_other_com_027', gem: 'gwen/vfx/textures/t_s19_gwen_lv000_other_com_010', starlet: 'gwen/vfx/textures/t_s19_gwen_lv001_other_com_006', chevron: 'ekko/vfx/textures/t_ekko_skin59_w_decal05', orbit: 'ekko/vfx/textures/t_ekko_skin56_q_ringpop', snip: 'gwen/vfx/textures/t_s19_gwen_lv000_trail_com_002',
  };
  TL.abilityScenes = function (x) {
    const { low, top, G, lay, put, xyOf, circle, band, path, fill, spot, neon, pic, dx, ease, clamp, at, U, base } = x, P = (k, c, ring) => pic(T[k], c, ring, 512);
    const add = (g, f) => { g.globalCompositeOperation = 'lighter'; f(); g.globalCompositeOperation = 'source-over'; };
    const made = {}, once = (k, n, f) => made[k] || (made[k] = (() => { const c = document.createElement('canvas'); c.width = c.height = n; f(c.getContext('2d'), n); return c; })());
    // soft ring on the ground: from the hole (0–1) to the rim
    const annulus = (k, c, stops) => once(k, 256, (g, n) => { const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); stops.forEach(([s, a]) => r.addColorStop(s, `rgba(${c},${a})`)); g.fillStyle = r; g.fillRect(0, 0, n, n); });
    const near = (e, p, r) => Object.values(U).filter(v => v.side !== U[e.u]?.side && at[v.id] && !at[v.id].dead && Math.hypot(at[v.id][0] - p[0], at[v.id][1] - p[1]) < r);
    // one frame of a picture cut into cs × rs
    const cell = (g, im, cs, rs, i, p, S, a, rot = 0) => { const w = im.width / cs, h = im.height / rs, k = i % (cs * rs); g.save(); g.globalAlpha = clamp(a); g.translate(p.x, p.y); g.rotate(rot); g.drawImage(im, k % cs * w, Math.floor(k / cs) * h, w, h, -S / 2, -S * h / w / 2, S, S * h / w); g.restore(); };
    const axis = e => { const vx = e.q[0] - e.p[0], vy = e.q[1] - e.p[1], L = Math.hypot(vx, vy) || 1, ux = vx / L, uy = vy / L; return { L, ux, uy, O: (d, w, h = 0) => G(e.p[0] + ux * d - uy * w, e.p[1] + uy * d + ux * w, h), way: Math.atan2(uy, ux) }; };
    const steel = (a, b) => { const g = top.createLinearGradient(a.x, a.y, b.x, b.y + .01); g.addColorStop(0, '#d0700f'); g.addColorStop(.35, '#ffb02a'); g.addColorStop(.75, '#ffdc62'); g.addColorStop(1, '#fff3b0'); return g; };

    // a missile on a bent path with a ribbon behind it; bend: how far out it swings (hexes), sides alternate
    const missile = (e, q, bend, w, cols, back, im, size, spin) => {
      const a = e.p, b = xyOf(e.to), vx = b[0] - a[0], vy = b[1] - a[1], L = Math.hypot(vx, vy) || 1, o = bend * (((e.s * 1.37) % 2) - 1) * Math.min(1, L / 3);
      const pos = s => { const m = Math.sin(Math.PI * s); return G(a[0] + vx * s - vy / L * o * m, a[1] + vy * s + vx / L * o * m, .55 + .25 * m); }, n = 10, pts = [];
      for (let i = 0; i <= n; i++) { const s = q - back / L * i / n; if (s < 0) break; pts.push(pos(s)); }
      const p = pts[0], S = p.scale * dx; if (pts.length > 1) add(top, () => { top.lineCap = 'round'; for (let i = pts.length - 1; i > 0; i--) cols.forEach(([c, k, al]) => { top.globalAlpha = al * (1 - i / (n + 1)); top.strokeStyle = c; top.lineWidth = S * w * k; path(top, [pts[i], pts[i - 1]]); top.stroke(); }); top.globalAlpha = 1; });
      if (!im) { spot(top, p, cols[0][0], S * size * .6); return; }
      const z = pts[1] || pos(Math.min(1, q + .05)), way = pts[1] ? Math.atan2(p.y - z.y, p.x - z.x) : Math.atan2(z.y - p.y, z.x - p.x); spot(top, p, cols[0][0], S * size * .8, .55); put(top, im, p, S * size, 1, way + spin);
    };

    /* One half of Gwen's giant shears, cut out of the texture of the client's model: blade down, triangular handle up. 240 × 640, screw at (120, 200) */
    const half = (im, pink) => once(pink ? 'shearP' : 'shearB', 640, (g, n) => {
      const k = im.width / 900, poly = (P, f) => { g.beginPath(); P.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); f(); }, trim = (w, c) => { g.lineJoin = 'round'; g.lineWidth = w; g.strokeStyle = c; g.stroke(); };
      const piece = (P, sx, sy, sw, sh, x, y, w, h) => poly(P, () => { g.save(); g.clip(); g.drawImage(im, sx * k, sy * k, sw * k, sh * k, x, y, w, h); g.restore(); trim(9, '#6b3f1c'); trim(5, '#f0bd55'); });
      g.save(); if (pink) { g.translate(240, 0); g.scale(-1, 1); }
      piece([[88, 170], [146, 170], [156, 250], [140, 440], [122, 630], [104, 470], [92, 300]], ...(pink ? [470, 270, 60, 560] : [8, 80, 74, 780]), 86, 165, 74, 470); // blade
      piece([[112, 206], [152, 206], [190, 150], [150, 140]], 560, 250, 160, 200, 100, 130, 100, 84); // golden neck
      g.beginPath(); [[[150, 6], [236, 150], [128, 158]], [[158, 56], [204, 132], [148, 136]]].forEach(T => { T.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); });
      g.save(); g.clip('evenodd'); g.drawImage(im, 100 * k, 560 * k, 390 * k, 310 * k, 122, 2, 118, 160); if (pink) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(214,40,120,.55)'; g.fillRect(0, 0, 240, 170); } g.restore(); trim(8, '#6b3f1c'); trim(4, '#f0bd55');
      [[150, 8], [234, 150]].forEach(([x, y]) => { g.save(); g.beginPath(); g.arc(x, y, 15, 0, TAU); g.clip(); g.drawImage(im, 170 * k, 345 * k, 118 * k, 140 * k, x - 16, y - 16, 32, 32); g.restore(); }); // bobbles
      g.restore();
    });

    return {
      // time runs back: a cyan globe with chevrons closes around him, then a navy ring with a bright core
      ekko: { heal: { d: () => .55, f: (e, q, t) => {
        const c = e.u != null && at[e.u] ? xyOf(e.u) : e.p; if (!c) return; const p = G(...c, .55), S = p.scale * dx, a = clamp((.55 - t) * 6), ch = P('chevron'), o = P('orbit', '#1c2a8c');
        if (t < .28) { const r = S * .5 * (.5 + .5 * ease(clamp(t / .1))); top.globalAlpha = clamp((.28 - t) * 9); const g = top.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); g.addColorStop(0, '#7dfbff'); g.addColorStop(.8, '#19e6ee'); g.addColorStop(1, '#0fb8d6'); top.fillStyle = g; top.beginPath(); top.arc(p.x, p.y, r, 0, TAU); top.fill(); top.globalAlpha = 1; if (ch) put(top, ch, p, r * 1.7, clamp((.28 - t) * 9), t * 3); }
        else { if (o) put(top, o, p, S * (.62 + .3 * (t - .28)), a); spot(top, p, '#7dd8ff', S * .3, a); spot(top, p, '#ffffff', S * .14, a); } } } },
      // giant shears stand over the row, handles up and wide open; the blades sweep in along the ground and meet in the middle
      gwen: { scissors: { d: e => e.d + .4, f: (e, q, t) => {
        const im = P('shears'), y = e.p[1], mid = (e.p[0] + e.q[0]) / 2, s = clamp(t / e.d), shut = Math.pow(clamp((s - .55) / .45), 2.2), a = clamp(t * 6) * clamp((e.d + .4 - t) * 4), LEN = 3.7, open = 1.22 * (1 - shut) + .03, g0 = G(mid, y, 0), up = Math.min((g0.y - G(mid, y, 3).y) / 3, (g0.y - top.canvas.height * .02) / 5.5), w = g0.scale * dx, top0 = LEN * Math.cos(open) + .1 + (1 - ease(clamp(t * 5))) * 1.5;
        const row = [G(e.p[0], y - .32), G(e.q[0], y - .32), G(e.q[0], y + .32), G(e.p[0], y + .32)]; fill(low, row, '#8a5cff', a * .28); add(low, () => fill(low, row, '#ff9ad8', a * .3 * (.5 + shut)));
        if (im) { const pv = G(mid, y, 0), py = pv.y - top0 * up, k = LEN / 430; [1, 0].forEach(pink => { top.save(); top.globalAlpha = a; top.translate(pv.x, py); top.scale(w, up); top.rotate(pink ? -open : open); top.scale(k, k); top.drawImage(half(im, !!pink), -120, -200); top.restore(); }); const gem = P('gem'); if (gem) put(top, gem, { x: pv.x, y: py, scale: g0.scale }, w * .75, a); }
        if (s >= .97) { const b = clamp((t - e.d * .97) / .4), cut = P('snip', '#fff2ff'), st = P('starlet'), c = G(mid, y, .15); if (cut) add(top, () => { top.save(); top.globalAlpha = clamp(1 - b); top.drawImage(cut, row[0].x, c.y - w * .3, row[1].x - row[0].x, w * .6 * (1 - b * .6)); top.restore(); });
          if (st) for (let i = 0; i < 7; i++) { const p = G(e.p[0] + (e.q[0] - e.p[0]) * (i + .5) / 7, y, .4 + b * .5 * (1 + i % 3)); put(top, st, p, p.scale * dx * (.35 + .3 * b), a * (1 - b), i + b * 2); } } } } },
      // fox-fires: silver-pink flames edged in orange that fan out and draw wavy pink ribbons
      ahri: { shot: { d: e => e.d, f: (e, q) => missile(e, q, e.ba ? .15 : 1.1, .1, [['#ff5fa2', 1.5, .55], ['#ffd6ea', .55, .85]], e.ba ? .8 : 1.7, P('flame'), e.ba ? .34 : .44, Math.PI / 2) } },
      // thirty small golden sigils on thin curving threads
      mel: { shot: { d: e => e.d, f: (e, q) => missile(e, q, e.ba ? .1 : 1.5, .05, [['#ffb347', 1.4, .4], ['#ffe2a0', .5, .7]], e.ba ? .7 : 2.2, P('sigil'), .3, Math.PI / 2) } },
      // the ground lights up as an LED floor inside a ring of sound: yellow spikes outside, teal inside
      braum: { ring: { d: () => .75, f: (e, q, t) => {
        const r = e.r * 1.2 * (.35 + .65 * ease(clamp(t / .22))), a = clamp((.75 - t) / .3), im = P('ring', null, true);
        const led = once('led', 512, (g, n) => { for (let i = 0; i < 34; i++) for (let j = 0; j < 34; j++) { const X = (i + .5) * n / 34, Y = (j + .5) * n / 34, d = Math.hypot(X - n / 2, Y - n / 2) / (n / 2); if (d > .97) continue; const y = clamp((.42 - d) * 5 + ((i * 7 + j * 13) % 5) * .12); g.fillStyle = `rgba(${Math.round(20 + 230 * y)},${Math.round(196 + 30 * y)},${Math.round(160 - 120 * y)},.9)`; g.fillRect(X - 4.6, Y - 4.6, 9.2, 9.2); } });
        lay(annulus('dark', '10,40,40', [[0, .5], [.9, .55], [1, 0]]), ...e.p, r, a);
        if (im) { lay(im, ...e.p, r * 1.2, a); add(low, () => lay(im, ...e.p, r * 1.2, a * .8)); } lay(led, ...e.p, r * .84, a * .95); } } },

      // the record turns on the ground for three seconds; every beat stars burst on whoever stands in it
      draven: { zone: { d: e => e.d, f: (e, q, t) => {
        const a = Math.min(1, t * 7) * clamp((e.d - t) * 4), r = e.r * .98, im = P('spin'), s = P('star'); lay(annulus('disc', '14,34,34', [[0, .3], [.45, .62], [.8, .66], [.95, 0], [1, 0]]), ...e.p, r, a);
        if (im) { lay(im, ...e.p, r * 1.16, a, t * 5.5); add(low, () => lay(im, ...e.p, r * 1.16, a * .55, t * 5.5)); }
        const b = t % .5; if (s && b < .3) near(e, e.p, e.r + .1).forEach((v, i) => { const p = G(...xyOf(v.id), .45); put(top, s, p, p.scale * dx * (.55 + 1.5 * ease(b / .3)), a * clamp((.3 - b) * 6), i * 1.3 + Math.floor(t * 2)); }); } } },

      // a black lane between glowing orange rails opens in front of him; four golden talons rise at its far end and rake everything back
      mordekaiser: { claw: { d: () => 1.15, f: (e, q, t) => {
        const { L, O } = axis(e), len = Math.min(L, 5.2), W = e.w, open = ease(clamp(t / .22)), a = clamp((1.15 - t) / .25), lane = (w, d0 = -.35, d1 = len) => [O(d0 + .45, -w), O(d1 - .45, -w), O(d1, -w + .45), O(d1, w - .45), O(d1 - .45, w), O(d0 + .45, w), O(d0, w - .45), O(d0, -w + .45)];
        fill(low, lane(W * 1.06), `rgba(8,5,4,${.25 + .7 * open})`, a);
        const rail = (w, c, k) => { path(low, lane(w)); low.closePath(); low.lineJoin = 'round'; low.lineWidth = k * O(len / 2, 0).scale * dx; low.strokeStyle = c; low.globalAlpha = a * open; low.stroke(); low.globalAlpha = 1; };
        rail(W * 1.06, '#5a2608', .13); rail(W * 1.06, '#ff8a1e', .055); rail(W * .86, '#a8560f', .03); add(low, () => { rail(W * 1.06, 'rgba(255,110,20,.4)', .22); });
        const up = ease(clamp((t - .18) / .16)), drag = ease(clamp((t - .42) / .5)), D = len - .55 - (len - 1) * drag; if (up <= 0) return;
        const sw = P('swipe'); if (drag > .03 && drag < 1) add(low, () => [-.92, -.31, .31, .92].forEach(k => { const B = [O(D, k * W - .13), O(Math.min(len, D + 2.4), k * W - .05), O(Math.min(len, D + 2.4), k * W + .05), O(D, k * W + .13)], g = low.createLinearGradient(B[0].x, B[0].y, B[1].x, B[1].y); g.addColorStop(0, 'rgba(255,170,40,.95)'); g.addColorStop(.35, 'rgba(255,60,10,.8)'); g.addColorStop(1, 'rgba(180,0,0,0)'); fill(low, B, g, a); }));
        [-.92, -.31, .31, .92].map(k => ({ k, z: O(D, k * W).y })).sort((m, n) => m.z - n.z).forEach(({ k }) => { // each talon: a broad plate that bends over and ends in a point, lit on one side
          const w = k * W, lean = ease(clamp(drag * 2.2)), S = [[1.25, 0, .3], [1.05, .5 * up, .3], [.62 - lean * .1, (.95 - lean * .2) * up, .25], [.12 - lean * .3, (1.4 - lean * .75) * up, .17], [-.25 - lean * .55, (2.1 - lean * 1.95) * up, 0]], n = S.length, l = S.map(([d, h, b]) => O(D + d, w - b, h)), r = S.map(([d, h, b]) => O(D + d, w + b, h)), m = S.map(([d, h]) => O(D + d, w, h + .06));
          top.globalAlpha = a; for (let i = 0; i < n - 1; i++) [[l, 0], [r, .28]].forEach(([E, dark]) => { path(top, [E[i], E[i + 1], m[i + 1], m[i]]); top.closePath(); top.fillStyle = steel(m[0], m[n - 1]); top.fill(); if (dark) { top.fillStyle = `rgba(120,40,0,${dark})`; top.fill(); } });
          path(top, [...l, ...r.slice(0, -1).reverse()]); top.closePath(); top.lineWidth = 1.6; top.lineJoin = 'round'; top.strokeStyle = '#7a3206'; top.stroke(); top.globalAlpha = 1; });
        add(top, () => { for (let i = 0; i < 10; i++) { const u = (t * 1.6 + i * .137) % 1, p = O(D + (i * .37) % 1.6, ((i * .71) % 2 - 1) * W, .1 + u * 1.1); spot(top, p, '#ff8a2e', p.scale * dx * .06, a * (1 - u)); } }); } } },

      // a pink catwalk with golden kerbs; white spikes and notes shoot along it
      aurora: { line: { d: () => .8, f: (e, q, t) => {
        const { L, O } = axis(e), W = Math.max(.72, e.w * 1.3), s = L * ease(clamp(t / .16)), a = clamp((.8 - t) / .35), dots = P('dots'), n = P('notes'), B = [O(0, -W), O(s, -W), O(s, W), O(0, W)], g = low.createLinearGradient(B[0].x, B[0].y, B[3].x, B[3].y); g.addColorStop(0, '#ff9ccb'); g.addColorStop(.5, '#e8a8e0'); g.addColorStop(1, '#ff9ccb');
        fill(low, B, g, a * .72); if (dots) { low.save(); path(low, B); low.closePath(); low.clip(); for (let d = .6; d < s; d += W * 1.9) lay(dots, ...pt(e, d), W * .95, a * .3); low.restore(); }
        [-1, 1].forEach(m => { fill(low, [O(0, m * W), O(s, m * W), O(s, m * (W - .17)), O(0, m * (W - .17))], '#ffd884', a); fill(low, [O(0, m * (W - .3)), O(s, m * (W - .3)), O(s, m * (W - .36)), O(0, m * (W - .36))], '#fff0f6', a * .75); });
        add(low, () => { for (let i = 0; i < 9; i++) { const d = ((i * .618) % 1) * L * .55 + t * 13 - 1, w = ((i * .37) % 1 - .5) * W * 1.35; if (d < 0 || d > s) continue; fill(low, [O(d + 1, w), O(d, w - .1), O(d, w + .1)], '#ffffff', a * .9); } });
        if (n) for (let i = 0; i < 5; i++) { const d = i * 1.1 + t * 5; if (d < s) { const p = O(d, (i % 2 ? .4 : -.4) * W, .5); cell(top, n, 3, 3, i % 3, p, p.scale * dx * .32, a); } } } } },

      // the mask of the X is burnt into the ground: rose first, then teal and violet, a rose flash on the strike, and it goes out dark
      pyke: { cross: { d: () => .95, start: (e, list) => { if (list.some(o => o.kind === 'cross' && o.u === e.u && o !== e && e.t0 - o.t0 < .3)) e.life = 0; }, f: (e, q, t) => {
        const r = 1.95, im = P('cross'), rose = P('crossGrey', '#ff2a78'), dark = P('crossGrey', '#1a0e30'), glow = P('crossGlow', '#ff2a6a'), s = r * (.72 + .28 * ease(clamp(t / .2)));
        if (glow && t < .3) add(low, () => lay(glow, ...e.p, s * 1.05, 1 - t / .3));
        if (dark) lay(dark, ...e.p, s * 1.04, clamp(t * 10) * clamp((.95 - t) * 4)); if (im) { const a = clamp(t * 8 - .4) * clamp((.8 - t) * 5); lay(im, ...e.p, s, a); add(low, () => lay(im, ...e.p, s, a * .7)); }
        if (rose && t > .42) { const a = clamp((.72 - t) * 5) * clamp((t - .42) * 14); add(low, () => lay(rose, ...e.p, s * 1.12, a)); } } } },

      // the demon's violet circle stays under him; casting again raises the jagged golden floor
      swain: { zone: { d: e => e.d, f: (e, q, t) => { const p = e.on ? xyOf(e.on) : e.p; if (e.on && at[e.on]?.dead) return true; const a = Math.min(1, t * 3) * clamp((e.d - t) * 3), r = e.r * .92;
        lay(annulus('demon', '98,40,190', [[0, .1], [.55, .16], [.78, .5], [.92, .62], [1, 0]]), ...p, r, a);
        const w = once('swoosh', 256, (g, n) => { for (let i = 0; i < 60; i++) { const k = i / 60; g.strokeStyle = `rgba(${Math.round(120 + 130 * k)},${Math.round(40 + 10 * k)},${Math.round(230 - 80 * k)},${k * .9})`; g.lineWidth = 3 + 24 * Math.sin(Math.PI * Math.min(1, k * 1.02)); g.beginPath(); g.arc(n / 2, n / 2, n * .36, k * 2.2, k * 2.2 + .06); g.stroke(); } });
        const b = t % 1; if (b < .55) add(low, () => lay(w, ...p, r, a * clamp((.55 - b) * 4) * clamp(b * 10), b * 7)); } },
        heal: { d: () => .9, f: (e, q, t) => { const p = xyOf(e.u), im = P('outline', '#ffe08a'), a = clamp(t * 8) * clamp((.9 - t) * 3), r = 1.25 * (.6 + .4 * ease(clamp(t / .25))); if (at[e.u]?.dead) return true; lay(annulus('floor', '176,92,232', [[0, .75], [.8, .7], [.95, .35], [1, 0]]), ...p, r, a); if (im) lay(im, ...p, r * 1.05, a, .2); return base.heal.f(e, q, t); } } },

      // a thin green circle with sheets of falling and rising sales figures lying on it
      'dr-mundo': { zone: { d: e => e.d, f: (e, q, t) => { const p = e.on ? xyOf(e.on) : e.p; if (e.on && at[e.on]?.dead) return true; const a = Math.min(1, t * 4) * clamp((e.d - t) * 3), r = e.r * .88, C = circle(...p, r), S = G(...p).scale * dx; lay(annulus('trade', '30,24,60', [[0, .34], [.8, .26], [1, 0]]), ...p, r, a);
        add(low, () => { path(low, C); low.closePath(); low.lineWidth = S * .13; low.strokeStyle = 'rgba(40,255,110,.28)'; low.globalAlpha = a; low.stroke(); low.lineWidth = S * .045; low.strokeStyle = '#5dff92'; low.stroke(); low.globalAlpha = 1; });
        const im = [P('up'), P('down')]; for (let i = 0; i < 13; i++) { const g = i / 13 * TAU + (i * .37 % .25) + t * .12, k = r * (.9 + (i * .29 % .16)), z = .13 + (i % 3) * .035; sheet(p[0] + Math.cos(g) * k, p[1] + Math.sin(g) * k, z, g + i * 1.9 % .8, a * (i % 4 === 3 ? .4 : .95), i % 4 === 3 ? '#7fe0b0' : '#e6e6dc', im[i % 3 ? 0 : 1]); } } } },

      // light falls on the target, a star flashes, and the stage floor rings outward two hexes wide
      alune: { ring: { d: () => 0, f: () => true }, spot: { d: () => 1.25, f: (e, q, t) => {
        const p = G(...e.p), S = p.scale * dx, star = P('hit', '#8dfff0'), sky = G(e.p[0] + .15, e.p[1] - .6, 7);
        if (t < .5) add(top, () => { const w = S * .2 * clamp(t * 9) * clamp((.5 - t) * 6), g = top.createLinearGradient(sky.x, sky.y, p.x, p.y); g.addColorStop(0, 'rgba(255,214,110,.35)'); g.addColorStop(1, '#fffbe0'); fill(top, [{ x: sky.x - w * .8, y: sky.y }, { x: sky.x + w * .8, y: sky.y }, { x: p.x + w, y: p.y }, { x: p.x - w, y: p.y }], g, .95); });
        if (star && t > .22 && t < .52) add(top, () => put(top, star, G(...e.p, .3), S * (1 + 1.6 * ease((t - .22) / .3)), clamp((.52 - t) * 8)));
        const u = t - .38; if (u <= 0) return; const a = clamp((1.25 - t) * 2.2), r = 2.1 * (.55 + .45 * ease(clamp(u / .25)));
        lay(once('stage', 512, (g, n) => { const c = n / 2; g.fillStyle = 'rgba(96,128,160,.55)'; g.beginPath(); g.arc(c, c, c * .8, 0, TAU); g.fill(); [[.78, 26, 'rgba(120,160,200,.9)'], [.6, 8, 'rgba(230,245,255,.8)'], [.42, 5, 'rgba(210,240,255,.6)']].forEach(([k, w, s]) => { g.strokeStyle = s; g.lineWidth = w; g.beginPath(); g.arc(c, c, c * k, 0, TAU); g.stroke(); }); }), ...e.p, r * .8, clamp(1 - u * 3.2));
        const ring = once('rim', 512, (g, n) => { const c = n / 2; g.translate(c, c); g.strokeStyle = '#35e0dc'; g.lineWidth = 15; g.beginPath(); g.arc(0, 0, c * .88, 0, TAU); g.stroke(); g.fillStyle = '#5ff0f4'; for (let i = 0; i < 30; i++) { g.rotate(TAU / 30); g.beginPath(); g.moveTo(c * .89, -13); g.lineTo(c * (.93 + (i * 7 % 5) * .014), 0); g.lineTo(c * .89, 13); g.fill(); } g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath(); g.arc(c, c, c * .62, 0, TAU); g.clip(); g.fillStyle = 'rgba(60,230,220,.55)'; for (let y = 0; y < n; y += 15) g.fillRect(0, y, n, 6); });
        lay(annulus('teal', '20,120,130', [[0, .3], [.85, .22], [.95, 0], [1, 0]]), ...e.p, r, a); lay(ring, ...e.p, r, a); add(low, () => lay(ring, ...e.p, r, a * .6)); } } },

      // a sunset-coloured crescent sweeps down the line and sheds slivers of neon
      garen: { line: { d: () => .7, f: (e, q, t) => {
        const { L, ux, uy, O, way } = axis(e), im = P('head', '#ffc814'), hot = P('head', '#ff8a1e'), bits = P('bits', '#4ae0ff'), rose = P('bits', '#ff5ad0'), d = .4 + Math.min(L, 8) * q, a = clamp((1 - q) * 3) * clamp(q * 12), r = 1.35;
        if (hot) lay(hot, e.p[0] + ux * (d - .45), e.p[1] + uy * (d - .45), r * 1.02, a * .75, way + Math.PI / 2); if (im) { lay(im, e.p[0] + ux * d, e.p[1] + uy * d, r, a, way + Math.PI / 2); add(low, () => lay(im, e.p[0] + ux * d, e.p[1] + uy * d, r, a * .8, way + Math.PI / 2)); }
        if (bits && rose) add(top, () => { const v = O(d + 1, 0), z = O(d, 0), turn = Math.atan2(v.y - z.y, v.x - z.x) + Math.PI / 2; for (let i = 0; i < 14; i++) { const b = d - .5 - (i * .31 % 2.4); if (b < 0) continue; const p = O(b, ((i * .71) % 2 - 1) * 1.05, .15 + (i % 4) * .12); cell(top, i % 3 ? bits : rose, 2, 2, 1 + i % 3, p, p.scale * dx * .26, a * .9, turn); } }); } } },
    };
    function pt(e, d) { const { ux, uy } = axis(e); return [e.p[0] + ux * d, e.p[1] + uy * d]; }
    function sheet(cx, cy, z, rot, a, c, im) { const o = G(cx, cy), u = G(cx + 1, cy), v = G(cx, cy + 1); low.save(); low.globalAlpha = a; low.transform(u.x - o.x, u.y - o.y, v.x - o.x, v.y - o.y, o.x, o.y); low.rotate(rot); low.fillStyle = c; low.fillRect(-z * 1.25, -z, z * 2.5, z * 2); if (im) low.drawImage(im, -z * 1.05, -z * .85, z * 2.1, z * 1.7); low.restore(); }
  };
  TL.abilityScenes.ART = Object.values(T);
})(window.TL);
