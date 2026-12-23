/* TFT Lab — abilities that take over the whole arena, built from the pictures Set 19 publishes for them:
   Janna's Heaven's Gale (clouds, hills, notes and dragons circling the arena), Vladimir's chandelier over the blue ornament, Zeri's lasers after midnight,
   and the cards a 3-star Twisted Fate deals across the board. The shapes are read off recordings of the game, since its meshes are not published.
   Every scene hands triangles to the painter of js/vfx.js: V.put(material, vertices, low). Lengths are hexes; W turns them into game units. */
'use strict';
(function (TL) {
  const SRC = 'https://explore.communitydragon.org/tft/19.1.0/tft/plugins/gamefeatures/set_19/content/champions/', TAU = Math.PI * 2, clamp = x => Math.max(0, Math.min(1, x));
  const pic = p => SRC + p.replace('/', '/vfx/textures/') + '.png', PLAIN = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGP4DwQACfsD/fteaysAAAAASUVORK5CYII=';
  const mat = (tex, add = false, clamp = false) => ({ tex, mult: null, worn: null, ramp: null, pal: null, clamp, mClamp: false, mix: [0, 0, 0, 1], wIn: .1, wOut: .1, wide: 2, add });
  const M = {
    plain: mat(PLAIN), cloud: mat(pic('janna/t_janna19_aoe_clouds_swirl_thick01')), thin: mat(pic('janna/t_janna19_aoe_clouds_swirl_thin01')), hill: mat(pic('janna/t_janna19_aoe_mountains_swirl01')), notes: mat(pic('janna/t_janna19_aoe_musicnotes_swirl01')), notes2: mat(pic('janna/t_janna19_aoe_musicnotes_swirl02')),
    wind: mat(pic('janna/t_janna19_tornado_cloudribbon_wide')), dragon: mat(pic('janna/t_janna19_aoe_dragon'), false, true),
    scroll: mat(pic('vladimir/t_vladboard2'), false, true), gold: mat(pic('vladimir/t_chandeliertile')), rose: mat(pic('vladimir/t_vlad_rose'), false, true),
    beam: mat(pic('zeri/t_zeri_skin28_w_beamgrad')), bolt: mat(pic('zeri/t_zeri_skin28_trail_frighnight'), true), glow: mat(pic('zeri/t_zerigroundglow'), true), flash: mat(pic('zeri/t_zeri_fright_night_flash_mult2'), true, true),
    card: mat(pic('twisted_fate/t_twistedfate_base_z_cardbacktxt'), false, true),
  };
  // picture whose shape is its brightness, on black: shown as light
  ['wind'].forEach(k => { M[k].add = true; });
  const v = (o, p, u, w, c) => o.push(p[0], p[1], p[2], u, w, 0, 0, c[0], c[1], c[2], c[3], 0, 0, 0, 0);
  const quad = (o, a, b, c, d, [u0, v0, u1, v1], t) => { v(o, a, u0, v0, t); v(o, b, u1, v0, t); v(o, c, u1, v1, t); v(o, a, u0, v0, t); v(o, c, u1, v1, t); v(o, d, u0, v1, t); };
  const MID = [3.25, 2.6]; // middle of the board

  // a band around the arena: from radius r0 at height h0 to r1 at h1, the picture n times around, moved along by `run`
  function ring(W, r0, h0, r1, h1, n, run, tint, wob = 0) {
    const o = [], N = 60, at = (g, r, h) => W(MID[0] + Math.cos(g) * r, MID[1] + Math.sin(g) * r * .82, (h + wob * Math.sin(g * 3 + run * 9)) * (Math.sin(g) > 0 ? 1 - .85 * Math.sin(g) : 1)); // it lies down on the near side, so that the board stays in sight
    for (let i = 0; i < N; i++) { const a = i / N * TAU, b = (i + 1) / N * TAU, ua = i / N * n + run, ub = (i + 1) / N * n + run; quad(o, at(a, r1, h1), at(b, r1, h1), at(b, r0, h0), at(a, r0, h0), [ua, 0, ub, 1], tint); } return o;
  }
  const disc = (W, r, tint, edge) => { const o = [], N = 40, at = (g, k) => W(MID[0] + Math.cos(g) * k, MID[1] + Math.sin(g) * k * .82, .01), z = [...tint.slice(0, 3), 0]; for (let i = 0; i < N; i++) { const a = i / N * TAU, b = (i + 1) / N * TAU; v(o, W(...MID, .01), .5, .5, tint); v(o, at(a, r), .5, .5, tint); v(o, at(b, r), .5, .5, tint); const p = [at(a, r), at(b, r), at(b, edge), at(a, edge)]; [[0, tint], [1, tint], [2, z], [0, tint], [2, z], [3, z]].forEach(([k, c]) => v(o, p[k], .5, .5, c)); } return o; };

  const SCENE = {
    // Heaven's Gale: the arena darkens, the clouds close around it and keep turning
    gale(V, W, t, d) {
      const a = clamp(t / .8) * clamp(d - t), s = 1.35 - .35 * clamp(t / 1.2); V.put(M.plain, disc(W, 4.6, [.05, .02, .07, .82 * a], 5.6), true);
      V.put(M.wind, ring(W, 4.5 * s, .1, 6.4 * s, 1.9, 2, t * .05, [.25, .62, .5, .8 * a], .1)); V.put(M.cloud, ring(W, 4.7 * s, -.2, 6.6 * s, 2.3, 3, t * .035, [1, 1, 1, a])); V.put(M.wind, ring(W, 4.9 * s, .5, 6.9 * s, 2.7, 3, t * .09 + .4, [.75, .62, .3, .55 * a], .15));
      V.put(M.hill, ring(W, 4.5 * s, 0, 5.5 * s, 1.3, 2, -t * .02, [1, 1, 1, a])); V.put(M.thin, ring(W, 4.3 * s, .3, 5.2 * s, 1.6, 2, t * .07, [1, 1, 1, a])); V.put(M.notes, ring(W, 4.2 * s, .5, 4.8 * s, 1.7, 2, t * .11, [1, 1, 1, a])); V.put(M.notes2, ring(W, 4.4 * s, 1.2, 5 * s, 2, 2, t * .08, [1, 1, 1, a]));
      const o = []; for (let i = 0; i < 2; i++) { const g0 = -t * .7 + i * Math.PI, N = 10, L = 1.15, at = (g, r, h) => W(MID[0] + Math.cos(g) * r * s, MID[1] + Math.sin(g) * r * .82 * s, h); for (let j = 0; j < N; j++) { const p = g0 + L * (j / N), q = g0 + L * ((j + 1) / N), h = x => 1.1 + .25 * Math.sin(x * 5 + t * 3); quad(o, at(p, 5.9, h(p) + .9), at(q, 5.9, h(q) + .9), at(q, 4.7, h(q)), at(p, 4.7, h(p)), [1 - j / N, 0, 1 - (j + 1) / N, 1], [1, 1, 1, a]); } } V.put(M.dragon, o);
    },
    // the chandelier: blue ornament on the darkened board, the gold frame comes down on the middle of the enemies and breaks
    chandelier(V, W, t, d, e) {
      const fall = clamp(t / d), after = Math.max(0, t - d), a = clamp(t / .25) * clamp((d + 1.3 - t) / .5), [cx, cy] = e.p; V.put(M.plain, disc(W, 4.4, [.1, .05, .14, .72 * a], 5.4), true);
      const o = [], R = 4.1 * clamp(.55 + t * 1.6); [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([x, y]) => { const p = (i, j) => W(MID[0] + x * i, MID[1] + y * j * .82, .02); quad(o, p(0, R), p(R, R), p(R, 0), p(0, 0), [1, 1, 0, 1], [1, 1, 1, a]); o.splice(-90, 90); [[0, 0, 1, 1], [R, 0, 0, 1], [R, R, 0, 0], [0, 0, 1, 1], [R, R, 0, 0], [0, R, 1, 0]].forEach(([i, j, u, w]) => v(o, p(i, j), u, w, [1.25, 1.25, 1.25, a])); }); V.put(M.scroll, o, true);
      const H = 7 * (1 - fall * fall), g = [], turn = t * .5, burst = after * 3.2, k = clamp((d + 1.1 - t) / .4);
      const plate = (r, h, tall, n, wide) => { for (let i = 0; i < n; i++) { const c = i / n * TAU + turn, out = r + burst * (.6 + .4 * ((i * 7) % 3)), up = h + H + Math.max(0, burst * (1.1 - after * 2.4) * .8), cen = [cx + Math.cos(c) * (out - r), cy + Math.sin(c) * (out - r)], S = 5; for (let j = 0; j < S; j++) { const A = c + (j / S - .5) * wide, B = c + ((j + 1) / S - .5) * wide, at = (x, z, m) => W(cen[0] + Math.cos(x) * r * m, cen[1] + Math.sin(x) * r * m, Math.max(.02, up + z)), lit = .72 + .4 * Math.max(0, Math.sin(A + .6)); quad(g, at(A, tall, 1.06), at(B, tall, 1.06), at(B, 0, .94), at(A, 0, .94), [j / S, 0, (j + 1) / S, 1], [lit, lit * .96, lit * .82, k]); } } };
      plate(1.75, .25, .85, 6, .8); plate(1.05, 1.15, .6, 5, .95); plate(.5, 1.9, .5, 4, 1.2); V.put(M.gold, g.length ? g : []);
      if (!after) { const r = []; quad(r, W(cx - .6, cy + .6, 1.5 + H), W(cx + .6, cy + .6, 1.5 + H), W(cx + .6, cy - .6, 1.5 + H), W(cx - .6, cy - .6, 1.5 + H), [0, 0, 1, 1], [1, .86, .35, k]); V.put(M.rose, r); }
    },
    // one laser: from Zeri's place through the target to the edge of the arena, a pale core in violet and yellow lightning
    laser(V, W, t, d, e) {
      const q = t / d, dx = e.q[0] - e.p[0], dy = e.q[1] - e.p[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, L = 9.5 * clamp(q * 5), a = clamp((1 - q) * 2.2), wide = .34 * (1 - q * .7), at = (s, w, h = .4) => W(e.p[0] + ux * s - uy * w, e.p[1] + uy * s + ux * w, h);
      const strip = (w, u0, u1, tint, taper) => { const o = [], N = 8; for (let i = 0; i < N; i++) { const s = i / N, z = (i + 1) / N, f = x => w * (taper ? .25 + .75 * Math.sin(Math.min(1, x * 1.15) * Math.PI * .62) : 1); [[s, 1, 0], [z, 1, 0], [z, -1, 1], [s, 1, 0], [z, -1, 1], [s, -1, 1]].forEach(([x, k, vv]) => v(o, at(x * L, k * f(x)), u0 + (u1 - u0) * x, vv, tint)); } return o; };
      V.put(M.glow, strip(1.1, 0, 1, [.26, .1, .6, .6 * a])); V.put(M.plain, strip(wide, 0, 1, [1, .96, .8, a], true)); V.put(M.bolt, strip(.62, -t * 5, 3 - t * 5, [.9, .62, .05, .8 * a])); V.put(M.bolt, strip(.95, t * 3 + .3, 2.2 + t * 3 + .3, [.4, .15, .9, .6 * a]));
      const s = 1.25 * (1 - q * .5), o = [], up = (x, y, h) => W(x, y - h * .45, h * .9), E = [e.p[0] + ux * L, e.p[1] + uy * L]; [[e.p, .8], [e.q, 1], [E, 1.3]].forEach(([p, k]) => quad(o, up(p[0] - s * k, p[1], .4 + s * k), up(p[0] + s * k, p[1], .4 + s * k), up(p[0] + s * k, p[1], .4 - s * k), up(p[0] - s * k, p[1], .4 - s * k), [0, 0, 1, 1], [1, .9, .3, a])); V.put(M.flash, o);
    },
    // a won game of cards: runs of cards leap across the arena and leave every card standing where it was
    cards(V, W, t, d, e) {
      const a = clamp((d - t) / .6), all = [], T = [[1.75, .5, 1.05], [1.5, 1.05, .32], [1.15, 1.15, 1.3]];
      for (let r = 0; r < 6; r++) { const g = r / 6 * TAU + .4, gx = Math.cos(g), gy = Math.sin(g) * .82, n = Math.min(74, Math.floor((t - r * .12) * 62)), hop = 2.1 + (r % 3) * .45, top = 2.2 + (r % 2) * .7; for (let i = 0; i < n; i++) { const s = i * .085, k = (s % hop) / hop, m = Math.floor(s / hop), h = top * Math.pow(.78, m) * 4 * k * (1 - k); all.push([e.p[0] + gx * s, e.p[1] + gy * s, h, T[r % 3], .82 + .18 * (i % 2)]); } }
      all.sort((x, y) => y[1] - x[1] || x[2] - y[2]); const o = []; for (const [x, y, h, c, l] of all) { const b = (u, z) => W(x + u, y - z * .12, h + z); quad(o, b(-.42, 1.15), b(.42, 1.15), b(.42, 0), b(-.42, 0), [.235, .11, .765, .89], [c[0] * l, c[1] * l, c[2] * l, a]); } V.put(M.card, o);
    },
  };
  TL.arenaCast = { SCENE, M, ART: [...new Set(Object.values(M).map(m => m.tex).filter(u => u !== PLAIN))] };
})(window.TL);
