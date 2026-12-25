/* TFT Lab — abilities that take over the whole arena, built from the pictures Set 19 publishes for them:
   Janna's Heaven's Gale (clouds, hills, notes and dragons circling the arena), Vladimir's chandelier,   and the cards a 3-star Twisted Fate deals across the board. The shapes are read off recordings of the game, since its meshes are not published.
   Every scene hands triangles to the painter of js/vfx.js: V.put(material, vertices, low). Lengths are hexes; W turns them into game units. */
'use strict';
(function (TL) {
  const ease = x => 1 - (1 - x) * (1 - x), SRC = 'https://explore.communitydragon.org/tft/19.1.0/tft/plugins/gamefeatures/set_19/content/champions/', TAU = Math.PI * 2, clamp = x => Math.max(0, Math.min(1, x));
  const pic = p => SRC + p.replace('/', '/vfx/textures/') + '.png', PLAIN = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGP4DwQACfsD/fteaysAAAAASUVORK5CYII=';
  const mat = (tex, add = false, clamp = false) => ({ tex, mult: null, worn: null, ramp: null, pal: null, clamp, mClamp: false, mix: [0, 0, 0, 1], wIn: .1, wOut: .1, wide: 2, add });
  const M = {
    plain: mat(PLAIN), cloud: mat(pic('janna/t_janna19_aoe_clouds_swirl_thick01')), thin: mat(pic('janna/t_janna19_aoe_clouds_swirl_thin01')), hill: mat(pic('janna/t_janna19_aoe_mountains_swirl01')), notes: mat(pic('janna/t_janna19_aoe_musicnotes_swirl01')), notes2: mat(pic('janna/t_janna19_aoe_musicnotes_swirl02')),
    wind: mat(pic('janna/t_janna19_tornado_cloudribbon_wide')), dragon: mat(pic('janna/t_janna19_aoe_dragon'), false, true),
    scroll: mat(pic('vladimir/t_vladboard2'), false, true), gold: mat(pic('vladimir/t_chandeliertile')),
    ray: mat(pic('vladimir/t_petstyletwogaren_light02'), true), spike: mat(pic('vladimir/t_leesin_base_p_spikeray'), true, true), shape: mat(pic('vladimir/t_jayce_skin05_animeshapes02'), false, true), glass: mat(pic('vladimir/t_rakan_skin27_glasspieces2'), false, true),
    card: mat(pic('twisted_fate/t_twistedfate_base_z_cardbacktxt'), false, true),
  };
  // picture whose shape is its brightness, on black: shown as light
  ['wind'].forEach(k => { M[k].add = true; }); M.windO = M.wind;
  const v = (o, p, u, w, c) => o.push(p[0], p[1], p[2], u, w, 0, 0, c[0], c[1], c[2], c[3], 0, 0, 0, 0);
  const quad = (o, a, b, c, d, [u0, v0, u1, v1], t) => { v(o, a, u0, v0, t); v(o, b, u1, v0, t); v(o, c, u1, v1, t); v(o, a, u0, v0, t); v(o, c, u1, v1, t); v(o, d, u0, v1, t); };
  const MID = [3.25, 2.6]; // middle of the board

  // a band on the ground around c, from radius r0 to r1: the picture n times around, between its rows v0 (outside) and v1 (inside), moved along by `run`; arc: [start, length] of a part that fades towards its ends
  function belt(W, c, r0, r1, n, run, v0, v1, tint, h0 = 0, h1 = 0, arc) {
    const o = [], N = arc ? 26 : 64, from = arc ? arc[0] : 0, len = arc ? arc[1] : TAU, at = (g, r, h) => W(c[0] + Math.cos(g) * r, c[1] + Math.sin(g) * r * .82, h);
    for (let i = 0; i < N; i++) { const a = from + i / N * len, b = from + (i + 1) / N * len, ua = a / TAU * n + run, ub = b / TAU * n + run, k = arc ? Math.sin((i + .5) / N * Math.PI) : 1; quad(o, at(a, r1, h1), at(b, r1, h1), at(b, r0, h0), at(a, r0, h0), [ua, v0, ub, v1], k === 1 ? tint : [tint[0], tint[1], tint[2], tint[3] * k]); } return o;
  }
  const disc = (W, r, tint, edge) => { const o = [], N = 40, at = (g, k) => W(MID[0] + Math.cos(g) * k, MID[1] + Math.sin(g) * k * .82, .01), z = [...tint.slice(0, 3), 0]; for (let i = 0; i < N; i++) { const a = i / N * TAU, b = (i + 1) / N * TAU; v(o, W(...MID, .01), .5, .5, tint); v(o, at(a, r), .5, .5, tint); v(o, at(b, r), .5, .5, tint); const p = [at(a, r), at(b, r), at(b, edge), at(a, edge)]; [[0, tint], [1, tint], [2, z], [0, tint], [2, z], [3, z]].forEach(([k, c]) => v(o, p[k], .5, .5, c)); } return o; };

  const SCENE = {
    // Heaven's Gale: orange wind bursts out of Janna, two dragons rush in from the sides, then clouds and hills close into a ring around the board and the dragons keep circling it, once in 3 s
    gale(V, W, t, d, e, c) {
      const out = clamp(d - t), a = clamp((t - .3) / .35) * out, s = 1.18 - .18 * clamp((t - .3) / .5), B = (r0, r1, n, run, v0, v1, tint, h0 = 0, h1 = 0) => belt(W, MID, r0 * s, r1 * s, n, run, v0, v1, tint, h0, h1);
      if (t < 1.5) { // the wind that starts it
        const k = clamp(t / .5), f = clamp(t / .1) * clamp((1.5 - t) / .8), r = .5 + 3.6 * k * k; V.put(M.windO, belt(W, c, r * .45, r * .8, 1, t * 1.6, .08, .92, [1, .42, .22, .9 * clamp((.8 - t) / .4) * clamp(t / .1)], .1, .3)); V.put(M.wind, belt(W, c, r * .75, r * 1.12, 1, t * 1.1, .08, .92, [1, .86, .66, f * (t < .5 ? .9 : .5)], .1, .3));
      }
      if (a > 0) {
        V.put(M.cloud, B(5.5, 8.4, 1, t * .05 + .2, .28, .62, [.74, .5, .46, a])); V.put(M.cloud, B(5, 7.2, 1, t * .07 + .55, .28, .62, [.86, .6, .5, a])); V.put(M.windO, B(4.7, 6.2, 2, t * .16, .05, .95, [.8, .42, .3, .28 * a])); V.put(M.cloud, B(4.9, 6.6, 1, t * .08 + .8, .28, .62, [.95, .68, .56, a]));
        V.put(M.hill, B(4.55, 6.1, 1, t * .05 + .1, .26, .56, [1, 1, .95, a])); V.put(M.cloud, B(4.35, 5.9, 1, t * .09, .28, .62, [.97, .74, .6, a])); V.put(M.thin, B(4.3, 5.8, 1, t * .12 + .3, .15, .45, [1, 1, 1, a])); V.put(M.hill, B(5.3, 6.9, 1, t * .06 + .6, .26, .56, [.95, .95, .9, .9 * a]));
        V.put(M.notes, B(4.2, 5.2, 1, t * .16, .05, .55, [1, 1, 1, a], .4, .9)); V.put(M.notes2, B(4.5, 5.4, 1, t * .13, 0, .7, [1, 1, 1, a], .8, 1.3));
        const w = t * .33; V.put(M.wind, belt(W, MID, 2.9, 4.2, 1, w * 1.5, .08, .92, [.9, .74, .45, .16 * a], .1, .3, [w * -TAU, 2.2])); // faint wind over the board
      }
      const o = [], g0 = -(t - .25) * TAU / 3 - .5, L = 1.9, N = 16, k = clamp((t - .22) / .1) * out, R = 1 + .16 * clamp((.75 - t) / .5); if (k) { for (let i = 0; i < 2; i++) for (let j = 0; j < N; j++) { const p = g0 + i * Math.PI + L * j / N, q = g0 + i * Math.PI + L * (j + 1) / N, at = (g, r) => W(MID[0] + Math.cos(g) * r * R, MID[1] + Math.sin(g) * r * .82 * R, .6), y = x => 5.45 + .22 * Math.sin((x - g0) * 3.2 - t * 5) * ((x - g0) % Math.PI) / L; quad(o, at(p, y(p) + 1.25), at(q, y(q) + 1.25), at(q, y(q) - 1.25), at(p, y(p) - 1.25), [.81 - .63 * j / N, 0, .81 - .63 * (j + 1) / N, 1], [1.05, 1.05, 1, k]); } V.put(M.dragon, o); }
    },
    // the chandelier (video 1:41:20, still at 3-10): golden rays fall ahead of it, the tiers come down and burst; the arena turns dark violet, a yellow splash shoots out to its edges, curved golden plates stay lying in a ring, golden tendrils curl outwards and a blue ornament lies on the floor in the four corners
    chandelier(V, W, t, d, e) {
      const u = t - d, [cx, cy] = e.p, end = d + 2.3, a = clamp((t - d + .25) / .25) * clamp((end - t) / .6), TILT = .82; if (a) V.put(M.plain, disc(W, 5, [.09, .04, .16, .8 * a], 6.6), true);
      const flatAt = (x, y, g, r0, r1, w, h0, h1) => { const cs = Math.cos(g), sn = Math.sin(g), at = (r, z, h) => W(x + cs * r - sn * z, y + (sn * r + cs * z) * TILT, h); return [at(r1, -w, h1), at(r1, w, h1), at(r0, w, h0), at(r0, -w, h0)]; }; // a picture lying along a ray: its top outwards
      const H = 7.5 * Math.pow(1 - clamp(t / d), 1.15), g = [], turn = .4 + clamp(t / d) * .5, k = clamp((d + 1.7 - t) / .5) * clamp(t * 8), S = 6;
      const plate = (x, y, r, h, tall, mid, wide, lean, al = k) => { for (let j = 0; j < S; j++) { const A = mid + (j / S - .5) * wide, B = mid + ((j + 1) / S - .5) * wide, at = (q, z, m) => W(x + Math.cos(q) * r * m, y + Math.sin(q) * r * m * TILT, Math.max(.02, h + z)), lit = .8 + .35 * Math.max(0, Math.sin(A + .5)); quad(g, at(A, tall, 1 + lean), at(B, tall, 1 + lean), at(B, 0, 1), at(A, 0, 1), [j / S * .8, 0, (j + 1) / S * .8, .8], [1.1 * lit, 1.02 * lit, .72 * lit, al]); } };
      if (u < 0) { [[1.7, .2, .8, 8], [1.25, 1.1, .6, 7], [.8, 1.8, .55, 5], [.42, 2.4, .5, 4]].forEach(([r, h, tall, n]) => { for (let i = 0; i < n; i++) plate(cx, cy, r, h + H, tall, i / n * TAU + turn, TAU / n * .82, .12); });
        const o = [], ra = clamp(t / d * 1.4) * .5; for (let i = 0; i < 9; i++) { const x = cx + (i / 8 - .5) * 3.2, w = .16 + .1 * (i % 3), y = cy + ((i * 5) % 9 / 8 - .5) * 2; quad(o, W(x - w * .6, y, 8), W(x + w * .6, y, 8), W(x + w, y, 0), W(x - w, y, 0), [.05, 0, .2, 1], [1, .78, .25, ra * (.6 + .4 * Math.sin(t * 9 + i * 2))]); } V.put(M.ray, o); }
      else {
        const q = [[0, 1.75, 0, .75], [.95, 1.9, .1, .5], [1.95, 1.7, 0, .8], [2.9, 1.95, .05, .6], [3.8, 1.75, .1, .7], [4.7, 1.95, 0, .55], [5.5, 1.8, .05, .45]]; const out = ease(clamp(u / .18)); q.forEach(([m, r, h, tall], i) => { const x = cx + Math.cos(m) * r * out, y = cy + Math.sin(m) * r * out * TILT; plate(x - Math.cos(m + .5) * .75, y - Math.sin(m + .5) * .75 * TILT, .75, h + .5 * Math.sin(Math.PI * clamp(u / .3)), tall, m + .5, 1.9, [.1, -.25, .3, .05, .35, -.1, .2][i]); });
        [[.5, 2.6], [3.4, 2.9], [5.1, 3.1]].forEach(([m, r]) => plate(cx + Math.cos(m) * r * out, cy + Math.sin(m) * r * out * TILT, .4, .02, .05, m, 1.6, .9));
        if (u < .3) { const o = [], f = clamp((.3 - u) * 6); for (let i = 0; i < 16; i++) { const g0 = i / 16 * TAU + .2 * (i % 3), L = 2.5 + 3 * ((i * 7 % 5) / 4), r0 = u * 6; quad(o, ...flatAt(cx, cy, g0, .3 + r0 * .5, L + r0, .16 + .1 * (i % 2), .3, .8), [0, 0, 1, 1], [1, .82, .25, f]); } V.put(M.spike, o); }
        if (u > .06 && u < .75) { const z = ease(clamp((u - .06) / .22)), o = [], f = clamp((.75 - u) * 5), hole = clamp((u - .3) / .4) * 4; for (let i = 0; i < 13; i++) { const g0 = i / 13 * TAU + .13 * (i % 4), L = (3.6 + 1.7 * ((i * 5 % 7) / 6)) * z, c4 = i % 4; quad(o, ...flatAt(cx, cy, g0, Math.min(hole, L * .9), L + hole * .5, (.75 + .25 * (i % 3)) * (1 - hole * .14), .05, .05), [c4 % 2 * .5 + .04, (c4 >> 1) * .5 + .04, c4 % 2 * .5 + .46, (c4 >> 1) * .5 + .46], [1, .9, .36, f]); } V.put(M.shape, o, true); }
        const gr = ease(clamp((u - .1) / .35)), fa = clamp((u - .1) * 6) * clamp((1.45 - u) * 3); if (fa) { const o = []; for (let i = 0; i < 9; i++) { const g0 = i / 9 * TAU + .35, L = (3.4 + .9 * (i % 3)) * gr, m = i % 2, B = flatAt(cx, cy, g0, .9, .9 + L, 1.15 * gr, .15, 1.1 + .5 * (i % 2)); quad(o, ...B, m ? [1, 1, 0, 0] : [0, 1, 1, 0], [4.2, 2.9, .28, fa]); } V.put(M.scroll, o); }
        const fb = clamp((u - .2) * 5) * clamp((end - t) / .6); if (fb) { const o = [], R = 2.75 * (.6 + .4 * ease(clamp((u - .2) / .4))); [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([x, y]) => { const p = (i, j) => W(MID[0] + x * (i + 1.35), MID[1] + y * (j + .9) * TILT, .02), C = [1.25, 1.25, 1.25, fb]; v(o, p(0, 0), 0, 1, C); v(o, p(R, 0), 0, 0, C); v(o, p(R, R), 1, 0, C); v(o, p(0, 0), 0, 1, C); v(o, p(R, R), 1, 0, C); v(o, p(0, R), 1, 1, C); }); V.put(M.scroll, o, true); }
        if (u < 1.2) { const o = [], f = clamp((1.2 - u) * 3); for (let i = 0; i < 26; i++) { const g0 = i * 2.4, r = (1 + (i * 7 % 10) / 2.4) * ease(clamp(u / .7)), x = cx + Math.cos(g0) * r, y = cy + Math.sin(g0) * r * TILT, h = .3 + 2 * (i % 5 / 4) * Math.sin(Math.PI * clamp(u / 1.2)), z = .09 + .05 * (i % 3), c4 = i % 4, cs = Math.cos(u * 4 + i) * z, sn = Math.sin(u * 4 + i) * z; quad(o, W(x - cs, y, h + sn + z), W(x + sn, y, h + cs + z), W(x + cs, y, h - sn + z), W(x - sn, y, h - cs + z), [c4 % 2 * .5, (c4 >> 1) * .5, c4 % 2 * .5 + .5, (c4 >> 1) * .5 + .5], i % 3 ? [1, 1, .95, f] : [.85, .06, .12, f]); } V.put(M.glass, o); }
      }
      V.put(M.gold, g);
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
