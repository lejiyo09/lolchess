/* TFT Lab — the battle board seen through the in-game player camera.
   Coordinates are the game's own (CommunityDragon: map22/base.materials.bin): the board is centred on 2000,2000
   and +z points at the enemy side. Hexes are 212 apart: they fill the floor between the gold columns and the benches, which also
   fits where units stand in game screenshots. The arena geometry (.mapgeo) is not published, so the scenery is
   Riot's render of the Default Arena re-projected to that camera, with the full-size floor texture on top. Those load from
   CommunityDragon; the surroundings are from game footage (assets/arenas). Without them the board stays plain, in the same perspective. */
'use strict';
(function (TL) {
  const CD = 'https://raw.communitydragon.org/latest/game/assets/';
  const SHARP = 'assets/arenas/default-arena.webp'; // the same render enlarged four times (Real-ESRGAN); only 512×512 is published
  const OUTER = 'assets/arenas/default-outer.webp'; // what lies around the board: sky, waterfalls, forest, from game footage; already in the player's view
  const SCENE = CD + 'loadouts/tftmapskins/square_battlefield_lg_base.png', FLOOR = CD + 'maps/kitpieces/tft/textures/base/battlefield_a.png';
  const HEX = 212, ROW = HEX * Math.sqrt(3) / 2, MID = 2000;
  // Player camera: solved by matching the floor texture with a Set 19 game screenshot; units there stand in the centre of these hexes.
  const GAME = { pitch: 44.6, fov: 28.24, dist: 3840, x: 2057.6, z: 1666.5, w: 1920, h: 1080 };
  // Camera of the 512×512 render, and the ground area covered by the floor texture: solved by matching the two images.
  const RENDER = { pitch: 42.076, fov: 32.839, dist: 4285.6, x: 2012.8, z: 1420.2, w: 512, h: 512 };
  // Camera over the concert stage of the opening encounter and the carousel: solved from the round disc in the footage (radius 656).
  const STAGE = { ...GAME, pitch: 44.72, x: 1997.2, z: 1716.4 };
  const GROUND = { x0: 1044.6, x1: 2955.3, z0: 1088.8, z1: 2848.2 };
  // The whole 1920×1080 game view; phones get the part with the board and benches.
  const WIDE = { x: 0, y: 0, w: 1920, h: 1080 }, NEAR = { x: 325, y: 60, w: 1170, h: 800 };
  const FIRES = [[1036, 175, 999], [2892, 175, 995], [2971, 172, 3057], [1120, 170, 3055]];

  function project(cam, x, y, z) {
    const a = cam.pitch * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), k = cam.h / 2 / Math.tan(cam.fov * Math.PI / 360);
    const dy = y - cam.dist * s, dz = z - cam.z + cam.dist * c, depth = dz * c - dy * s;
    return { x: cam.w / 2 + k * (x - cam.x) / depth, y: cam.h / 2 - k * (dy * c + dz * s) / depth, scale: k / depth }; // scale: px per game unit
  }
  // Ground point under a screen point of the game view
  function unproject(cam, X, Y) {
    const a = cam.pitch * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), k = cam.h / 2 / Math.tan(cam.fov * Math.PI / 360), v = (cam.h / 2 - Y) / k;
    const dz = cam.dist * s * (c + v * s) / Math.max(0.05, s - v * c), depth = dz * c + cam.dist * s * s;
    return [cam.x + (X - cam.w / 2) / k * depth, cam.z + dz - cam.dist * c];
  }
  const centre = (r, c) => [MID + (c + (r & 1 ? 0.5 : 0) - 3.25) * HEX, MID + (3.5 - r) * ROW]; // row 0 is the enemy's back row
  // Homography through four point pairs, as a CSS matrix3d (transform-origin 0 0)
  function matrix(from, to) {
    const m = []; from.forEach(([x, y], i) => { const [u, v] = to[i]; m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); });
    for (let i = 0; i < 8; i++) {
      let p = i; for (let j = i; j < 8; j++) if (Math.abs(m[j][i]) > Math.abs(m[p][i])) p = j;
      [m[i], m[p]] = [m[p], m[i]];
      for (let j = 0; j < 8; j++) if (j !== i) { const f = m[j][i] / m[i][i]; for (let k = i; k < 9; k++) m[j][k] -= f * m[i][k]; }
    }
    const [a, b, c, d, e, f, g, h] = m.map((row, i) => row[8] / row[i]);
    return `matrix3d(${[a, d, 0, g, b, e, 0, h, 0, 0, 1, 0, c, f, 0, 1].map(n => +n.toPrecision(9)).join(',')})`;
  }
  // Bench slots and gold columns, from the same map data (BenchHomeLocator, GoldMineLocator and their Away twins)
  const benchXZ = (i, away) => away ? [2801 - i * 187, 2865] : [1204 + i * 187, 1135];
  const goldXZ = (i, away) => away ? [2916, 2462 - i * 160] : [1104, 1615 + i * 160];
  const image = src => new Promise((ok, no) => { const i = new Image(); if (/^https?:/.test(src)) i.crossOrigin = 'anonymous'; i.alt = ''; i.draggable = false; i.onload = () => ok(i); i.onerror = () => no(new Error('arena image')); i.src = src; });

  // The finished scenery. The page redraws the board often and this canvas is large, so one that has left the page is used again.
  const P = 170, SKY = 110, W = 512 + 2 * P, made = [];
  async function scenery() {
    const free = () => made.find(c => !c.isConnected); if (free()) return free();
    const scene = await image(SHARP).catch(() => image(SCENE)); if (free()) return free();
    // The render is square and the game view is wide: its sides are mirrored outwards (darker), so forest and water run on to the
    // edges, and the sky goes on upwards for tall phone screens.
    const wide = document.createElement('canvas'), g = wide.getContext('2d'), k = scene.naturalWidth / 512; wide.width = W * k; wide.height = (512 + SKY) * k; g.scale(k, k); g.imageSmoothingQuality = 'high';
    g.drawImage(scene, P, SKY, 512, 512); g.save(); g.scale(-1, 1); g.drawImage(scene, -P, SKY, 512, 512); g.drawImage(scene, -P - 1024, SKY, 512, 512); g.restore();
    const sky = document.createElement('canvas'); sky.width = 6; sky.height = 1; sky.getContext('2d').drawImage(wide, 0, SKY * k, W * k, 4 * k, 0, 0, 6, 1); g.drawImage(sky, 0, 0, W, SKY + 1);
    const shade = (x0, y0, x1, y1, a) => { const l = g.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, `rgba(6,14,12,${a})`); l.addColorStop(1, 'rgba(6,14,12,0)'); g.fillStyle = l; g.fillRect(0, 0, W, SKY + 512); };
    shade(0, 0, P + 30, 0, 0.75); shade(W, 0, W - P - 30, 0, 0.75); shade(0, 0, 0, SKY, 0.95);
    made.push(wide); return wide;
  }

  function view(near, cam = GAME) {
    const crop = near ? NEAR : WIDE, at = (x, y, z) => { const p = project(cam, x, y, z); return { x: p.x - crop.x, y: p.y - crop.y, scale: p.scale }; };
    const pc = (v, of) => (v / of * 100).toFixed(3) + '%';
    return {
      near, crop, camera: cam, unit: HEX, at,
      ground: (x, y) => unproject(cam, x + crop.x, y + crop.y), // pixels of the cropped view → [x, z]
      // Box of one hex on screen; its centre is where a unit's feet are.
      style(r, c) { return this.box(centre(r, c)); },
      box([x, z], units = HEX) {
        const p = at(x, 0, z), w = units * p.scale, h = w * 0.8;
        return `left:${pc(p.x - w / 2, crop.w)};top:${pc(p.y - h / 2, crop.h)};width:${pc(w, crop.w)};height:${pc(h, crop.h)}`;
      },
      // Same spot for the 3D layer: hex widths from the board centre, z toward the player
      spot(r, c) { return this.spotAt(centre(r, c)); },
      spotAt: ([x, z]) => [(x - MID) / HEX, (MID - z) / HEX],
      centre, bench: benchXZ, gold: goldXZ,
      // Height of a point h hex widths above a hex, in % of that hex's box (0 = top edge)
      head(r, c, h) { return this.headAt(centre(r, c), h); },
      headAt([x, z], h) { const a = at(x, 0, z), b = at(x, h * HEX, z); return 50 - (a.y - b.y) / (HEX * a.scale * 0.8) * 100; },
      hexes() {
        const R = HEX / Math.sqrt(3) * 0.92;
        return `<svg class="ar-grid" viewBox="0 0 ${crop.w} ${crop.h}" aria-hidden="true">${Array.from({ length: 56 }, (_, k) => {
          const r = Math.floor(k / 7), [x, z] = centre(r, k % 7);
          return `<polygon class="ar-hex ${r < 4 ? 'en' : 'me'}" points="${[0, 1, 2, 3, 4, 5].map(i => { const t = i * Math.PI / 3, p = at(x + R * Math.sin(t), 0, z + R * Math.cos(t)); return p.x.toFixed(1) + ',' + p.y.toFixed(1); }).join(' ')}"/>`;
        }).join('')}</svg>`;
      },
      // Puts the arena under the hexes once its images are here.
      paint(field) {
        Promise.all([scenery(), image(FLOOR).catch(() => null), image(OUTER).catch(() => null)]).then(([wide, floor, outer]) => {
          if (wide.isConnected) return this.paint(field); const k = wide.width / W;
          const d = document.createElement('div'); d.className = 'ar-floor'; const { x0, x1, z0, z1 } = GROUND;
          const corners = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], xy = p => [p.x, p.y], onView = corners.map(([x, z]) => xy(at(x, 0, z)));
          const add = (img, w, h, from, cls) => { img.className = cls; img.style.width = w + 'px'; img.style.height = h + 'px'; img.style.transform = matrix(from, onView); d.append(img); };
          // Elements keep the full pixel size and the matrix shrinks them: browsers draw a tilted element at its own size first.
          add(wide, W * k, (512 + SKY) * k, corners.map(([x, z]) => { const p = project(RENDER, x, 0, z); return [(p.x + P) * k, (p.y + SKY) * k]; }), 'ar-scene');
          if (outer) { outer.className = 'ar-outer'; outer.style.cssText = `position:absolute;left:${-crop.x}px;top:${-crop.y}px;width:${cam.w}px;height:${cam.h}px;max-width:none`; }
          if (floor) { const F = floor.naturalWidth; add(floor, F, F, [[0, 0], [F, 0], [F, F], [0, F]], 'ar-ground'); }
          if (outer) d.append(outer);
          FIRES.forEach(([x, y, z]) => { const p = at(x, y + 20, z), f = document.createElement('i'); f.className = 'ar-fire'; f.style.cssText = `left:${p.x}px;top:${p.y}px;width:${240 * p.scale}px;height:${240 * p.scale}px`; d.append(f); });
          d.style.width = crop.w + 'px'; d.style.height = crop.h + 'px'; field.prepend(d);
          const fit = () => { const w = field.clientWidth; if (w) TL.arena.wide[innerWidth + 'x' + innerHeight + crop.w] = w; d.style.transform = `scale(${w / crop.w})`; }; fit();
          if (window.ResizeObserver) new ResizeObserver(fit).observe(field);
          field.classList.add('hasfloor');
        }).catch(() => {});
      },
    };
  }
  TL.arena = { wide: {}, /* window size → how wide the field is drawn */ view, stage: () => view(false, STAGE) };
})(window.TL);
