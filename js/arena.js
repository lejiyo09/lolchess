/* TFT Lab — the battle board seen through the in-game player camera.
   Coordinates are the game's own (CommunityDragon: map22/base.materials.bin): the board is centred on 2000,2000
   and +z points at the enemy side. Hexes are 212 apart: they fill the floor between the gold columns and the benches, which also
   fits where units stand in game screenshots. The arena geometry (.mapgeo) is not published, so the scenery is
   Riot's render of the Default Arena re-projected to that camera, with the full-size floor texture on top. Those load from
   CommunityDragon; the surroundings are from game footage (assets/arenas). Without them the board stays plain, in the same perspective. */
'use strict';
(function (TL) {
  const CD = 'https://raw.communitydragon.org/16.24/game/assets/';
  const HEX = 212, ROW = HEX * Math.sqrt(3) / 2, MID = 2000;
  // Player camera: solved by matching the floor texture with a Set 19 game screenshot; units there stand in the centre of these hexes.
  const GAME = { pitch: 44.6, fov: 28.24, dist: 3840, x: 2057.6, z: 1666.5, w: 1920, h: 1080 };
  // Camera over the concert stage of the opening encounter and the carousel: solved from the round disc in the footage (radius 656).
  const STAGE = { ...GAME, pitch: 44.72, x: 1997.2, z: 1716.4 };
  // The whole 1920×1080 game view; phones get the part with the board and benches.
  const WIDE = { x: 0, y: 0, w: 1920, h: 1080 }, NEAR = { x: 325, y: 60, w: 1170, h: 800 };

  /* One entry per arena. The hexes, benches and the player's camera are the same in all of them; everything else belongs to the arena:
       scene   the published 512×512 render (scene: sharper copy in the app, sceneCD: original) and the camera it was made with
       floor   the texture lying on the board and the ground it covers; outer: what lies around the board, already in the player's view
       fires   where light flickers [x, height, z]
       gold    the treasures over the cups for every 10 gold: one sheet, a column per cup (mine in the first row, the opponent's in the second), and where each goes on the 1920×1080 view
       props   where the objects of the traits stand (js/trait-fx.js)
       flat, night   instead of scene, floor and outer: the whole empty arena in the player's own view, and how it looks from the owner's level 7 on
               (the client's cd_mapbehavior_planninglevelup7 in arena_cafecuties, arena_immortaljourney, arena_starguardian) */
  const ARENAS = {
    default: {
      scene: 'assets/arenas/default-arena.webp', // enlarged four times (Real-ESRGAN)
      sceneCD: CD + 'loadouts/tftmapskins/square_battlefield_lg_base.png', render: { pitch: 42.076, fov: 32.839, dist: 4285.6, x: 2012.8, z: 1420.2, w: 512, h: 512 },
      floor: CD + 'maps/kitpieces/tft/textures/base/battlefield_a.png', ground: { x0: 1044.6, x1: 2955.3, z0: 1088.8, z1: 2848.2 }, light: 1.33,
      // the game's own light on that floor: fitted between this picture and the median of 53 frames of footage (its surroundings already agree)
      grade: [1.272, -.183, -.131, .291, 1.401, .013, -.122, -.137, .909], lift: [-.169, -.071, -.036], pale: [.01, .053, .066], // pale: added on the greenish grey stones
      outer: 'assets/arenas/default-outer.webp',
      fires: [[1036, 175, 999], [2892, 175, 995], [2971, 172, 3057], [1120, 170, 3055]],
      gold: { sheet: 'assets/ui/gold-pods.webp', w: 81, h: 58, mine: [[367.5, 496.5], [385, 436], [401.5, 378.5], [417.5, 324], [432.5, 272]], theirs: [[1355.5, 209], [1366, 257], [1377, 308], [1389, 362], [1401.5, 419]] },
      portal: { at: [2000, 2390], land: [1165, 1350] }, // where a tactician comes out and lands
      props: { hype: [2905, 1600], table: [1150, 1380], fans: [800, 1930] },
    },
    cafe: { name: '토끼 사탕 비스트로', en: 'Le Bunny Bonbon Bistro', riot: 125 }, court: { name: '천상의 궁정', en: "Heaven's Celestial Court", riot: 119 }, classroom: { name: 'Everything Goes On', en: 'Everything Goes On', riot: 78 },
    // the ten without an opening film: the client's own render of each board, its margins from footage
    blackhole: { name: '블랙홀 결투장', en: 'Black Hole Arena', riot: 17 }, library: { name: '마법 물품 보관소', en: 'Enchanted Archives', riot: 1000 }, kanmei: { name: '칸메이 결투장', en: 'Kanmei Arena', riot: 29 }, bridge: { name: '진보의 다리', en: 'Bridge of Progress', riot: 1004 }, toxi: { name: '독의 전당', en: 'The Toxitorium', riot: 59 }, club2: { name: '클럽 2 결투장', en: 'Club 2 Arena', riot: 36 }, streets: { name: '사이버 시티의 거리', en: 'Cyber City Streets', riot: 1008 }, heights: { name: '사이버 시티 최상층', en: 'Cyber City Heights', riot: 1010 }, earth: { name: '땅의 꿈', en: 'Dreams of Earth', riot: 123 }, saloon: { name: '하이 눈 라운지', en: 'High Noon Saloon', riot: 47 },
  };
  Object.assign(ARENAS.default, { name: '기본 결투장', en: 'Default Arena', riot: 1 });
  /* The gold of the others: the client's own models (tft_goldmine skins 66/67, 60/61, 35/36; 3, 68, 9, 76, 27, 12, 86/87, 90/91, 62, 18) with their idle effects, drawn from the game's camera; [own side, the opponent's] */
  const PILES = {
    cafe: [[[366, 490.5], [381.5, 424.5], [396, 363.5], [410, 304], [423.5, 249.5]], [[1351, 210], [1362.5, 263], [1374, 318.5], [1387.5, 379], [1401.5, 444.5]]],
    court: [[[365, 463.5], [380.5, 405.5], [395, 349.5], [409, 297], [422.5, 247.5]], [[1318, 231], [1329.5, 280], [1341, 331.5], [1353.5, 386], [1366.5, 443.5]]],
    blackhole: [[[306, 476], [323, 410], [341, 350], [357, 292], [373, 237]], [[1348, 204], [1358, 254], [1370, 308], [1382, 362], [1398, 422]]],
    library: [[[358, 454], [371, 392], [384, 334], [398, 278], [411, 228]], [[1316, 227], [1326, 276], [1339, 327], [1351, 383], [1362, 445]]],
    kanmei: [[[334, 452], [352, 398], [367, 344], [382, 290], [397, 240]], [[1294, 238], [1303, 290], [1315, 344], [1329, 400], [1340, 459]]],
    bridge: [[[368, 484], [386, 420], [402, 354], [418, 291], [432, 232]], [[1352, 223], [1363, 275], [1374, 332], [1387, 395], [1400, 460]]],
    toxi: [[[366, 472], [387, 410], [401, 350], [417, 292], [428, 240]], [[1301, 213], [1314, 272], [1326, 322], [1338, 380], [1349, 443]]],
    club2: [[[352, 342], [369, 281], [385, 223], [399, 169], [413, 117]], [[1242, 185], [1254, 235], [1269, 293], [1280, 355], [1298, 415]]],
    streets: [[[360, 478], [374, 422], [388, 368], [402, 320], [414, 272]], [[1334, 188], [1346, 232], [1353, 277], [1365, 326], [1371, 375]]],
    heights: [[[336, 512], [354, 446], [372, 384], [388, 324], [402, 270]], [[1324, 204], [1334, 254], [1344, 307], [1359, 364], [1372, 423]]],
    earth: [[[316, 464], [350, 406], [374, 340], [390, 280], [406, 230]], [[1334, 188], [1348, 248], [1358, 309], [1376, 378], [1389, 455]]],
    saloon: [[[339, 478], [357, 417], [373, 354], [388, 293], [402, 236]], [[1323, 189], [1332, 239], [1340, 286], [1349, 336], [1364, 389]]],
    classroom: [[[356, 468.5], [371.5, 403.5], [386, 341.5], [400, 283], [413.5, 227.5]], [[1322, 160], [1333.5, 211], [1345, 264.5], [1357.5, 321], [1370.5, 380.5]]],
  };
  const NIGHT = new Set(['cafe', 'court', 'classroom']); // only these change at level 7
  Object.keys(PILES).forEach(id => Object.assign(ARENAS[id], { flat: `assets/arenas/${id}.webp`, night: `assets/arenas/${id}${NIGHT.has(id) ? '-night' : ''}.webp`, portal: ARENAS.default.portal, props: ARENAS.default.props, gold: { sheet: `assets/arenas/${id}-gold.webp`, w: id === 'club2' ? 240 : 120, h: id === 'club2' ? 240 : 120, mine: PILES[id][0], theirs: PILES[id][1] } }));
  ARENAS.cafe.film = 'cafe2'; // (a film shows only where something moves, <film>-live.webp; all the rest is the sharper picture) the maids walk about, the fountain runs; at night macarons and cups float
  /* A field's look: the arena's id, with ":n" once its owner has reached level 7 */
  const LOOK = look => { const [id, n] = String(look || 'default').split(':'), A = ARENAS[id] || ARENAS.default; return { A, id: ARENAS[id] ? id : 'default', src: A.flat && (n ? A.night : A.flat), film: A.film && A.film + (n ? '-night' : '') }; };
  const mine = () => (ARENAS[TL.state?.settings?.arena] ? TL.state.settings.arena : 'default'); // the player's own arena
  const deal = s => { const l = Object.keys(ARENAS); let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return l[(h ^ h >>> 9) % l.length]; }; // an AI player's: the same on every device
  /* The light of the torches flickers with the pictures the game draws anyway, 20 times a second. As a CSS animation it made the browser put the whole screen together
     once more for every refresh, since the four of them stand in its four corners. */
  const GLOW = [[0, .55], [.35, .95], [.6, .7], [1, 1]], glow = q => { const i = GLOW.findIndex(([k]) => k >= q) || 1, [a, x] = GLOW[i - 1], [b, y] = GLOW[i], u = (q - a) / (b - a); return x + (y - x) * u * u * (3 - 2 * u); };
  const flicker = field => {
    const l = [...field.querySelectorAll('.ar-fire')]; if (!l.length || matchMedia('(prefers-reduced-motion:reduce)').matches) return; const own = new WeakRef(field), lamps = l.map(x => new WeakRef(x)); let last = 0;
    const tick = now => { const f = own.deref(); if (!f) return; if (!f.isConnected) return void setTimeout(() => requestAnimationFrame(tick), 300); requestAnimationFrame(tick); if (now - last < (TL.state.settings.gfx === 'high' ? 0 : 48)) return; last = now; lamps.forEach((w, i) => { const x = w.deref(), t = now / (i % 2 ? 1300 : 1700) % 2; if (x) x.style.opacity = glow(t > 1 ? 2 - t : t).toFixed(3); }); };
    requestAnimationFrame(tick);
  };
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
  function solve(from, to) {
    const m = []; from.forEach(([x, y], i) => { const [u, v] = to[i]; m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); });
    for (let i = 0; i < 8; i++) {
      let p = i; for (let j = i; j < 8; j++) if (Math.abs(m[j][i]) > Math.abs(m[p][i])) p = j;
      [m[i], m[p]] = [m[p], m[i]];
      for (let j = 0; j < 8; j++) if (j !== i) { const f = m[j][i] / m[i][i]; for (let k = i; k < 9; k++) m[j][k] -= f * m[i][k]; }
    }
    return m.map((row, i) => row[8] / row[i]);
  }
  function matrix(from, to) {
    const [a, b, c, d, e, f, g, h] = solve(from, to);
    return `matrix3d(${[a, d, 0, g, b, e, 0, h, 0, 0, 1, 0, c, f, 0, 1].map(n => +n.toPrecision(9)).join(',')})`;
  }
  // Bench slots and gold columns, from the same map data (BenchHomeLocator, GoldMineLocator and their Away twins)
  /* The nine places of a bench: the middle of the cells in each arena's own picture [first x, step, z] on my side and the opponent's (measured on the pictures;
     the map data says 1204 + 187i, 1135) */
  const SEATS = {
    default: [[1195, 187.8, 1103], [2815, -189.9, 2900]], cafe: [[1196, 193.9, 1124], [2870, -195.3, 2974]],
    court: [[1202, 187.7, 1103], [2806, -188.7, 2884]], classroom: [[1186, 191.1, 1093], [2818, -191.9, 2927]],
    library: [[1195, 187.8, 1103], [2808, -188, 2835]], heights: [[1200, 186.7, 1075], [2801, -186.4, 2779]], bridge: [[1198, 187.2, 1087], [2798, -188.5, 2831]], toxi: [[1197, 187.3, 1091], [2808, -188.3, 2843]], streets: [[1196, 187.6, 1099], [2811, -188.9, 2866]], earth: [[1195, 187.8, 1103], [2801, -189.7, 2892]],
  };
  const benchOf = id => (i, away) => { const [x, d, z] = (SEATS[id] || SEATS.default)[away ? 1 : 0]; return [x + i * d, z]; };
  const goldXZ = (i, away) => away ? [2916, 2462 - i * 160] : [1104, 1615 + i * 160];
  const image = src => new Promise((ok, no) => { const i = new Image(); if (/^https?:/.test(src)) i.crossOrigin = 'anonymous'; i.alt = ''; i.draggable = false; i.onload = () => ok(i); i.onerror = () => no(new Error('arena image')); i.src = src; });

  // The render is square and the game view is wide: its sides are mirrored outwards (darker), so forest and water run on to the
  // edges, and the sky goes on upwards for tall phone screens.
  const P = 170, SKY = 110, W = 512 + 2 * P, sheet = () => typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
  function widen(scene) {
    const wide = sheet(), g = wide.getContext('2d'), k = Math.min(4, (scene.naturalWidth || scene.width) / 512); wide.width = W * k; wide.height = (512 + SKY) * k; g.scale(k, k); g.imageSmoothingQuality = 'high';
    g.drawImage(scene, P, SKY, 512, 512); g.save(); g.scale(-1, 1); g.drawImage(scene, -P, SKY, 512, 512); g.drawImage(scene, -P - 1024, SKY, 512, 512); g.restore();
    const sky = sheet(); sky.width = 6; sky.height = 1; sky.getContext('2d').drawImage(wide, 0, SKY * k, W * k, 4 * k, 0, 0, 6, 1); g.drawImage(sky, 0, 0, W, SKY + 1);
    const shade = (x0, y0, x1, y1, a) => { const l = g.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, `rgba(6,14,12,${a})`); l.addColorStop(1, 'rgba(6,14,12,0)'); g.fillStyle = l; g.fillRect(0, 0, W, SKY + 512); };
    shade(0, 0, P + 30, 0, 0.75); shade(W, 0, W - P - 30, 0, 0.75); shade(0, 0, 0, SKY, 0.95);
    return wide;
  }
  /* The whole backdrop as one picture of the size it is shown at. Stacking the scenery, the floor and the surroundings as tilted page layers made the graphics
     chip blend several full-screen pictures (up to 3400×2500) again for every frame: nine tenths of the work of putting a frame together. The graphics
     chip now does that once, with proper filtering, and the result is a plain picture. */
  const VS = 'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}';
  const FS = 'precision highp float;varying vec2 v;uniform sampler2D t;uniform mat3 m;uniform vec2 view;uniform float light,mask;uniform mat3 grade;uniform vec3 lift,pale;void main(){vec3 p=m*vec3(v*view,1.);vec2 u=p.xy/p.z;if(p.z<=0.||u.x<0.||u.y<0.||u.x>1.||u.y>1.)discard;vec4 c=texture2D(t,u,-.7);c.rgb=min(c.rgb*light,vec3(c.a));float s=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)),q=(1.-smoothstep(-.03,.03,c.r-c.g))*(1.-smoothstep(.12,.18,s));c.rgb=clamp(grade*c.rgb+(lift+pale*q)*c.a,0.,c.a);if(mask>0.)c*=1.-smoothstep(0.,1.,clamp((length(u*2.-1.)-.74)/.04,0.,1.));gl_FragColor=c;}';
  function bake(w, h, V, layers) {
    const c = sheet(); c.width = w; c.height = h; const gl = c.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false }); if (!gl) throw new Error('no WebGL');
    const pr = gl.createProgram(); [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(([k, src]) => { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(pr, s); }); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('shader');
    gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const at = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, w, h); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); const U = n => gl.getUniformLocation(pr, n), fine = gl.getExtension('EXT_texture_filter_anisotropic');
    gl.uniform2f(U('view'), V.w, V.h);
    layers.forEach(l => {
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, l.img); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (fine) gl.texParameterf(gl.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      const [a, b, c2, d, e, f, g, i] = solve(l.to, l.from.map(([x, y]) => [x / l.w, y / l.h])); gl.uniformMatrix3fv(U('m'), false, [a, d, g, b, e, i, c2, f, 1]); gl.uniform1f(U('light'), l.light || 1); gl.uniformMatrix3fv(U('grade'), false, l.grade || [1, 0, 0, 0, 1, 0, 0, 0, 1]); gl.uniform3fv(U('lift'), l.lift || [0, 0, 0]); gl.uniform3fv(U('pale'), l.pale || [0, 0, 0]); gl.uniform1f(U('mask'), l.mask ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
    if (gl.getError()) throw new Error('drawing'); const flat = sheet(); flat.width = w; flat.height = h; flat.getContext('2d').drawImage(c, 0, 0); gl.getExtension('WEBGL_lose_context')?.loseContext(); return flat;
  }
  function layersOf(A, crop, cam, scene, floor, outer) {
    const wide = widen(scene), k = wide.width / W, { x0, x1, z0, z1 } = A.ground, corners = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], to = corners.map(([x, z]) => { const p = project(cam, x, 0, z); return [p.x - crop.x, p.y - crop.y]; });
    const box = (W2, H2) => [[0, 0], [W2, 0], [W2, H2], [0, H2]], layers = [{ img: wide, w: wide.width, h: wide.height, to, from: corners.map(([x, z]) => { const p = project(A.render, x, 0, z); return [(p.x + P) * k, (p.y + SKY) * k]; }), cls: 'ar-scene' }];
    if (floor) layers.push({ img: floor, w: (floor.naturalWidth || floor.width), h: (floor.naturalHeight || floor.height), to, from: box((floor.naturalWidth || floor.width), (floor.naturalHeight || floor.height)), light: A.light, grade: A.grade, lift: A.lift, pale: A.pale, mask: true, cls: 'ar-ground' });
    if (outer) layers.push({ img: outer, w: (outer.naturalWidth || outer.width), h: (outer.naturalHeight || outer.height), to: box(cam.w, cam.h).map(([x, y]) => [x - crop.x, y - crop.y]), from: box((outer.naturalWidth || outer.width), (outer.naturalHeight || outer.height)), cls: 'ar-outer' });
    return layers;
  }
  /* Done aside, the page does not stand still meanwhile (it did for a second and more on a small computer). Where that is not possible the page does it itself */
  let hand, turn = 0; const waits = new Map();
  const aside = () => { if (hand !== undefined) return hand; hand = null; if (location.protocol === 'file:' || !window.Worker || !window.OffscreenCanvas || !window.createImageBitmap) return hand;
    try {
      const code = `const P=${P},SKY=${SKY},W=${W},VS=${JSON.stringify(VS)},FS=${JSON.stringify(FS)},sheet=()=>new OffscreenCanvas(1,1);${solve};${project};${widen};${bake};${layersOf};
        const get=async u=>{const r=await fetch(u,{mode:'cors'});if(!r.ok)throw 0;return createImageBitmap(await r.blob())};
        onmessage=async({data:[id,A,crop,cam,w,h]})=>{let l=[];try{l=await Promise.all([get(A.scene||A.sceneCD).catch(()=>get(A.sceneCD)),A.floor?get(A.floor).catch(()=>null):null,A.outer?get(A.outer).catch(()=>null):null]);const b=bake(w,h,crop,layersOf(A,crop,cam,...l)).transferToImageBitmap();postMessage([id,b,!A.floor||!!l[1]],[b])}catch(e){postMessage([id])}l.forEach(x=>x&&x.close())}`;
      hand = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))); hand.onmessage = ({ data: [id, b, full] }) => { const f = waits.get(id); waits.delete(id); f?.(b && { b, full }); }; hand.onerror = () => { hand = null; waits.forEach(f => f(null)); waits.clear(); };
    } catch (e) { hand = null; } return hand; };
  const art = () => Object.values(ARENAS).flatMap(a => [a.scene, a.sceneCD, a.floor, a.outer]).filter(u => /^https:/.test(u || ''));
  const kept = {}; // finished backdrops: the page redraws the board often
  async function backdrop(skin, crop, cam, w) {
    const h = Math.round(w * crop.h / crop.w), key = [skin, crop.w, cam.x, cam.z, w].join(), K = kept[key]; if (K && (K.full || Date.now() - K.at < 3000)) return K;
    const { A, src } = LOOK(skin), put = o => { for (const x of Object.keys(kept)) if (Object.keys(kept).length > 3) delete kept[x]; return kept[key] = o; };
    if (src) { const im = await image(src), k = im.naturalWidth / 1920, c = sheet(); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, crop.x * k, crop.y * k, crop.w * k, crop.h * k, 0, 0, w, h); return put({ at: Date.now(), full: true, flat: c }); }
    if (aside()) {
      const abs = u => u && new URL(u, document.baseURI).href, id = ++turn, got = await new Promise(ok => { waits.set(id, ok); hand.postMessage([id, { scene: abs(A.scene), sceneCD: abs(A.sceneCD), floor: abs(A.floor), outer: abs(A.outer), render: A.render, ground: A.ground, light: A.light, grade: A.grade, lift: A.lift, pale: A.pale }, crop, { ...cam }, w, h]); });
      if (got) { const flat = sheet(); flat.width = w; flat.height = h; flat.getContext('2d').drawImage(got.b, 0, 0); got.b.close(); return put({ at: Date.now(), full: got.full, flat }); }
    }
    const [scene, floor, outer] = await Promise.all([image(A.scene || A.sceneCD).catch(() => image(A.sceneCD)), A.floor ? image(A.floor).catch(() => null) : null, A.outer ? image(A.outer).catch(() => null) : null]), layers = layersOf(A, crop, cam, scene, floor, outer);
    const out = { at: Date.now(), full: !A.floor || !!floor }; try { out.flat = bake(w, h, crop, layers); } catch (e) { out.layers = layers; } // no WebGL: the page puts the layers together itself
    return put(out);
  }

  function view(near, cam = GAME, skin = mine(), crop = near ? NEAR : WIDE) {
    const at = (x, y, z) => { const p = project(cam, x, y, z); return { x: p.x - crop.x, y: p.y - crop.y, scale: p.scale }; };
    const pc = (v, of) => (v / of * 100).toFixed(3) + '%';
    return {
      near, crop, camera: cam, unit: HEX, at, arena: LOOK(skin).A, look: skin,
      ground: (x, y) => unproject(cam, x + crop.x, y + crop.y), // pixels of the cropped view → [x, z]
      // Box of one hex on screen; its centre is where a unit's feet are.
      style(r, c) { return this.box(centre(r, c)); },
      box([x, z], units = HEX) {
        const p = at(x, 0, z), w = units * p.scale, h = w * 0.8;
        return `left:${pc(p.x - w / 2, crop.w)};top:${pc(p.y - h / 2, crop.h)};width:${pc(w, crop.w)};height:${pc(h, crop.h)}`;
      },
      // Same spot for the 3D layer: hex widths from the board centre, z toward the player
      spot(r, c) { return this.spotAt(centre(r, c)); },
      spotOn(x, y) { return this.spotAt([MID + (x - 3.25) * HEX, MID + (3.5 - y / 0.8660254) * ROW]); }, // a place of the fight's own plane (1 = one hex)
      spotAt: ([x, z]) => [(x - MID) / HEX, (MID - z) / HEX],
      spotBox(x, z) { return Object.fromEntries(this.box([x * HEX + MID, MID - z * HEX]).split(';').map(l => l.split(':'))); }, // the same place back to a box on the page
      aside: away => away ? [2900, 2670] : [1100, 1330], // beside the board, for the champion of Star Attraction
      centre, bench: (i, away) => benchOf(LOOK(skin).id)(i, away), gold: goldXZ,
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
      // Puts the arena under the hexes. Drawn for the size on screen, and again when that has clearly changed.
      paint(field, stays) {
        const V = this, d = document.createElement('div'); d.className = 'ar-floor'; d.crop = crop; d.film = LOOK(skin).film; d.style.width = crop.w + 'px'; d.style.height = crop.h + 'px'; field.prepend(d); let drawn = 0, busy = false;
        const show = b => {
          const old = [...d.querySelectorAll(':scope>canvas,:scope>img')], soft = V.soft && old.length && b.flat; V.soft = false; const drop = () => old.forEach(x => x.remove()); if (soft) setTimeout(drop, 2600); else drop();
          if (b.flat) { let c = b.flat; if (stays || c.isConnected) { c = document.createElement('canvas'); c.width = b.flat.width; c.height = b.flat.height; c.getContext('2d').drawImage(b.flat, 0, 0); } // the planning field keeps a copy of its own, every fight uses the same picture again
            c.className = 'ar-flat' + (b.full ? ' ar-full' : '') + (soft ? ' ar-dusk' : ''); if (soft) old[old.length - 1].after(c); else d.prepend(c); }
          else d.prepend(...b.layers.map(l => { const i = document.createElement('canvas'); i.width = l.w; i.height = l.h; i.getContext('2d').drawImage(l.img, 0, 0, l.w, l.h); i.className = l.cls; i.style.transform = matrix(l.from, l.to); return i; }));
          if (!field.classList.contains('hasfloor')) { LOOK(skin).A.fires?.forEach(([x, y, z]) => { const p = at(x, y + 20, z), f = document.createElement('i'); f.className = 'ar-fire'; f.style.cssText = `left:${p.x}px;top:${p.y}px;width:${240 * p.scale}px;height:${240 * p.scale}px`; d.append(f); }); flicker(field); field.classList.add('hasfloor'); }
        };
        const fit = () => {
          const w = field.clientWidth; if (!w) return; TL.arena.wide[innerWidth + 'x' + innerHeight + crop.w] = w; d.style.transform = `scale(${w / crop.w})`;
          const px = Math.min(3840, Math.round(field.getBoundingClientRect().width * (devicePixelRatio || 1))); if (!px || busy || Math.abs(px - drawn) < Math.max(2, drawn * 0.04)) return;
          const now = kept[[skin, crop.w, cam.x, cam.z, px].join()]; drawn = px; if (now?.full) return show(now); // at once, without an empty moment
          const of = skin; busy = true; backdrop(skin, crop, cam, px).then(b => { if (of === skin) show(b); else drawn = 0; }).catch(() => {}).finally(() => { busy = false; if (d.isConnected) fit(); });
        }; fit();
        /* another arena on the same field (somebody else's was looked at), or the same one at nightfall */
        V.dress = look => { if (look === skin) return; V.soft = look.split(':')[0] === skin.split(':')[0]; skin = V.look = look; d.film = LOOK(look).film; V.arena = LOOK(look).A; if (!V.arena.fires) d.querySelectorAll('.ar-fire').forEach(x => x.remove()); field.classList.remove('hasfloor'); drawn = 0; d.querySelectorAll('.ar-fire').forEach(x => x.remove()); fit(); };
        if (window.ResizeObserver) new ResizeObserver(fit).observe(field);
      },
    };
  }
  /* Films (assets/clips): fetched whole, so that they run without a pause and are kept for playing offline. Resolves to an address for a <video>, or null */
  const films = new Map(); TL.clip = id => { if (!films.has(id)) { const u = `assets/clips/${id}.webm`; films.set(id, location.protocol === 'file:' ? Promise.resolve(u) : fetch(u).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(b => URL.createObjectURL(b)).catch(() => { films.delete(id); return null; })); } return films.get(id); };
  /* What moves in an arena: a film of 20 seconds without a seam over the still picture, the board itself stands still in it. One <video> for all fields; it goes to the one that is seen */
  let live = null; const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches, calm = () => still() || TL.pace?.slow && TL.state?.settings?.gfx !== 'high'; // a device that cannot keep up: not during fights
  const LIVE = film => new URL(`assets/arenas/${film}-live.webp`, document.baseURI).href;
  const moving = async () => {
    const at = !document.hidden && !calm() && !TL.finisher?.covers && [...document.querySelectorAll('.ar-floor')].filter(d => d.film && d.offsetParent && d.querySelector('.ar-full')).pop(), want = at && at.film; if (!want) { if (live) { live.v.pause(); live.v.remove(); } return; }
    if (live?.id !== want) { live?.v.remove(); const me = live = { id: want, v: document.createElement('video') }; Object.assign(me.v, { muted: true, loop: true, playsInline: true, className: 'ar-live' }); if (location.protocol !== 'file:') me.v.style.webkitMaskImage = me.v.style.maskImage = `url(${LIVE(want)})`; me.v.disableRemotePlayback = true; const src = await TL.clip(want); if (live !== me) return; if (!src) { live = null; return; } me.v.src = src; me.v.onplaying = () => me.v.classList.add('on'); }
    const v = live.v; if (!v.src || !at.isConnected) return; if (v.parentNode !== at) { v.style.left = -at.crop.x + 'px'; v.style.top = -at.crop.y + 'px'; at.append(v); } if (v.paused) v.play().catch(() => {});
  }; setInterval(moving, 400);
  /* The opening of an arena, seen once when its owner first comes home; the last part of the film lies exactly over the board and gives way to it */
  const OPEN = { cafe: [5.3, 1.3], classroom: [4.25, .75], court: [5.35, .75] }, reel = id => (id === 'classroom' ? 'intro-classroom-2' : 'intro-' + id);
  /* Everything Goes On: the player's own tactician falls through the sky head first inside the meteor, crashes into the class room and gets up out of the fire (the user's film of the arena,
     0-6 s and 195-222 s). Read off it: [film second, x, y of its middle on 1920×1080, turned by degrees, how far it glows]; from `down` on the board is to be seen, at `up` it gets up */
  const METEOR = { path: [[0, 790, 220, 172, 0], [.5, 810, 250, 166, 0], [1, 826, 220, 150, .1], [1.5, 852, 178, 118, .25], [2, 890, 222, 122, .5], [2.27, 964, 332, 130, .9], [2.47, 1090, 450, 132, 1]], down: 2.97, up: 3.66 };
  function plunge(host, v, home) { home?.hold(true);
    const B = 560, d = document.createElement('div'); d.className = 'ar-field ar-dive'; host.append(d); const V = { ...view(false, STAGE, 'default', { x: 960 - B / 2, y: 540 - B / 2, w: B, h: B }), airy: true }, T = TL.tactician, tac = T.mine(), d3 = TL.battle3d.attach(d, V, null, {}, null);
    d3.statics([{ id: 'dive', tactician: true, tac, star: 1, side: 'E', at: V.ground(B / 2, B / 2 + 46) }]); let fell = false;
    const step = () => {
      if (!v.isConnected || v.currentTime > METEOR.path[METEOR.path.length - 1][0]) { d3.stop(); d.remove(); home?.hold(false); return; } requestAnimationFrame(step); const t = v.currentTime, P = METEOR.path, i = Math.max(1, P.findIndex(p => p[0] >= t)), a = P[i - 1], b = P[i], u = (t - a[0]) / (b[0] - a[0]), [x, y, r, g] = [1, 2, 3, 4].map(k => a[k] + (b[k] - a[k]) * u);
      if (!fell && d.classList.contains('has3d')) { fell = true; d3.act('dive', T.who(tac).leap, { fit: 2.4 }); } d3.put('dive', { at: V.ground(B / 2, B / 2 + 46), angle: -.5 + t * .9 });
      d.style.transform = `translate(${x - B / 2}px,${y - B / 2}px) rotate(${r}deg) scale(1.35)`; d.style.filter = g > .02 ? `sepia(${g.toFixed(2)}) saturate(${(1 + g * 3).toFixed(2)}) brightness(${(1 + g * .9).toFixed(2)})` : ''; d.style.opacity = Math.min(1, t * 6, (P[P.length - 1][0] - t) * 7).toFixed(2);
    }; step();
  }
  async function intro(field, crop, home) { // resolves to the seconds until the board is seen, or 0
    const id = mine(), o = OPEN[id], F = field?.querySelector('.ar-floor'); if (!o || !F || still()) return 0; const src = await Promise.race([TL.clip(reel(id)), new Promise(ok => setTimeout(ok, 2500, null))]); if (!src || !field.isConnected) return 0;
    const v = document.createElement('video'); Object.assign(v, { muted: true, playsInline: true, src, className: 'ar-intro' }); const host = field.closest('.ig') || field, lay = () => { if (!v.isConnected) return; const n = field.querySelector('.ar-floor') || F; v.style.transform = `${n.style.transform} translate(${-crop.x}px,${-crop.y}px)`; sky && (sky.style.transform = v.style.transform); requestAnimationFrame(lay); }, sky = id === 'classroom' ? document.createElement('div') : null; if (sky) { sky.className = 'ar-intro ar-sky'; F.after(v, sky); } else field.append(v); host.classList.add('opening'); lay(); const end = () => { v.remove(); sky?.remove(); host.classList.remove('opening'); }; v.onended = v.onerror = end;
    v.ontimeupdate = () => { if (sky && v.currentTime >= METEOR.down && v.style.zIndex !== 'auto') { v.style.zIndex = 'auto'; host.classList.remove('opening'); } if (v.currentTime >= o[0] && !v.out) { v.out = true; host.classList.remove('opening'); v.style.transition = `opacity ${o[1]}s linear`; v.style.opacity = 0; setTimeout(end, o[1] * 1000 + 100); } }; try { await v.play(); } catch (e) { end(); return 0; } if (sky) plunge(sky, v, home); setTimeout(end, 12000); return o[0];
  }
  TL.arena = { matrix, films: all => (all ? Object.keys(ARENAS) : [mine()]).flatMap(id => [...(ARENAS[id]?.film ? [ARENAS[id].film, ARENAS[id].film + '-night'] : []), ...(OPEN[id] ? [reel(id)] : [])]), intro, meteor: () => (mine() === 'classroom' ? METEOR : null), warm: () => { if (OPEN[mine()] && !still()) TL.clip(reel(mine())); }, OPEN, ARENAS, art, /* the textures the arenas load */ get worn() { return mine(); }, wear(id) { if (ARENAS[id]) { TL.state.settings.arena = id; TL.save(); TL.arena.warm(); } }, deal, /* every arena's own pictures: any player of the lobby may have brought it */ pics: () => Object.values(ARENAS).flatMap(A => (A.flat ? [...new Set([A.flat, A.night]), A.gold.sheet, ...(A.film ? [`assets/arenas/${A.film}-live.webp`, `assets/arenas/${A.film}-night-live.webp`] : [])] : [])), wide: {}, /* window size → how wide the field is drawn */ view, stage: () => view(false, STAGE, 'default') };
})(window.TL);
