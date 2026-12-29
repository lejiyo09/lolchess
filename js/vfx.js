/* TFT Lab — plays the particle definitions of the game client itself.
   Set 19's own client publishes its effect pictures but not the definitions that move them. Those pictures come from League skins, and League's client does
   publish its definitions (VfxSystemDefinitionData in data/characters/<name>/skins/skinN.bin): rate, lifetime, colour and size curves, flipbooks, erosion, trails.
   USE lists only systems whose pictures are also in the Set 19 folder of that champion. They are read from
   CommunityDragon while a battle is on; nothing of them is stored here. Emitters made of .scb meshes are left out: their shapes are not published. */
'use strict';
(function (TL) {
  const CD = 'https://raw.communitydragon.org/16.24/game/', RAD = Math.PI / 180;
  /* champion: { bin: [name, skin], then for each kind of event: system.  shot / ba: flies with the projectile; hit / bahit: on whoever is hit; cast: on the caster;
     area: on the ground in the middle of the struck area (its radius r in game units sets the size); line: at the start, turned along the line; self: on whoever a shield, heal or buff is on } */
  const USE = {
    amumu: { bin: ['amumu', 3], shot: 'Amumu_Skin03_Q_mis' },
    illaoi: { bin: ['illaoi', 0], line: 'Illaoi_Base_Q_cas' },
    mordekaiser: { bin: ['mordekaiser', 54], hit: 'Mordekaiser_Skin54_BA_tar_R2L', bahit: 'Mordekaiser_Skin54_BA_tar_R2L' },
    qiyana: { bin: ['qiyana', 51], dash: 'Qiyana_Skin51_W_Mis_Earth' },
    samira: { bin: ['samira', 33], hit: 'Samira_Skin33_BATar', bahit: 'Samira_Skin33_BATar' },
    'seraphine-superstar': { bin: ['seraphine', 3], hit: 'Seraphine_Skin03_Q_Tar', ba: 'Seraphine_Skin03_BasicAttack_mis' },
    seraphine: { bin: ['seraphine', 1], hit: 'Seraphine_Skin01_Q_Tar', bahit: 'Seraphine_Skin01_BasicAttack_tar' },
    sett: { bin: ['sett', 0], hit: 'Sett_Base_E_tar_child_middle' },
    syndra: { bin: ['syndra', 7], shot: 'Syndra_Skin07_R_mis' },
    vayne: { bin: ['vayne', 67], ba: 'Vayne_Skin67_BA_mis', shot: 'Vayne_Skin67_R_mis', hit: 'Vayne_Skin67_Q_tar', self: 'Vayne_Skin67_R_buf_grnd' },
    vi: { bin: ['vi', 11], hit: 'Vi_Skin11_BA_Tar', bahit: 'Vi_Skin11_BA_Tar' },
    vladimir: { bin: ['vladimir', 48], shot: 'Vladimir_Skin48_Q_HealMis' },
  };

  const lerp = (a, b, k) => a + (b - a) * k;
  // --- values of a definition: a constant, or keys over a life, and a random factor for each axis
  function value(v, n, def) {
    if (v == null) return n === 1 ? () => def : () => def.slice();
    const c = v.constantValue, d = v.dynamics, zero = n === 1 ? (d ? 0 : def) : Array(n).fill(0), base = c == null ? zero : c;
    if (!d) return n === 1 ? () => base : () => base.slice();
    const keyed = d.times?.length && d.values?.length, T = keyed ? d.times : [0], V = keyed ? d.values : [base], P = (d.probabilityTables || []).map(p => p && p.keyValues && p.keyValues.length ? [p.keyTimes || [0], p.keyValues] : null);
    const roll = p => { const [t, k] = p, r = Math.random(); if (k.length === 1) return k[0]; let i = 1; while (i < t.length - 1 && t[i] < r) i++; return lerp(k[i - 1], k[i], Math.max(0, Math.min(1, (r - t[i - 1]) / ((t[i] - t[i - 1]) || 1)))); };
    const key = t => { let i = 0; while (i < T.length && T[i] <= t) i++; if (!i) return V[0]; if (i >= T.length) return V[T.length - 1]; const k = (t - T[i - 1]) / ((T[i] - T[i - 1]) || 1); return n === 1 ? lerp(V[i - 1], V[i], k) : V[i - 1].map((x, j) => lerp(x, V[i][j], k)); };
    const f = t => { const x = key(t || 0); return n === 1 ? x : x.slice(); };
    f.roll = t => { const x = f(t); if (n === 1) return P[0] ? x * roll(P[0]) : x; for (let i = 0; i < n; i++) if (P[i]) x[i] *= roll(P[i]); return x; };
    f.sum = t => { const N = 8, s = n === 1 ? 0 : Array(n).fill(0); if (n === 1) { let a = 0; for (let i = 0; i < N; i++) a += key(t * (i + .5) / N); return a * t / N; } for (let i = 0; i < N; i++) key(t * (i + .5) / N).forEach((x, j) => { s[j] += x * t / N; }); return s; };
    return f;
  }
  const born = (f, t) => f.roll ? f.roll(t) : f(t), sum = (f, t) => { if (f.sum) return f.sum(t); const v = f(0); return Array.isArray(v) ? v.map(x => x * t) : v * t; };
  const UE = 'https://explore.communitydragon.org/tft/19.2/tft/plugins/gamefeatures/'; // 'ue/…': pictures only the new client has
  const file = p => p ? (p.startsWith('ue/') ? UE + p.slice(3) : CD + p).toLowerCase().replace(/\.(tex|dds|tga)$/, '.png') : null;
  const HARD = /Mesh$/; // shapes that are not published

  function emitter(e, all) { // all: also the shapes js/vendor/model-viewer.min.js can draw (tools/model-viewer/show.js)
    const kind = (e.primitive?.__type || 'VfxPrimitiveBillboard').replace('VfxPrimitive', ''); if (e.disabled || !e.texture && !e.childParticleSetDefinition && !(all && kind === 'AttachedMesh') || HARD.test(kind) && !all || kind === 'Beam' && !all || e.distortionDefinition) return null;
    const s = e.SpawnShape || {}, m = e.textureMult, er = e.alphaErosionDefinition, tr = e.primitive?.mTrail, off = Array.isArray(s.emitOffset) ? { constantValue: s.emitOffset } : s.emitOffset;
    return {
      kind: kind === 'NonRenderable' ? 'none' : /Trail/.test(kind) ? 'trail' : kind === 'ArbitraryQuad' ? 'quad' : kind === 'Ray' ? 'ray' : kind === 'Beam' ? 'beam' : 'board', long: e.primitive?.mBeam?.mBirthTilingSize?.constantValue?.[1] || 0, flat: kind === 'ArbitraryTrail',
      name: e.emitterName, single: !!e.isSingleParticle, rate: value(e.rate, 1, 1), swift: e.rateByVelocityFunction?.constantValue || null /* [a, b]: a × speed + b more of them a second */, life: value(e.particleLifetime, 1, 1), time: e.lifetime ?? Infinity, wait: e.timeBeforeFirstEmission || 0, linger: typeof e.particleLinger === 'number' ? e.particleLinger : 0,
      pos: value(e.EmitterPosition, 3, [0, 0, 0]), off: value(off, 3, [0, 0, 0]), turn: (s.emitRotationAngles || []).map((a, i) => [value(a, 1, 0), (s.emitRotationAxes || [])[i] || [0, 1, 0]]), shape: (s.__type || '').replace('VfxShape', ''), size: s.Size, radius: s.radius || 0, height: s.height || 0,
      vel: value(e.birthVelocity, 3, [0, 0, 0]), drag: value(e.birthDrag, 3, [0, 0, 0]), acc: value(e.worldAcceleration, 3, [0, 0, 0]), hasAcc: !!e.worldAcceleration, orbit: value(e.birthOrbitalVelocity, 3, [0, 0, 0]), hasOrbit: !!e.birthOrbitalVelocity,
      rot: value(e.birthRotation0, 3, [0, 0, 0]), spin: value(e.birthRotationalVelocity0, 3, [0, 0, 0]), rotLife: e.rotation0 ? value(e.rotation0, 3, [0, 0, 0]) : null, bind: value(e.bindWeight, 1, 0), local: e.isLocalOrientation !== 0 && e.isLocalOrientation !== false,
      scale0: value(e.birthScale0, 3, [1, 1, 1]), scale: e.scale0 ? value(e.scale0, 3, [1, 1, 1]) : null, even: !!e.isUniformScale, along: !!e.isDirectionOriented, stretch: e.directionVelocityScale || 0,
      tint0: value(e.birthColor, 4, [1, 1, 1, 1]), tint: e.Color ? value(e.Color, 4, [1, 1, 1, 1]) : null, add: !e.blendMode || e.blendMode === 4 || e.blendMode === 5, pass: e.pass || 0, ground: !!e.isGroundLayer,
      tex: file(e.texture), clamp: e.texAddressModeBase === 2, div: e.texDiv || [1, 1], frames: e.numFrames || 1, first: e.startFrame || 0, anyFrame: !!e.isRandomStartFrame, fps: e.frameRate || 0, uvOff: value(e.birthUVOffset, 2, [0, 0]), uvGo: value(e.birthUvScrollRate, 2, [0, 0]), uvRun: e.particleUVScrollRate ? value(e.particleUVScrollRate, 2, [0, 0]) : null, uvAll: e.emitterUvScrollRate || [0, 0], uvScale: value(e.uvScale, 2, [1, 1]), uvTurn: value(e.uvRotation, 1, 0), fu: !!e.TextureFlipU, fv: !!e.TextureFlipV,
      mult: m && file(m.textureMult), mOff: value(m?.birthUVOffsetMult, 2, [0, 0]), mGo: value(m?.birthUvScrollRateMult, 2, [0, 0]), mRun: m?.ParticleIntegratedUvScrollMult ? value(m.ParticleIntegratedUvScrollMult, 2, [0, 0]) : null, mScale: value(m?.uvScaleMult, 2, [1, 1]), mClamp: m?.texAddressModeMult === 2,
      worn: er && file(er.erosionMapName), wear: value(er?.erosionDriveCurve, 1, 0), wIn: er?.erosionFeatherIn ?? .1, wOut: er?.erosionFeatherOut ?? .1, wide: er?.erosionSliceWidth ?? 2, mix: er?.erosionMapChannelMixer?.constantValue || [0, 0, 0, 1],
      ramp: e.particleColorTexture && !/defaultcolor/i.test(e.particleColorTexture) ? file(e.particleColorTexture) : null, rampY: e.colorLookUpTypeY || 0, pal: file(e.paletteDefinition?.paletteTexture),
      tile: tr?.mBirthTilingSize?.constantValue?.[0] || 0, cut: tr?.mCutoff || 0, kids: (e.childParticleSetDefinition?.childrenIdentifiers || []).map(k => k.effect || k.effectKey).filter(Boolean),
    };
  }
  /* The systems of one skin file, by name and by the keys children are called by */
  const books = {};
  function book([name, skin]) {
    const k = `${name}/skins/skin${skin}`; return books[k] || (books[k] = fetch(`${CD}data/characters/${k}.bin.json`).then(r => { if (!r.ok) throw new Error('vfx ' + r.status); return r.json(); }).then(d => {
      const all = d.entries || d, map = {}, sys = {}; Object.values(all).forEach(v => { if (v?.__type === 'ResourceResolver') Object.assign(map, v.resourceMap); });
      const high = l => l.some(e => e.pos(0)[1] >= 40 || e.off(0)[1] >= 40); // its own height is in the definition: it starts at the feet
      const make = v => { let s = null; return () => s || (s = { name: v.particleName, list: [...(v.complexEmitterDefinitionData || []), ...(v.simpleEmitterDefinitionData || [])].map(emitter).filter(Boolean) }, s.feet = high(s.list), s); };
      Object.entries(all).forEach(([id, v]) => { if (v?.__type === 'VfxSystemDefinitionData') sys[id.toLowerCase()] = sys[v.particleName.toLowerCase()] = make(v); });
      return { get: n => { n = String(n).toLowerCase(); const to = Object.keys(map).find(x => x.toLowerCase() === n); return (sys[n] || (to && sys[String(map[to]).toLowerCase()]))?.() || null; } };
    }).catch(e => { setTimeout(() => delete books[k], 30000); throw e; }));
  }

  // --- small vector help; matrices are three columns
  const mul = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
  const about = (a, d, v) => { const l = Math.hypot(...a) || 1, [x, y, z] = a.map(q => q / l), c = Math.cos(d * RAD), s = Math.sin(d * RAD), k = (x * v[0] + y * v[1] + z * v[2]) * (1 - c); return [v[0] * c + (y * v[2] - z * v[1]) * s + x * k, v[1] * c + (z * v[0] - x * v[2]) * s + y * k, v[2] * c + (x * v[1] - y * v[0]) * s + z * k]; };
  const euler = (r, v) => about([0, 1, 0], r[1], about([1, 0, 0], r[0], about([0, 0, 1], r[2], v)));

  const VS = `attribute vec3 p;attribute vec4 t,c,x;uniform vec4 cam,lens,crop;varying vec4 vt,vc,vx;
    void main(){float dy=p.y-cam.y,dz=p.z-cam.z,d=dz*lens.x-dy*lens.y,X=lens.z+lens.w*(p.x-cam.x)/d-crop.x,Y=cam.w-lens.w*(dy*lens.x+dz*lens.y)/d-crop.y;vt=t;vc=c;vx=x;gl_Position=vec4((X/crop.z*2.-1.)*d,(1.-Y/crop.w*2.)*d,0.,d);}`;
  const FS = `precision mediump float;varying vec4 vt,vc,vx;uniform sampler2D a,m,w,r,l;uniform vec4 has,mixer,fe;uniform float add;
    void main(){vec4 q=texture2D(a,vt.xy);if(has.w>0.)q.rgb=texture2D(l,vec2(clamp(q.r,.01,.99),.5)).rgb;if(has.x>0.)q*=texture2D(m,vt.zw);q*=vc;if(has.z>0.)q*=texture2D(r,vx.yz);
    if(has.y>0.){float e=dot(texture2D(w,vt.xy),mixer);q.a*=vx.x<=0.?1.:clamp((e-vx.x)/max(fe.x,.004),0.,1.);q.a*=clamp((vx.x+fe.z-e)/max(fe.y,.004),0.,1.);}
    q.a=clamp(q.a,0.,1.);gl_FragColor=vec4(q.rgb*q.a,add>0.?0.:q.a);}`;
  // Painters are kept from one fight to the next, with the pictures they have sent to the graphics card
  const spare = {}, HIDE = 'hidden';
  const size = (field, view) => { const W = view.crop.w, wide = (TL.arena.wide[innerWidth + 'x' + innerHeight + W] ||= field.clientWidth) || W, k = Math.min(1, Math.max(.5, wide / W)); return [Math.round(W * k), Math.round(view.crop.h * k)]; };
  function painter(cls, field, view, before) {
    const old = (spare[cls] ||= []).pop(), o = old && !old.lost() ? old : brush(cls); if (!o) return null; o.fit(view, ...size(field, view)); before ? before.after(o.canvas) : field.append(o.canvas); return o;
  }
  // The first two are made while the player still plans: in the first fight that was the longest halt of all
  const nap = ms => new Promise(ok => setTimeout(ok, ms));
  let warmed = false; const warm = async () => {
    if (warmed) return; warmed = true;
    for (const cls of ['ar-vfx', 'ar-vfx ar-vfxlow']) {
      const calm = () => window.TFT_BATTLE_CALM?.(); // making a drawing surface waits for all the graphics chip still has to do: only when that is nothing
      await calm(); if (spare[cls]?.length) continue; const f = document.querySelector('.ar-field'), v = f?.clientWidth ? TL.arena.view(f.clientWidth < 560) : null, o = begin(cls, v && size(f, v)); // in the size it will have in the fight
      await nap(300); await calm(); const p = o && brush(cls, o); if (p) (spare[cls] ||= []).push(p); await nap(400);
    }
  };
  function begin(cls, wh) {
    const c = document.createElement('canvas'); if (wh) [c.width, c.height] = wh; c.className = cls; c.style.visibility = HIDE;
    const gl = c.getContext('webgl2', { premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance' }); if (!gl) return null;
    const pr = gl.createProgram(); [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(([t, src]) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(pr, s); }); ['p', 't', 'c', 'x'].forEach((n, i) => gl.bindAttribLocation(pr, i, n)); gl.linkProgram(pr); return { c, gl, pr };
  }
  function brush(cls, o = begin(cls)) {
    if (!o) return null; const { c, gl, pr } = o; if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null; gl.useProgram(pr);
    const U = n => gl.getUniformLocation(pr, n);
    ['a', 'm', 'w', 'r', 'l'].forEach((n, i) => gl.uniform1i(U(n), i)); const has = U('has'), mixer = U('mixer'), fe = U('fe'), add = U('add'), buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); [[3, 0], [4, 12], [4, 28], [4, 44]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 60, o); });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    const own = {}, tex = (src, clamp) => { const key = src + (clamp ? '|c' : ''); if (own[key]) return own[key]; const im = picture(src); if (!im.done) return null; const t = own[key] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im.img); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(x => gl.texParameteri(gl.TEXTURE_2D, x, clamp ? gl.CLAMP_TO_EDGE : gl.REPEAT)); return t; };
    let used = false, seen = false, room = new Float32Array(9000);
    return {
      canvas: c, tex, lost: () => gl.isContextLost(),
      fit(view, w, h) {
        if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } gl.viewport(0, 0, w, h);
        const C = view.camera, a = C.pitch * RAD, s = Math.sin(a), co = Math.cos(a); gl.uniform4f(U('cam'), C.x, C.dist * s, C.z - C.dist * co, C.h / 2); gl.uniform4f(U('lens'), co, s, C.w / 2, C.h / 2 / Math.tan(C.fov * RAD / 2)); gl.uniform4f(U('crop'), view.crop.x, view.crop.y, view.crop.w, view.crop.h);
      },
      show() { if (seen !== used) c.style.visibility = (seen = used) ? '' : HIDE; }, // an empty picture over the whole field is work for the graphics card too
      wipe() { if (used) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); used = false; } },
      draw(e, data) {
        const set = [[e.tex, e.clamp], [e.mult, e.mClamp], [e.worn, e.clamp], [e.ramp, true], [e.pal, true]].map(([s, cl]) => s && picture(s).bad ? 0 : s ? tex(s, cl) : 0); if (!set[0] || set.includes(null)) return; // not here yet
        set.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t || set[0]); }); gl.uniform4f(has, +!!set[1], +!!set[2], +!!set[3], +!!set[4]); gl.uniform4f(mixer, ...e.mix); gl.uniform4f(fe, e.wIn, e.wOut, e.wide, 0); gl.uniform1f(add, e.add ? 1 : 0);
        if (room.length < data.length) room = new Float32Array(data.length * 2); room.set(data); gl.bufferData(gl.ARRAY_BUFFER, room.subarray(0, data.length), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, data.length / 15); used = true;
      },
      free() { this.wipe(); this.show(); c.remove(); const l = spare[cls] ||= []; if (l.length > 1 || this.lost()) gl.getExtension('WEBGL_lose_context')?.loseContext(); else l.push(this); }, // two: the own fight and one that is watched
    };
  }
  const pictures = {}, picture = src => pictures[src] || (pictures[src] = (() => { const p = { done: false, bad: false }, i = p.img = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => { p.done = true; }; i.onerror = () => { p.bad = true; }; i.src = src; return p; })());
  const pics = (B, s, seen = new Set()) => { if (!s || seen.has(s)) return; seen.add(s); s.list.forEach(e => { [e.tex, e.mult, e.worn, e.ramp, e.pal].forEach(u => u && picture(u)); e.kids.forEach(k => pics(B, B.get(k), seen)); }); };

  const entry = id => USE[id] || USE[Object.keys(USE).sort((x, y) => y.length - x.length).find(k => String(id).startsWith(k + '-'))] || null;
  const ready = {}; // champion → its opened systems
  function load(id) {
    const E = entry(id); if (!E) return Promise.resolve(null); if (ready[id]) return Promise.resolve(ready[id]);
    return book(E.bin).then(B => { const o = { B }; for (const k in E) if (k !== 'bin') { const names = [].concat(E[k]); o[k] = names.map(n => B.get(n)).filter(Boolean); o[k].forEach(s => pics(B, s)); if (!o[k].length) delete o[k]; } return ready[id] = o; }).catch(() => null);
  }

  /* attach(field, view): play(system, o) starts one. o: { B, at() → [x, y, z] in game units, face: angle on the ground, fly: moves along its own y axis, size, end: seconds after which it stops emitting } */
  const N = [0, 0, 0], CORNER = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
  function attach(field, view, before) {
    const a = view.camera.pitch * RAD, right = [1, 0, 0], up = [0, Math.cos(a), Math.sin(a)], live = [], extra = []; let P = null, G = null;
    const frame = (face, fly) => { const c = Math.cos(face), s = Math.sin(face), f = [c, 0, s], r = [s, 0, -c]; return fly ? [...r, ...f, 0, -1, 0] : [...r, 0, 1, 0, ...f]; }; // columns: local x, y, z
    function play(sys, o) {
      if (!sys || live.length > 60) return null; const S = { sys, o, t: 0, M: frame(o.face || 0, o.fly), k: o.size || 1, stop: false, depth: o.depth || 0, em: sys.list.map(e => ({ e, left: 0, made: 0, list: [] })) }; S.at = o.at(); S.was = S.at; live.push(S); return S;
    }
    function spawn(S, m, late) {
      const e = m.e, q = e.time === Infinity ? 0 : Math.min(1, Math.max(0, (S.t - e.wait) / e.time)); let p = born(e.off, q), v = born(e.vel, q);
      if (e.shape === 'Box' && e.size) p = p.map((x, i) => x + (Math.random() - .5) * 2 * e.size[i]); else if (e.shape === 'Sphere' || e.shape === 'Cylinder') { const g = Math.random() * 6.283, y = e.shape === 'Sphere' ? Math.random() * 2 - 1 : 0, r = Math.sqrt(1 - y * y), n = [Math.cos(g) * r, y, Math.sin(g) * r]; p = p.map((x, i) => x + n[i] * e.radius + (i === 1 && e.height ? Math.random() * e.height : 0)); if (!v[0] && !v[2] && v[1] && e.shape === 'Sphere') v = n.map(x => x * v[1]); }
      e.turn.forEach(([ang, axis]) => { const d = born(ang, q); p = about(axis, d, p); v = about(axis, d, v); });
      const b = e.pos(q); p = p.map((x, i) => (x + b[i]) * S.k); const bind = e.bind(0), w = mul(S.M, p), life = born(e.life, q), z = { e, t: 0, life: life < 0 ? Infinity : Math.max(.01, life), off: w, home: S.at, bind, v: mul(S.M, v.map(x => x * S.k)), drag: e.drag(q), rot: born(e.rot, q), spin: born(e.spin, q), size: born(e.scale0, q).map(x => x * S.k), tint: born(e.tint0, q), uv: born(e.uvOff, q), go: born(e.uvGo, q), us: born(e.uvScale, q), ua: born(e.uvTurn, q), mo: born(e.mOff, q), mg: born(e.mGo, q), ms: born(e.mScale, q), f: e.first + (e.anyFrame ? Math.floor(Math.random() * e.frames) : 0), r: Math.random(), orbit: e.hasOrbit ? born(e.orbit, q) : null, run: 0 };
      if (e.kind === 'trail') { const l = m.list[m.list.length - 1]; z.d = l ? l.d + Math.hypot(...z.home.map((x, i) => x - l.home[i])) : 0; }
      if (late) z.t = late; m.list.push(z); m.made++; if (m.list.length > 160) m.list.shift();
      if (e.kids.length && S.depth < 2 && S.o.B) e.kids.forEach(k => { const s = S.o.B.get(k); if (s) play(s, { ...S.o, at: () => where(S, z), depth: S.depth + 1, end: S.o.end ? S.o.end - S.t : z.life }); });
    }
    const where = (S, z) => z.off.map((x, i) => x + z.home[i] + (S.at[i] - z.home[i]) * z.bind);
    function step(dt) {
      for (let i = 0; i < live.length; i++) {
        const S = live[i], end = S.stop || (S.o.end != null && S.t >= S.o.end); S.was = S.at; S.at = S.o.at() || S.at; if (S.o.turn) S.M = frame(S.o.turn(), S.o.fly); S.t += dt; let alive = false;
        for (const m of S.em) {
          const e = m.e, t = S.t - e.wait, on = !end && t >= 0 && t <= e.time; if (!end && t < 0) alive = true;
          if (on || (!end && !m.made && t >= 0)) { if (e.single) { if (!m.made) spawn(S, m); } else { const n0 = e.rate(e.time === Infinity ? 0 : t / e.time), n = n0 > 1e6 ? 400 : n0; if (!m.made) { m.left = 0; spawn(S, m); } m.left += n * dt; const k = Math.min(20, Math.floor(m.left)); m.left -= Math.floor(m.left); for (let j = 0; j < k; j++) { const at = S.at, w = (j + 1) / k; S.at = at.map((x, h) => lerp(S.was[h], x, w)); spawn(S, m, dt * (1 - w)); S.at = at; } } alive = alive || e.time !== Infinity || !end; }
          for (let j = 0; j < m.list.length; j++) {
            const z = m.list[j]; z.t += dt; const gone = end && e.single && z.life === Infinity ? 1 : 0; if (z.t >= z.life || gone || (S.stop && z.bind && e.linger < .05)) { m.list.splice(j--, 1); continue; }
            for (let h = 0; h < 3; h++) { z.off[h] += z.v[h] * dt; if (z.drag[h]) z.v[h] *= Math.exp(-z.drag[h] * dt); } if (e.hasAcc) { const c = e.acc(z.t / z.life); for (let h = 0; h < 3; h++) z.v[h] += c[h] * S.k * dt; }
            if (z.orbit) z.off = euler(z.orbit.map(x => x * 57.3 * dt), z.off);
          }
          if (m.list.length) alive = true;
        }
        if (!alive || S.t > 12) live.splice(i--, 1);
      }
    }
    function quads(S, z, into, e) {
      const q = Math.min(1, z.t / (z.life === Infinity ? 1 : z.life)), sc = e.scale ? e.scale(q) : null, size = e.even ? Array(3).fill(z.size[0] * (sc ? sc[0] : 1)) : z.size.map((x, i) => x * (sc ? sc[i] : 1)), tint = e.tint ? e.tint(q).map((x, i) => x * z.tint[i]) : z.tint; if (tint[3] <= .003 || !size[0]) return; const at = where(S, z);
      const rot = z.rot.map((x, i) => x + z.spin[i] * z.t); if (e.rotLife) sum(e.rotLife, q).forEach((x, i) => { rot[i] += x * (z.life === Infinity ? 1 : z.life); });
      // a ray leaves its emitter along its own z axis
      let X, Y; if (e.kind === 'quad') { const L = e.local ? S.M : [1, 0, 0, 0, 1, 0, 0, 0, 1]; X = mul(L, euler(rot, [1, 0, 0])); Y = mul(L, euler(rot, [0, 1, 0])); } else if (e.kind === 'ray') { const l = Math.hypot(...z.v); Y = e.along && l > .5 ? z.v.map(x => x / l) : mul(e.local ? S.M : [1, 0, 0, 0, 1, 0, 0, 0, 1], euler(rot, [0, 0, 1])); X = cross(Y, [0, -Math.sin(a), Math.cos(a)]); } else { const d = rot[0] * RAD, c = Math.cos(d), s = Math.sin(d); X = right.map((x, i) => x * c + up[i] * s); Y = up.map((x, i) => x * c - right[i] * s); }
      if (e.along && e.kind !== 'ray') { const l = Math.hypot(...z.v); if (l > .5) { const n = z.v.map(x => x / l); if (e.kind === 'quad') { Y = n; X = cross(Y, [0, -Math.sin(a), Math.cos(a)]); [X, Y] = [Y, X]; } else { Y = n; X = cross(Y, [0, -Math.sin(a), Math.cos(a)]); } if (e.stretch) size[1] *= Math.max(1, l * e.stretch); } }
      const [cs, rs] = e.div, f = e.frames > 1 ? (e.anyFrame && !e.fps ? z.f : e.first + (e.fps ? Math.floor(z.t * e.fps + z.f) % e.frames : Math.min(e.frames - 1, Math.floor(q * e.frames)))) : z.f, fc = Math.abs(cs) >= 1 ? f % Math.abs(cs) : 0, fr = Math.abs(cs) >= 1 ? Math.floor(f / Math.abs(cs)) : 0;
      const run = e.uvRun ? sum(e.uvRun, q).map(x => x * (z.life === Infinity ? 1 : z.life)) : [0, 0], mr = e.mRun ? sum(e.mRun, q).map(x => x * (z.life === Infinity ? 1 : z.life)) : [0, 0], ou = z.uv[0] + z.go[0] * z.t + run[0] + e.uvAll[0] * S.t, ov = z.uv[1] + z.go[1] * z.t + run[1] + e.uvAll[1] * S.t, mu = z.mo[0] + z.mg[0] * z.t + mr[0], mv = z.mo[1] + z.mg[1] * z.t + mr[1], wear = e.wear(q), ry = e.rampY === 3 ? z.r : e.rampY === 1 ? q : .5, ua = z.ua * RAD, uc = Math.cos(ua), us = Math.sin(ua);
      for (const [x, y] of CORNER) {
        const yy = e.kind === 'ray' ? (y + 1) / 2 : y; let u = x * .5, v = -y * .5; if (ua) [u, v] = [u * uc - v * us, u * us + v * uc]; u = u * z.us[0] + .5; v = v * z.us[1] + .5; if (e.fu) u = 1 - u; if (e.fv) v = 1 - v; const m0 = (u - .5) * z.ms[0] + .5 + mu, m1 = (v - .5) * z.ms[1] + .5 + mv; u = (u + fc) / cs + ou; v = (v + fr) / rs + ov;
        into.push(at[0] + X[0] * x * size[0] + Y[0] * yy * size[1], at[1] + X[1] * x * size[0] + Y[1] * yy * size[1], at[2] + X[2] * x * size[0] + Y[2] * yy * size[1], u, v, m0, m1, tint[0], tint[1], tint[2], tint[3], wear, q, ry, 0);
      }
    }
    const cross = (p, q) => { const c = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = Math.hypot(...c) || 1; return c.map(x => x / l); };
    function ribbon(S, m, into) {
      const e = m.e, L = m.list; if (L.length < 2) return; const pts = L.map(z => where(S, z)), head = L[L.length - 1], total = head.d - L[0].d, see = [0, -Math.sin(a), Math.cos(a)]; if (total < 4) return; let last = null;
      for (let i = L.length - 1; i >= 0; i--) {
        const z = L[i], q = Math.min(1, z.t / z.life), far = head.d - z.d; if (e.cut && far > e.cut * S.k) break; const n = pts[Math.min(L.length - 1, i + 1)], b = pts[Math.max(0, i - 1)], dir = [n[0] - b[0], n[1] - b[1], n[2] - b[2]]; if (Math.hypot(...dir) < .01) continue; const side = cross(dir, e.flat ? [0, 1, 0] : see), sc = e.scale ? e.scale(q)[0] : 1, w = z.size[0] * sc, tint = e.tint ? e.tint(q).map((x, j) => x * z.tint[j]) : z.tint;
        const [cs, rs] = e.div, u = (e.tile ? far / (e.tile * S.k) : far / total) / cs + z.uv[0] + (e.uvRun ? sum(e.uvRun, q)[0] * z.life : 0) + z.go[0] * z.t + e.uvAll[0] * S.t, mu = (e.tile ? far / (e.tile * S.k) : far / total) * z.ms[0] + z.mo[0] + z.mg[0] * z.t, wear = e.wear(q), ry = e.rampY === 3 ? z.r : e.rampY === 1 ? q : .5;
        const row = [1, -1].map(k => [pts[i][0] + side[0] * w * k, pts[i][1] + side[1] * w * k, pts[i][2] + side[2] * w * k, u, (k > 0 ? 0 : 1) / rs + z.uv[1], mu, k > 0 ? 0 : 1, ...tint, wear, q, ry, 0]); if (last) into.push(...last[0], ...last[1], ...row[1], ...last[0], ...row[1], ...row[0]); last = row;
      }
    }
    let drew = 0;
    function draw() {
      const groups = new Map(); for (const S of live) for (const m of S.em) { if (!m.list.length || m.e.kind === 'none' || !m.e.tex) continue; let g = groups.get(m.e); if (!g) groups.set(m.e, g = []); if (m.e.kind === 'trail') ribbon(S, m, g); else for (const z of m.list) quads(S, z, g, m.e); }
      const any = groups.size || extra.length; if (!any && !drew) return; drew = any; // nothing now, nothing before: the canvases stay clear
      P?.wipe(); G?.wipe(); for (const [e, g] of [...groups].sort((x, y) => x[0].pass - y[0].pass)) if (g.length) { if (e.ground) (G || (G = painter('ar-vfx ar-vfxlow', field, view, before) || off)).draw(e, g); else (P || (P = painter('ar-vfx', field, view) || off)).draw(e, g); }
      for (const [e, g, low] of extra.splice(0)) if (g.length) (low ? G || (G = painter('ar-vfx ar-vfxlow', field, view, before) || off) : P || (P = painter('ar-vfx', field, view) || off)).draw(e, g);
      P?.show(); G?.show();
    }
    const off = { draw() {}, wipe() {}, show() {}, free() {}, tex() {} };
    // Gets the painters and the pictures of a champion's systems ready while the page has nothing else to do, not at the first blow
    let gone = false; const rest = f => window.requestIdleCallback ? requestIdleCallback(f, { timeout: 1500 }) : setTimeout(f, 60);
    function ready(o) {
      const list = [], seen = new Set(), take = s => { if (!s || seen.has(s)) return; seen.add(s); s.list.forEach(e => { if (e.kind !== 'none' && e.tex) [[e.tex, e.clamp], [e.mult, e.mClamp], [e.worn, e.clamp], [e.ramp, true], [e.pal, true]].forEach(([src, cl]) => src && list.push([e.ground, src, cl])); e.kids.forEach(k => take(o.B.get(k))); }); };
      for (const k in o) if (k !== 'B') o[k].forEach(take); let left = 40;
      const go = () => { if (gone) return; const i = list.findIndex(([, src]) => picture(src).done); if (i < 0) { if (list.length && left--) setTimeout(() => rest(go), 250); return; } const [low, src, cl] = list.splice(i, 1)[0]; (low ? G ||= painter('ar-vfx ar-vfxlow', field, view, before) || off : P ||= painter('ar-vfx', field, view) || off).tex(src, cl); rest(go); };
      rest(go);
    }
    return { play, step, draw, ready, put: (e, g, low) => extra.push([e, g, low]), // put: triangles of js/arena-cast.js for the next draw
      count: () => live.length, clear() { gone = true; live.length = extra.length = 0; P?.free(); G?.free(); P = G = null; } };
  }
  const art = () => [...new Set(Object.values(USE).map(E => `${CD}data/characters/${E.bin[0]}/skins/skin${E.bin[1]}.bin.json`))];
  // For playing without internet: every definition in use and the pictures it names
  const keep = async () => { await Promise.all(Object.keys(USE).map(load)); for (let i = 0; i < 100 && Object.values(pictures).some(p => !p.done && !p.bad); i++) await new Promise(ok => setTimeout(ok, 200)); };
  TL.vfx = { warm, emitter, value, born, sum, about, euler, mul, keep, USE, entry, load, picture, book, attach, ready, art, pictures: () => Object.keys(pictures) };
})(window.TL);
