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

  // Cards as one picture: every champion's art, the band of its cost below, a pale edge round it
  const COST = { 1: ['#2c3a4e', '#4a5a70'], 2: ['#0f4a30', '#1c7a4c'], 3: ['#122a5c', '#2450a0'], 4: ['#4c0a5e', '#a01cae'], 5: ['#8a4a08', '#e8a01e'], 7: ['#8a2a08', '#f0702a'] }, decks = {};
  const dealt = ids => {
    const L = ids.slice(0, 5), k = L.join(); if (decks[k]) return decks[k]; const D = decks[k] = { n: 1, mat: M.card }; if (!L.length) return D;
    Promise.all(L.map(id => new Promise(ok => { const im = new Image(), u = TL.img.champSplash(id); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => ok(null); u ? im.src = u : ok(null); }))).then(ims => {
      const w = 160, h = 252, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w * L.length; c.height = h;
      ims.forEach((im, i) => { const x = i * w, top = 198, [lo, hi] = COST[TL.data.champ(L[i])?.cost] || COST[1], b = g.createLinearGradient(x, top, x + w, h); b.addColorStop(0, lo); b.addColorStop(1, hi); g.fillStyle = b; g.fillRect(x, 0, w, h); if (im) { const s = Math.max(w / im.width, top / im.height), sw = w / s, sh = top / s; g.drawImage(im, (im.width - sw) * .62, 0, sw, sh, x, 0, w, top); } g.strokeStyle = '#efe6d2'; g.lineWidth = 5; g.strokeRect(x + 2.5, 2.5, w - 5, top); g.strokeStyle = hi; g.lineWidth = 3; g.strokeRect(x + 1.5, top + 1.5, w - 3, h - top - 3); });
      try { const m = mat(c.toDataURL('image/webp', .9), false, true); D.mat = m; D.n = L.length; } catch (err) { /* opened from a file: the plain card */ }
    }); return D;
  };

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
        const gr = ease(clamp((u - .1) / .35)), fa = clamp((u - .1) * 6) * clamp((1.45 - u) * 3); if (fa) { // still 3IEkkmVTv9w: thick golden scrolls sweep out from under the plates in an S, end in a curl and carry smaller curls on their sides
          const o = [], vine = (x, y, h, dir, L, w, side, up, bow = 1.5, roll = 5.6) => { const N = 34, K = 21, P = []; let g = dir + side * bow * .45, px = x, py = y; for (let i = 0; i <= N; i++) { const s = i / N, m = Math.min(1, i / K), c = Math.max(0, i - K) / (N - K); P.push([px, py, h + up * Math.sin(m * 1.9), g, w * (.12 + .88 * Math.sin(Math.PI * Math.min(1, .06 + s * .98))) * (1 - .35 * c)]); g += i < K ? -side * bow / K : side * roll / (N - K) * (.55 + .9 * c); const st = L / N * (i < K ? 1.35 : 1.05 * (1 - .72 * c)); px += Math.cos(g) * st; py += Math.sin(g) * st; }
            for (let i = 0; i < N; i++) { const [a, b, ha, ga, wa] = P[i], [c2, d2, hb, gb, wb] = P[i + 1], q = (X, Y, H, G2, z) => W(cx + X - Math.sin(G2) * z, cy + (Y + Math.cos(G2) * z) * TILT, H); [[-1, -.35, .7, .55], [-.35, .35, 1.2, 1], [.35, .75, 1.02, .8], [.75, 1, .72, .5]].forEach(([m, n, k, bl]) => quad(o, q(a, b, ha, ga, wa * m), q(c2, d2, hb, gb, wb * m), q(c2, d2, hb, gb, wb * n), q(a, b, ha, ga, wa * n), [i * .02, .1, i * .02 + .02, .3], [1.12 * k, .96 * k, .52 * k * bl, fa])); } return P; };
          for (let i = 0; i < 6; i++) { const dir = [.42, 1.35, 2.75, 3.75, 4.75, 5.75][i], sd = i % 2 ? 1 : -1, L = (4.6 + .6 * (i % 3)) * gr, P = vine(Math.cos(dir) * .8, Math.sin(dir) * .8, .25, dir, L, .2 * gr, sd, .5); [[8, -sd, 1.7], [13, sd, 1.9], [19, -sd, 1.5]].forEach(([n, z, l]) => { const q = P[n]; vine(q[0], q[1], q[2] + .02, q[3] + z * .5, l * gr, .13 * gr, z, .06, .9, 5); }); }
          V.put(M.gold, o); }
        { // the wheel of its lowest tier, thrown up on its edge and lying over the plates
          const o = [], r0 = 1.45, ti = .5, C = [1.02, .86, .5, k], at = (q, r) => W(cx + .1 + Math.cos(q) * r, cy - .1 + Math.sin(q) * r * TILT, .55 - Math.sin(q) * r * ti + .8 * Math.sin(Math.PI * clamp(u / .45))), rim = (a, b) => { for (let i = 0; i < 40; i++) { const p = i / 40 * TAU, q = (i + 1) / 40 * TAU; quad(o, at(p, b), at(q, b), at(q, a), at(p, a), [i * .1, 0, i * .1 + .1, .12], C); } };
          rim(r0 - .09, r0 + .03); rim(.62, .72); for (let i = 0; i < 10; i++) { const p = i / 10 * TAU + .2, z = .035; quad(o, at(p - z / r0, r0 - .06), at(p + z / r0, r0 - .06), at(p + z / .7, .7), at(p - z / .7, .7), [0, 0, .1, .6], C); } V.put(M.gold, o); }
        const fb = clamp((u - .2) * 5) * clamp((end - t) / .6); if (fb) { const o = [], R = 3.5 * (.6 + .4 * ease(clamp((u - .2) / .4))); [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([x, y]) => { const p = (i, j) => W(MID[0] + x * (i + 1), MID[1] + y * (j + .55) * TILT, .02), C = [1.55, 1.5, 1.35, fb]; v(o, p(0, 0), 0, 1, C); v(o, p(R, 0), 0, 0, C); v(o, p(R, R), 1, 0, C); v(o, p(0, 0), 0, 1, C); v(o, p(R, R), 1, 0, C); v(o, p(0, R), 1, 1, C); }); V.put(M.scroll, o, true); }
        if (u < 1.2) { const o = [], f = clamp((1.2 - u) * 3); for (let i = 0; i < 26; i++) { const g0 = i * 2.4, r = (1 + (i * 7 % 10) / 2.4) * ease(clamp(u / .7)), x = cx + Math.cos(g0) * r, y = cy + Math.sin(g0) * r * TILT, h = .3 + 2 * (i % 5 / 4) * Math.sin(Math.PI * clamp(u / 1.2)), z = .09 + .05 * (i % 3), c4 = i % 4, cs = Math.cos(u * 4 + i) * z, sn = Math.sin(u * 4 + i) * z; quad(o, W(x - cs, y, h + sn + z), W(x + sn, y, h + cs + z), W(x + cs, y, h - sn + z), W(x - sn, y, h - cs + z), [c4 % 2 * .5, (c4 >> 1) * .5, c4 % 2 * .5 + .5, (c4 >> 1) * .5 + .5], i % 3 ? [1, 1, .95, f] : [.85, .06, .12, f]); } V.put(M.glass, o); }
      }
      V.put(M.gold, g);
    },
    /* A won game of cards (YouTube stills zig1aS-cJXE, klw_sTia0PU, 3Qp4g6P0E3s): the champions of the shop, each a tall card with its picture over a band in the colour of its cost, leap
       across the arena one run after the other and leave every card standing where it was */
    cards(V, W, t, d, e) {
      const deck = e.deck ||= dealt(e.hand || []), n0 = deck.n, a = clamp((d - t) / .5), all = [];
      for (let r = 0; r < 9; r++) {
        const side = r % 2 ? -1 : 1, x0 = e.p[0], y0 = e.p[1] - .1 + (r % 3 - 1) * .5, vx = side * (1.25 + (r * 37 % 10) / 9), fall = 1.95 + (r % 3) * .35, from = r * .24, n = Math.min(62, Math.floor((t - from) * 46)); // the run's own speed sideways, and how high it starts
        for (let i = 0; i < n; i++) { const s = i / 26; let h = fall, v = 0, left = s; const T0 = Math.sqrt(2 * fall / 6.5); if (left < T0) h = fall - 3.25 * left * left; else { left -= T0; let up = Math.sqrt(2 * 6.5 * fall) * .86; while (left > 2 * up / 6.5) { left -= 2 * up / 6.5; up *= .86; } h = up * left - 3.25 * left * left; } const x = x0 + vx * s; if (x < -2.2 || x > 8.6) break; all.push([x, y0, Math.max(0, h), r, i]); }
      }
      all.sort((p, q) => p[1] - q[1] || p[3] - q[3] || p[4] - q[4]); const o = [];
      for (const [x, y, h, r] of all) { const b = (u, z) => W(x + u, y - z * .3, h + z), c = r % n0; quad(o, b(-.4, 1.26), b(.4, 1.26), b(.4, 0), b(-.4, 0), [(c + .004) / n0, .004, (c + .996) / n0, .996], [1, 1, 1, a]); } V.put(deck.mat, o);
    },
  };
  TL.arenaCast = { SCENE, M, ART: [...new Set(Object.values(M).map(m => m.tex).filter(u => u !== PLAIN))] };
})(window.TL);
