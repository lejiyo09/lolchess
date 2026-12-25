/* The mythic tacticians' own effects and the scene in which they finish an opponent off, played from the client's own definitions:
     data/characters/<name>/skins/skinN.bin.json          every effect (VfxSystemDefinitionData), the parts of the figure and their materials
     data/characters/<name>/animations/<theme>.bin.json   which clips a scene is made of, and at which frame which effect starts on which bone and which part shows
     assets/…/<theme>.skn and the .skn props              the figure with all its parts, and the scenery
   They and all pictures are read from CommunityDragon. Bones, clips and cameras are not published there: assets/models/tacticians/<id>.fin.glb and .fx.glb (tools/pack_rigs.mjs).
   Not drawn, because nobody publishes their shape: emitters made of .scb meshes; props with a clip of their own (.anm) stand still. Screen filters (blur, distortion) are left out too.
   Everything is worked out in the client's space (its units, x to the other side); the group `world` turns that into the space of the bones. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const CD = 'https://raw.communitydragon.org/16.24/game/', FPS = 30, V = () => window.TL.vfx, RAD = Math.PI / 180;
const url = p => p ? CD + p.toLowerCase().replace(/\.(tex|dds|tga)$/, '.png') : null;
const tag = s => /^\{[0-9a-f]{8}\}$/i.test(s) ? s.toLowerCase() : hash(s); // names of parts and bones: many are only given as a hash
const hash = s => { let h = 0x811c9dc5; for (const c of new TextEncoder().encode(String(s).toLowerCase())) h = Math.imul(h ^ c, 0x01000193) >>> 0; return `{${h.toString(16).padStart(8, '0')}}`; };
const memo = new Map(), once = (k, f) => { if (!memo.has(k)) { const p = f(); memo.set(k, p); p.catch(() => { if (memo.get(k) === p) memo.delete(k); }); } return memo.get(k); };
const got = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return r; };
const json = u => got(u).then(r => r.json());
async function unzipped(u) { const b = await got(u).then(r => r.arrayBuffer()), h = new Uint8Array(b, 0, 2); return h[0] === 31 && h[1] === 139 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b; }

/* All parts of a .skn, in the client's space. */
function open(buf) {
  const v = new DataView(buf); let o = 8; const u = () => { o += 4; return v.getUint32(o - 4, true); }, major = v.getUint16(4, true), parts = [];
  for (let n = u(); n--;) { const raw = new Uint8Array(buf, o, 64), end = raw.indexOf(0); o += 64; const name = new TextDecoder().decode(raw.subarray(0, end < 0 ? 64 : end)), first = u(); u(); parts.push({ name, first, start: u(), count: u() }); }
  const own = major === 4 && (u() & 2), ni = u(), nv = u(); let stride = 52; if (major === 4) { stride = u(); o += 44; }
  const index = new Uint32Array(ni); for (let i = 0; i < ni; i++) index[i] = v.getUint16(o + i * 2, true); o += ni * 2; if (own) parts.forEach(p => { for (let i = p.start; i < p.start + p.count; i++) index[i] += p.first; });
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), bones = new Uint16Array(nv * 4), weights = new Float32Array(nv * 4), f = k => v.getFloat32(o + k, true);
  for (let i = 0; i < nv; i++, o += stride) { pos.set([f(0), f(4), f(8)], i * 3); nor.set([f(32), f(36), f(40)], i * 3); uv.set([f(44), f(48)], i * 2); for (let k = 0; k < 4; k++) { bones[i * 4 + k] = v.getUint8(o + 12 + k); weights[i * 4 + k] = f(16 + k * 4); } }
  return { parts, index, pos, nor, uv, bones, weights };
}
const shape = u => once(u, async () => {
  const s = open(await got(u).then(r => r.arrayBuffer())), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(s.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(s.uv, 2)); g.setIndex(new THREE.BufferAttribute(s.index, 1)); g.userData.parts = s.parts; return g;
});
/* Some parts of a geometry as one of their own; it shares the vertices */
/* Its vertices belong to the whole mesh: only the list of triangles goes */
const free = g => { Object.keys(g.attributes).forEach(k => g.deleteAttribute(k)); g.dispose(); };
const some = (g, parts) => { const own = new THREE.BufferGeometry(), all = g.index.array; for (const k in g.attributes) own.setAttribute(k, g.attributes[k]); const out = new Uint32Array(parts.reduce((n, p) => n + p.count, 0)); let at = 0; parts.forEach(p => { out.set(all.subarray(p.start, p.start + p.count), at); at += p.count; }); own.setIndex(new THREE.BufferAttribute(out, 1)); own.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); return own; };

const pictures = new Map(), blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
function picture(u, clamp) { // one texture for each way of repeating; .bad when there is none
  if (!u) return null; const k = (clamp ? '|' : '') + u; if (pictures.has(k)) return pictures.get(k);
  const t = new THREE.Texture(); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.anisotropy = 4; const e = { t, ok: false, bad: false }; pictures.set(k, e);
  e.done = once('img:' + u, () => got(u).then(r => r.blob()).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))).then(im => { t.image = im; t.needsUpdate = true; e.ok = true; }, () => { e.bad = true; }); return e;
}

const FS = `precision highp float;varying vec4 vt,vc,vx;varying vec3 vn,vw;uniform sampler2D a,m,w,r,l;uniform vec4 has,mixer,fe,rim;uniform vec3 eye;uniform float add,cut,opaque,edge;
  void main(){vec4 q=texture2D(a,vt.xy);if(has.w>0.)q.rgb=texture2D(l,vec2(clamp(q.r,.01,.99),.5)).rgb;if(has.x>0.)q*=texture2D(m,vt.zw);q*=vc;if(has.z>0.)q*=texture2D(r,vx.yz);
  if(edge>0.){float f=1.-abs(dot(normalize(vn),normalize(eye-vw)));f=rim.a+(1.-rim.a)*f;q.rgb+=rim.rgb*f;}
  if(has.y>0.){float e=dot(texture2D(w,vt.xy),mixer);q.a*=vx.x<=0.?1.:clamp((e-vx.x)/max(fe.x,.004),0.,1.);q.a*=clamp((vx.x+fe.z-e)/max(fe.y,.004),0.,1.);}
  q.a=clamp(q.a,0.,1.);if(q.a<=cut)discard;if(opaque>0.)gl_FragColor=vec4(q.rgb,1.);else if(add>1.5)gl_FragColor=vec4(q.rgb*q.a,0.);else gl_FragColor=vec4(q.rgb*q.a,add>.5?0.:q.a);}`;
const QUAD = `attribute vec4 t,c,x;varying vec4 vt,vc,vx;varying vec3 vn,vw;void main(){vt=t;vc=c;vx=x;vn=vec3(0.,0.,1.);vw=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const MESH = `uniform vec4 tint,wear,run,mid,mult,turn;uniform mat4 place;varying vec4 vt,vc,vx;varying vec3 vn,vw;
  #include <common>
  #include <skinning_pars_vertex>
  void main(){vec2 p=(uv-mid.xy)*run.xy;p=vec2(p.x*turn.x-p.y*turn.y,p.x*turn.y+p.y*turn.x)+mid.xy;vt=vec4((p+mid.zw)/turn.zw+run.zw,(uv-.5)*mult.xy+.5+mult.zw);vc=tint;vx=wear;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #ifdef USE_SKINNING
  vec4 g=modelMatrix*vec4(transformed,1.);vn=mat3(modelMatrix)*objectNormal;
  #else
  vec4 g=modelMatrix*place*vec4(transformed,1.);vn=mat3(modelMatrix)*mat3(place)*objectNormal;
  #endif
  vw=g.xyz;gl_Position=projectionMatrix*viewMatrix*g;}`;
/* How an emitter is painted. Numbers of the client: 1 over, 2 screen, 3 solid, everything else added */
function paint(e, skinned, quad) {
  const solid = e.blend === 3, m = new THREE.ShaderMaterial({ vertexShader: quad ? QUAD : MESH, fragmentShader: FS, transparent: true, depthWrite: solid, depthTest: !e.over, side: quad || e.both ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: { a: { value: blank }, m: { value: blank }, w: { value: blank }, r: { value: blank }, l: { value: blank }, has: { value: new THREE.Vector4() }, mixer: { value: new THREE.Vector4(...e.mix) }, fe: { value: new THREE.Vector4(e.wIn, e.wOut, e.wide, 0) }, add: { value: e.blend === 1 || solid ? 0 : 1 }, cut: { value: e.cutAlpha }, opaque: { value: +solid }, eye: { value: new THREE.Vector3() }, edge: { value: +!!e.rim }, rim: { value: new THREE.Vector4(...(e.rim ? e.rim.c : [0, 0, 0, 0])) },
      tint: { value: new THREE.Vector4(1, 1, 1, 1) }, wear: { value: new THREE.Vector4() }, run: { value: new THREE.Vector4(1, 1, 0, 0) }, mid: { value: new THREE.Vector4(.5, .5, 0, 0) }, mult: { value: new THREE.Vector4(1, 1, 0, 0) }, turn: { value: new THREE.Vector4(1, 0, 1, 1) }, place: { value: new THREE.Matrix4() } } });
  if (solid) m.blending = THREE.NoBlending; else { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = e.blend === 2 ? THREE.OneMinusSrcColorFactor : THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; }
  if (e.mark) { m.stencilWrite = true; m.stencilRef = e.ref; if (e.mark === 1) { m.stencilFunc = THREE.AlwaysStencilFunc; m.stencilZPass = THREE.ReplaceStencilOp; } else m.stencilFunc = e.mark === 2 ? THREE.EqualStencilFunc : THREE.NotEqualStencilFunc; } if (e.dumb) m.colorWrite = false;
  if (skinned) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; } return m;
}
/* The pictures of an emitter on its material; false until all are here */
function dress(e, m) {
  if (m.userData.on) return true; const set = [[e.tex, e.clamp], [e.mult, e.mClamp], [e.worn, e.clamp], [e.ramp, true], [e.pal, true]].map(([u, c]) => picture(u, c)); if (set.some(p => p && !p.ok && !p.bad) || e.tex && set[0].bad) return false;
  ['a', 'm', 'w', 'r', 'l'].forEach((k, i) => { if (set[i]?.ok) m.uniforms[k].value = set[i].t; }); m.uniforms.has.value.set(...[1, 2, 3, 4].map(i => +!!set[i]?.ok)); return m.userData.on = true;
}

/* The effects of one skin file */
const effects = (char, skin) => once(`fx:${char}/${skin}`, async () => {
  const d = await json(`${CD}data/characters/${char.toLowerCase()}/skins/skin${skin}.bin.json`), all = new Map(Object.entries(d).map(([k, v]) => [k.toLowerCase(), v])), keys = new Map(), made = new Map(), names = new Map();
  for (const [k, v] of all) { if (v?.__type === 'ResourceResolver') for (const x in v.resourceMap || {}) keys.set(x.toLowerCase(), String(v.resourceMap[x]).toLowerCase()); if (v?.__type === 'VfxSystemDefinitionData') { names.set(v.particleName.toLowerCase(), k); names.set(hash(v.particlePath || ''), k); } }
  const moves = x => x.primitive?.mMesh?.mMeshName && (x.primitive.mMesh.mAnimationName || x.primitive.mMesh.mAnimationVariants); /* a prop with a motion of its own: neither its bones nor the motion can be had */
  const more = x => {
    if (moves(x)) return null;
    if (x.CustomMaterial) { // drawn by a program of its own: those that only show a picture are drawn with it, not the shadows on the ground and the blurs
      const k = String(x.CustomMaterial.Material), M = all.get(k.toLowerCase()) || all.get(hash(k)), way = M?.techniques?.[0]?.passes?.[0], T = (M?.samplerValues || []).find(y => /^(diffuse_texture|_layertex01)$/i.test(y.TextureName || ''));
      if (!T?.texturePath || !/TFT_Sketchy|_Bloom|Diffuse_Alpha_mult/i.test(way?.shader || '')) return null; x = { ...x, texture: T.texturePath, blendMode: way.blendEnable ? 1 : 3 };
    }
    const e = V().emitter(x, true); if (!e) return null; const p = x.primitive || {}, mesh = p.mMesh || {}, kind = p.__type || ''; if (kind === 'VfxPrimitiveMesh' && !mesh.mMeshName) return null; // .scb
    e.mesh = kind === 'VfxPrimitiveMesh' ? CD + mesh.mMeshName.toLowerCase() : null; e.worn3 = kind === 'VfxPrimitiveAttachedMesh'; if (e.worn3 && mesh.mSimpleMeshName) return null; if (e.mesh) e.kind = 'mesh'; if (e.worn3) { e.kind = 'worn'; if (mesh.mMeshName) return null; }
    e.parts = mesh.mSubmeshesToDraw?.map(tag) || null; e.always = new Set((mesh.mSubmeshesToDrawAlways || []).map(tag)); e.face = !!(p.AlignPitchToCamera || p.AlignYawToCamera);
    e.blend = x.blendMode ?? 4; e.over = !!((x.miscRenderFlags || 0) & 1); e.both = !!x.disableBackfaceCull; e.cutAlpha = (x.alphaRef ?? 5) / 255; e.own = x.isLocalOrientation !== 0 && x.isLocalOrientation !== false || !!x.particleIsLocalOrientation; e.turned = x.rotationOverride; e.moved = x.translationOverride; e.sized = x.scaleOverride; e.mid = x.uvTransformCenter || [.5, .5]; e.held = x.uvScrollClamp; e.mark = x.stencilMode || 0; e.ref = x.stencilRef || 0; e.dumb = !!x.WriteAlphaOnly;
    e.go = x.velocity ? V().value(x.velocity, 3, [0, 0, 0]) : null; e.tail = typeof x.emitterLinger === 'number' ? x.emitterLinger : 0; const f = x.reflectionDefinition; e.rim = f?.fresnelColor && (kind === 'VfxPrimitiveMesh' || e.worn3) && f.fresnelColor.slice(0, 3).some(c => c > .01) ? { c: [...f.fresnelColor.slice(0, 3), Math.min(1, f.fresnel ?? 1)] } : null;
    if (/default/i.test(e.pal || '')) e.pal = null; if (x.colorLookUpTypeX === 3) e.rampX = 3; return e;
  };
  const get = k => { let id = String(k || '').toLowerCase(); id = all.get(id)?.__type === 'VfxSystemDefinitionData' ? id : keys.get(id) || keys.get(hash(id)) || names.get(id); if (!id || all.get(id)?.__type !== 'VfxSystemDefinitionData') id = names.get(id) || names.get(hash(id || '')) || id; const v = all.get(id); if (v?.__type !== 'VfxSystemDefinitionData') return null;
    if (!made.has(id)) { const T = v.transform, M = T ? [].concat(...(Array.isArray(T[0]) ? T : [0, 4, 8, 12].map(i => T.slice(i, i + 4)))) : null; made.set(id, { name: v.particleName, grows: !!v.scaleDynamicallyWithAttachedBone, gone: (v.complexEmitterDefinitionData || []).filter(x => !x.disabled && (x.primitive?.mMesh?.mSimpleMeshName || moves(x))).map(x => `${v.particleName}/${x.emitterName}: ${(x.primitive.mMesh.mSimpleMeshName || x.primitive.mMesh.mMeshName).split('/').pop()}`), M, list: [...(v.complexEmitterDefinitionData || []), ...(v.simpleEmitterDefinitionData || [])].map(more).filter(Boolean) }); } return made.get(id); };
  const skinData = [...all.values()].find(v => v?.__type === 'SkinCharacterDataProperties'); return { all, get, skin: skinData, material: k => all.get(String(k).toLowerCase()) || all.get(hash(k)) };
});
const need = (B, s, out = { pics: [], meshes: [], gone: [], lost: 0, drawn: 0 }, seen = new Set()) => { if (!s || seen.has(s)) return out; seen.add(s); out.lost += s.gone.length; out.gone.push(...s.gone); out.drawn += s.list.length; s.list.forEach(e => { [[e.tex, e.clamp], [e.mult, e.mClamp], [e.worn, e.clamp], [e.ramp, true], [e.pal, true]].forEach(p => p[0] && out.pics.push(p)); if (e.mesh) out.meshes.push(e.mesh); e.kids.forEach(k => need(B, B.get(k), out, seen)); }); return out; };

/* Plays effects inside `world`. o.figure: { meshOf(part names | null, always) → SkinnedMesh to wear a material, shows(name) }  */
const N3 = [1, 0, 0, 0, 1, 0, 0, 0, 1], CORNER = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]], lerp = (a, b, k) => a + (b - a) * k;
const cross = (p, q) => { const c = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = Math.hypot(...c) || 1; return c.map(x => x / l); };
const times = (a, b) => { const o = []; for (let c = 0; c < 3; c++) o.push(...V().mul(a, b.slice(c * 3, c * 3 + 3))); return o; };
class Effects {
  constructor(world, B, figure) { Object.assign(this, { world, B, figure, live: [], sheets: new Map(), view: null }); }
  /* where() → { M: three columns, at } in the client's space. Returns the running system */
  play(sys, where, depth = 0) {
    if (!sys || this.live.length > 260) return null; const S = { sys, where, depth, t: 0, stop: false, em: sys.list.map(e => ({ e, left: 0, made: 0, list: [] })) }, w = this.seat(S); S.M = w.M; S.at = w.at; S.was = w.at; this.live.push(S); return S;
  }
  seat(S) { let w = S.where() || { M: S.M || N3, at: S.at || [0, 0, 0] }, T = S.sys.M; if (S.sys.grows && w.by) w = { M: w.M.map((x, i) => x * w.by[Math.floor(i / 3)]), at: w.at }; if (!T) return w; const M = [T[0], T[1], T[2], T[4], T[5], T[6], T[8], T[9], T[10]], at = V().mul(w.M, [T[12], T[13], T[14]]); return { M: times(w.M, M), at: w.at.map((x, i) => x + at[i]) }; }
  end(S, now) { S.stop = true; S.em.forEach(m => { m.list = m.list.filter(z => { if (!now && z.life !== Infinity) return true; this.drop(z); return false; }); }); (S.kids || []).forEach(k => this.end(k, now)); }
  drop(z) { if (z.node) { z.node.removeFromParent(); z.node.material.dispose(); if (z.ownGeo) free(z.node.geometry); z.node = null; } }
  clear() { this.live.forEach(S => S.em.forEach(m => m.list.forEach(z => this.drop(z)))); this.live.length = 0; this.sheets.forEach(s => { s.removeFromParent(); s.geometry.dispose(); s.material.dispose(); }); this.sheets.clear(); }
  spawn(S, m, late = 0) {
    const { born, about, mul, euler } = V(), e = m.e, q = e.time === Infinity ? 0 : Math.min(1, Math.max(0, (S.t - e.wait) / (e.time || 1))); let p = born(e.off, q), v = born(e.vel, q);
    if (e.shape === 'Box' && e.size) p = p.map((x, i) => x + (Math.random() - .5) * 2 * e.size[i]); else if (e.shape === 'Sphere' || e.shape === 'Cylinder') { const g = Math.random() * 6.283, y = e.shape === 'Sphere' ? Math.random() * 2 - 1 : 0, r = Math.sqrt(1 - y * y), n = [Math.cos(g) * r, y, Math.sin(g) * r]; p = p.map((x, i) => x + n[i] * e.radius + (i === 1 && e.height ? Math.random() * e.height : 0)); if (!v[0] && !v[2] && v[1] && e.shape === 'Sphere') v = n.map(x => x * v[1]); }
    e.turn.forEach(([ang, axis]) => { const d = born(ang, q); p = about(axis, d, p); v = about(axis, d, v); }); const b = e.pos(q); p = p.map((x, i) => x + b[i]);
    if (e.sized) p = p.map((x, i) => x * e.sized[i]); if (e.turned) { p = euler(e.turned, p); v = euler(e.turned, v); } if (e.moved) p = p.map((x, i) => x + e.moved[i]);
    const life = born(e.life, q), z = { e, t: late, stay: S.body && e.single && e.worn3 /* the coat of the beaten one stays on, as in the client */, life: life < 0 ? Infinity : Math.max(.001, life), off: p, M: S.M, home: S.at, bind: Math.min(1, Math.max(0, e.bind(0))), v, drag: e.drag(q), rot: born(e.rot, q), spin: born(e.spin, q), size: born(e.scale0, q), tint: born(e.tint0, q), uv: born(e.uvOff, q), go: born(e.uvGo, q), us: born(e.uvScale, q), ua: born(e.uvTurn, q), mo: born(e.mOff, q), mg: born(e.mGo, q), ms: born(e.mScale, q), f: e.first + (e.anyFrame ? Math.floor(Math.random() * e.frames) : 0), r: Math.random(), orbit: e.hasOrbit ? born(e.orbit, q) : null };
    if (e.kind === 'trail') { const l = m.list[m.list.length - 1], a = this.at(S, z); z.d = l ? l.d + Math.hypot(...a.map((x, i) => x - l.p[i])) : 0; z.p = a; }
    m.list.push(z); m.made++; if (m.list.length > 400) this.drop(m.list.shift());
    if (e.kids.length && S.depth < 3) e.kids.forEach(k => { const s = this.play(this.B.get(k), () => ({ M: e.own ? this.turn(S, z) : N3, at: this.at(S, z) }), S.depth + 1); if (s) { s.until = z.life === Infinity ? null : z.life; (S.kids ||= []).push(s); } });
  }
  at(S, z) { const mul = V().mul, a = mul(z.M, z.off), k = z.bind; if (!k) return a.map((x, i) => x + z.home[i]); const b = mul(S.M, z.off); return a.map((x, i) => lerp(x + z.home[i], b[i] + S.at[i], k)); }
  turn(S, z) { return z.bind > .5 ? S.M : z.M; }
  step(dt) {
    const { sum, euler } = V();
    for (let i = 0; i < this.live.length; i++) {
      const S = this.live[i], w = this.seat(S); S.was = S.at; S.at = w.at; S.M = w.M; S.t += dt; if (S.until != null && S.t >= S.until) S.stop = true; let alive = false;
      for (const m of S.em) {
        const e = m.e, t = S.t - e.wait, on = !S.stop && t >= 0 && t <= e.time; if (!S.stop && t < 0) alive = true;
        if (on || (!S.stop && !m.made && t >= 0)) { if (e.single) { if (!m.made) this.spawn(S, m, Math.min(t, dt)); } else { const n0 = e.rate(e.time === Infinity ? 0 : Math.min(1, t / (e.time || 1))), n = n0 > 1e6 ? 400 : n0; if (!m.made) { m.left = 0; this.spawn(S, m, Math.min(t, dt)); } m.left += n * dt; const k = Math.min(40, Math.floor(m.left)); m.left -= Math.floor(m.left); const at = S.at; for (let j = 0; j < k; j++) { const x = (j + 1) / k; S.at = at.map((y, h) => lerp(S.was[h], y, x)); this.spawn(S, m, dt * (1 - x)); } S.at = at; } alive ||= e.time !== Infinity || !S.stop; }
        for (let j = 0; j < m.list.length; j++) {
          const z = m.list[j]; if (z.new === undefined) z.new = 0; else z.t += dt; if (z.t >= z.life && !z.stay || (S.stop && z.life === Infinity)) { this.drop(z); m.list.splice(j--, 1); continue; }
          for (let h = 0; h < 3; h++) { z.off[h] += z.v[h] * dt; if (z.drag[h]) z.v[h] *= Math.exp(-z.drag[h] * dt); } const q = z.life === Infinity ? 0 : z.t / z.life;
          if (e.go) { const g = e.go(q); for (let h = 0; h < 3; h++) z.off[h] += g[h] * dt; } if (e.hasAcc) { const c = e.acc(q); for (let h = 0; h < 3; h++) z.v[h] += c[h] * dt; } if (z.orbit) z.off = euler(z.orbit.map(x => x * 57.3 * dt), z.off);
        }
        if (m.list.length) alive = true;
      }
      if (!alive) this.live.splice(i--, 1);
    }
    void sum;
  }
  now(S, z) { // what a particle looks like at this moment
    const { sum } = V(), e = z.e, q = z.life === Infinity ? 0 : Math.min(1, z.t / z.life), L = z.life === Infinity ? 1 : z.life, sc = e.scale ? e.scale(q) : null; let size = e.even ? Array(3).fill(z.size[0] * (sc ? sc[0] : 1)) : z.size.map((x, i) => x * (sc ? sc[i] : 1)); if (e.sized) size = size.map((x, i) => x * e.sized[i]);
    const tint = e.tint ? e.tint(q).map((x, i) => x * z.tint[i]) : z.tint, rot = z.rot.map((x, i) => x + z.spin[i] * z.t); if (e.rotLife) sum(e.rotLife, q).forEach((x, i) => { rot[i] += x * L; });
    const [cs, rs] = e.div, f = e.frames > 1 ? (e.anyFrame && !e.fps ? z.f : e.first + (e.fps ? Math.floor(z.t * e.fps + z.f) % e.frames : Math.min(e.frames - 1, Math.floor(q * e.frames)))) : z.f, n = Math.abs(cs), fc = n >= 1 ? f % n : 0, fr = n >= 1 ? Math.floor(f / n) : 0;
    const run = e.uvRun ? sum(e.uvRun, q).map(x => x * L) : [0, 0], mr = e.mRun ? sum(e.mRun, q).map(x => x * L) : [0, 0]; let uv = [0, 1].map(i => z.uv[i] + z.go[i] * z.t + run[i] + e.uvAll[i] * S.t); if (e.held) uv = uv.map(x => Math.min(1, Math.max(-1, x)));
    return { q, size, tint, rot, fc, fr, uv, mu: [0, 1].map(i => z.mo[i] + z.mg[i] * z.t + mr[i]), wear: e.wear(q), rx: e.rampX === 3 ? z.r : q, ry: e.rampY === 3 ? z.r : e.rampY === 1 ? q : .5 };
  }
  quad(S, z, into) {
    const { mul, euler } = V(), e = z.e, o = this.now(S, z); if (o.tint[3] <= .002 || !o.size[0]) return; const at = this.at(S, z), cam = this.view, see = cam.at.map((x, i) => x - at[i]), L = e.own ? this.turn(S, z) : N3, back = e.turned ? v => euler(e.turned, v) : v => v, size = o.size; let X, Y;
    if (e.kind === 'quad') { X = mul(L, back(euler(o.rot, [1, 0, 0]))); Y = mul(L, back(euler(o.rot, [0, 1, 0]))); } else if (e.kind === 'ray') { const l = Math.hypot(...z.v); Y = e.along && l > .5 ? mul(this.turn(S, z), z.v.map(x => x / l)) : mul(L, back(euler(o.rot, [0, 0, 1]))); X = cross(Y, see); } else { const d = o.rot[0] * RAD, c = Math.cos(d), s = Math.sin(d); X = cam.right.map((x, i) => x * c + cam.up[i] * s); Y = cam.up.map((x, i) => x * c - cam.right[i] * s); }
    if (e.along && e.kind !== 'ray') { const l = Math.hypot(...z.v); if (l > .5) { const n = mul(this.turn(S, z), z.v.map(x => x / l)); Y = n; X = cross(Y, see); if (e.kind === 'quad') [X, Y] = [Y, X]; if (e.stretch) size[1] *= Math.max(1, l * e.stretch); } }
    const [cs, rs] = e.div, ua = z.ua * RAD, uc = Math.cos(ua), us = Math.sin(ua), [mx, my] = e.mid;
    for (const [x, y] of CORNER) {
      const yy = e.kind === 'ray' ? (y + 1) / 2 : y; let u = x * .5 + .5 - mx, v = -y * .5 + .5 - my; const m0 = u * z.ms[0] + .5 + o.mu[0], m1 = v * z.ms[1] + .5 + o.mu[1]; if (ua) [u, v] = [u * uc - v * us, u * us + v * uc]; u = u * z.us[0] + mx; v = v * z.us[1] + my; if (e.fu) u = 1 - u; if (e.fv) v = 1 - v;
      into.push(at[0] + X[0] * x * size[0] + Y[0] * yy * size[1], at[1] + X[1] * x * size[0] + Y[1] * yy * size[1], at[2] + X[2] * x * size[0] + Y[2] * yy * size[1], (u + o.fc) / cs + o.uv[0], (v + o.fr) / rs + o.uv[1], m0, m1, ...o.tint, o.wear, o.rx, o.ry, 0);
    }
  }
  ribbon(S, m, into) {
    const { sum, mul } = V(), e = m.e, L = m.list; if (L.length < 2) return; const pts = L.map(z => this.at(S, z)), head = L[L.length - 1], total = head.d - L[0].d; if (total < 1) return; let last = null;
    for (let i = L.length - 1; i >= 0; i--) {
      const z = L[i], q = z.life === Infinity ? 0 : Math.min(1, z.t / z.life), far = head.d - z.d; if (e.cut && far > e.cut) break; const n = pts[Math.min(L.length - 1, i + 1)], b = pts[Math.max(0, i - 1)], dir = n.map((x, h) => x - b[h]); if (Math.hypot(...dir) < .01) continue; const side = e.flat ? mul(z.M, V().euler(z.rot, [1, 0, 0])) : cross(dir, this.view.at.map((x, h) => x - pts[i][h])), w = z.size[0] * (e.scale ? e.scale(q)[0] : 1), tint = e.tint ? e.tint(q).map((x, j) => x * z.tint[j]) : z.tint;
      const [cs, rs] = e.div, len = e.tile ? far / e.tile : far / total, u = len / cs + z.uv[0] + (e.uvRun ? sum(e.uvRun, q)[0] * z.life : 0) + z.go[0] * z.t + e.uvAll[0] * S.t, mu = len * z.ms[0] + z.mo[0] + z.mg[0] * z.t, ry = e.rampY === 3 ? z.r : e.rampY === 1 ? q : .5;
      const row = [1, -1].map(k => [...pts[i].map((x, h) => x + side[h] * w * k), u, (k > 0 ? 0 : 1) / rs + z.uv[1] + z.go[1] * z.t, mu, k > 0 ? 0 : 1, ...tint, e.wear(q), q, ry, 0]); if (last) into.push(...last[0], ...last[1], ...row[1], ...last[0], ...row[1], ...row[0]); last = row;
    }
  }
  solid(S, z) { // a particle with a shape of its own
    const { mul, euler } = V(), e = z.e, o = this.now(S, z);
    if (!z.node) {
      if (z.none) return; let g = null; if (e.mesh) { g = this.shapes?.get(e.mesh); if (!g) return; const only = e.parts && g.userData.parts.filter(p => e.parts.includes(tag(p.name))); if (only?.length && only.length < g.userData.parts.length) { g = some(g, only); z.ownGeo = true; } }
      const m = paint(e, !e.mesh); z.node = e.mesh ? new THREE.Mesh(g, m) : (S.body || this.figure)?.wear(m, e.parts, e.always); if (!z.node) { z.none = true; m.dispose(); return; } z.ownGeo ||= !e.mesh && !S.body; z.node.frustumCulled = false; z.node.renderOrder = order(e); if (e.mesh) { z.node.matrixAutoUpdate = false; this.world.add(z.node); }
    }
    const n = z.node, m = n.material, U = m.uniforms; n.visible = dress(e, m) && o.tint[3] > .002 && (!e.worn3 || (S.body || this.figure).shows(e.parts, e.always)); if (!n.visible) return;
    U.tint.value.set(...o.tint); U.wear.value.set(o.wear, o.rx, o.ry, 0); const ua = z.ua * RAD; U.turn.value.set(Math.cos(ua), Math.sin(ua), e.div[0], e.div[1]); U.run.value.set(z.us[0], z.us[1], o.uv[0], o.uv[1]); U.mid.value.set(e.mid[0], e.mid[1], o.fc, o.fr); U.mult.value.set(z.ms[0], z.ms[1], o.mu[0], o.mu[1]); U.eye.value.copy(this.view.eye);
    if (!e.mesh) return; const at = this.at(S, z), L = e.own ? this.turn(S, z) : N3, back = e.turned ? v => euler(e.turned, v) : v => v; let ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(a => mul(L, back(euler(o.rot, a))));
    if (e.face) { const f = this.view.at.map((x, i) => x - at[i]), l = Math.hypot(...f) || 1, F = f.map(x => x / l), X = cross([0, 1, 0], F), Y = cross(F, X), K = [...X, ...Y, ...F]; ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(a => mul(K, euler(o.rot, a))); }
    n.material.uniforms.place.value.set(ax[0][0] * o.size[0], ax[1][0] * o.size[1], ax[2][0] * o.size[2], at[0], ax[0][1] * o.size[0], ax[1][1] * o.size[1], ax[2][1] * o.size[2], at[1], ax[0][2] * o.size[0], ax[1][2] * o.size[1], ax[2][2] * o.size[2], at[2], 0, 0, 0, 1); n.matrixWorldNeedsUpdate = true;
  }
  /* camera: a three.js camera that stands where the picture is taken from */
  draw(camera) {
    const inv = this.world.matrixWorld.clone().invert(), C = new THREE.Matrix4().multiplyMatrices(inv, camera.matrixWorld), c = C.elements, unit = i => { const v = c.slice(i, i + 3), l = Math.hypot(...v) || 1; return v.map(x => x / l); }; // the world mirrors x: right stays right on the screen
    this.view = { at: c.slice(12, 15), right: unit(0), up: unit(4), eye: new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld) }; const groups = new Map();
    for (const S of this.live) for (const m of S.em) { const e = m.e; if (!m.list.length || e.kind === 'none') continue; if (e.kind === 'mesh' || e.kind === 'worn') { m.list.forEach(z => this.solid(S, z)); continue; } if (!e.tex) continue; let g = groups.get(e); if (!g) groups.set(e, g = []); if (e.kind === 'trail') this.ribbon(S, m, g); else m.list.forEach(z => this.quad(S, z, g)); }
    this.sheets.forEach((n, e) => { if (!groups.get(e)?.length) n.visible = false; });
    for (const [e, data] of groups) {
      if (!data.length) continue; let n = this.sheets.get(e); if (!n) { n = new THREE.Mesh(new THREE.BufferGeometry(), paint(e, false, true)); n.frustumCulled = false; n.renderOrder = order(e); this.sheets.set(e, n); this.world.add(n); } if (!(n.visible = dress(e, n.material))) continue;
      const g = n.geometry, size = data.length / 15; if (!g.userData.b || g.userData.b.count < size) { g.dispose(); const b = g.userData.b = new THREE.InterleavedBuffer(new Float32Array(Math.ceil(size * 1.5) * 15), 15); b.setUsage(THREE.DynamicDrawUsage); [['position', 3, 0], ['t', 4, 3], ['c', 4, 7], ['x', 4, 11]].forEach(([k, w, at]) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, w, at))); }
      const b = g.userData.b; b.array.set(data); b.clearUpdateRanges(); b.addUpdateRange(0, data.length); b.needsUpdate = true; g.setDrawRange(0, size);
    }
  }
}
const FLIP = new THREE.Matrix4().makeScale(-1, 1, 1);
const order = e => (e.ground ? -1e5 : 1e4) + e.pass;

/* The figure with every part it has, on the bones of its .glb */
async function figure(id, info, file) {
  const B = await effects(info.char, info.skin), P = B.skin.skinMeshProperties; const [buf, glb] = await Promise.all([got(CD + P.simpleSkin.toLowerCase()).then(r => r.arrayBuffer()), unzipped(file).then(b => { const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); return l.parseAsync(b, ''); })]);
  const X = glb.asset.extras, s = open(buf), k = X.k, swap = X.way === 'xz', names = new Map(); glb.scene.traverse(n => { const k = n.userData.name || n.name; [k, n.name].forEach(x => names.set(tag(x), n)); });
  const node = n => names.get(tag(String(n))) || names.get(tag(THREE.PropertyBinding.sanitizeNodeName(String(n)))), joints = X.joints.map(node), inverse = joints.map((_, i) => { const m = X.ibm.slice(i * 12, i * 12 + 12); return new THREE.Matrix4().set(m[0], m[3], m[6], m[9], m[1], m[4], m[7], m[10], m[2], m[5], m[8], m[11], 0, 0, 0, 1); });
  const geo = new THREE.BufferGeometry(), pos = s.pos.slice(), nor = s.nor.slice(); for (let i = 0; i < pos.length; i += 3) { if (swap) { const a = pos[i], b = nor[i]; pos[i] = pos[i + 2] * k; pos[i + 1] *= k; pos[i + 2] = a * k; nor[i] = nor[i + 2]; nor[i + 2] = b; } else { pos[i] *= -k; pos[i + 1] *= k; pos[i + 2] *= k; nor[i] *= -1; } }
  for (let i = 0; i < s.bones.length; i++) if (s.bones[i] >= joints.length) s.bones[i] = 0;
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(s.uv, 2)); geo.setAttribute('skinIndex', new THREE.BufferAttribute(s.bones, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(s.weights, 4)); geo.setIndex(new THREE.BufferAttribute(s.index, 1));
  const root = glb.scene, skeleton = new THREE.Skeleton(joints, inverse), hidden0 = new Set((P.initialSubmeshToHide || '').split(/\s+/).filter(Boolean).map(tag)), rank = (P.submeshRenderOrder || '').split(/[\s,]+/).map(tag), over = new Map((P.materialOverride || []).map(o => [tag(o.submesh), o])), parts = new Map(), pics = [];
  const skinOf = n => { const o = over.get(tag(n)), M = o && (o.Material || o.material) && B.material(o.Material || o.material); return url(o?.texture || (M?.samplerValues || []).find(x => /diffuse|maintex/i.test(x.textureName || x.TextureName || ''))?.texturePath || P.texture); };
  for (const p of s.parts) {
    const name = tag(p.name), o = over.get(name), mat = o?.Material || o?.material || (!o && P.material), M = mat && B.material(mat), T = M && (M.samplerValues || []).find(x => /^(diffuse_?texture|_?maintex|diffuse|_layertex01)$/i.test(x.textureName || x.TextureName || '')), shader = M?.techniques?.[0]?.passes?.[0]?.shader || '', val = n => M?.paramValues?.find(x => x.name === n)?.value, tex = url(o?.texture || (/^\{/.test(T?.texturePath || '') ? null : T?.texturePath) || P.texture);
    if (/FakeShadow/i.test(shader)) { hidden0.add(name); }
    const pic = picture(tex); pics.push(pic.done); const face = /eye|mouth|brow|lip|blush|emot|tear/i.test(p.name) || (/face/i.test(p.name) && tex !== skinOf('body') && tex !== url(P.texture)), alpha = /Diffuse_Alpha/.test(shader) ? val('Alpha')?.[0] ?? 1 : 1, glass = alpha < 1 || /Glass/i.test(shader);
    const m = new THREE.MeshBasicMaterial({ map: pic.t, side: THREE.DoubleSide, transparent: true, opacity: alpha, alphaTest: .1, depthWrite: !glass }); if (face) { m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -1; }
    const n = new THREE.SkinnedMesh(some(geo, [p]), m); n.name = p.name; n.frustumCulled = false; n.renderOrder = face || glass ? -5 + Math.max(0, rank.indexOf(name)) * .01 : -10; n.bind(skeleton, new THREE.Matrix4()); root.add(n); parts.set(name, { n, p });
  }
  const seen = (only, always) => { for (const [name, x] of parts) if ((!only || only.includes(name)) && (x.n.visible || always.has(name))) return true; return false; };
  return { id, B, root, k, turn: new THREE.Matrix4().makeScale(-1, 1, 1) /* from the client's axes to those of the file */, own: swap ? new THREE.Matrix4().set(-1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1) : new THREE.Matrix4().makeScale(-1, 1, 1) /* the same for the axes of a bone */, clips: new Map(glb.animations.map(a => [a.name, a])), names: X.clips, node, parts, ready: Promise.all(pics), shows: seen,
    dressUp(show, hide) { for (const [name, x] of parts) x.n.visible = show.has(name) || !(hidden0.has(name) || hide.has(name)); },
    wear(m, only, always) { const L = [...parts].filter(([name, x]) => only ? only.includes(name) || always.has(name) : x.n.visible).map(([, x]) => x.p); if (!L.length) return null; const n = new THREE.SkinnedMesh(some(geo, L), m); n.frustumCulled = false; n.bind(skeleton, new THREE.Matrix4()); root.add(n); return n; } };
}

const graph = (char, theme) => once(`graph:${char}/${theme}`, async () => { const d = await json(`${CD}data/characters/${char.toLowerCase()}/animations/${theme}.bin.json`), g = Object.values(d).find(v => v?.__type === 'AnimationGraphData'), M = new Map(Object.entries(g.mClipDataMap)); return { get: k => M.get(k) || M.get(hash(k)) || null, key: k => M.has(k) ? k : hash(k) }; });
/* Seen in recordings of the scene though the file has it only from the second clip on: the rifle Jhin aims with */
const SEEN = { 156002: [[{ mShowSubmeshList: ['FinisherGun'] }, 0, 2.8]] };
/* What happens during a clip of the graph, on one clock: [{ clip, from, to }], events with times in seconds */
function plan(F, G, name) {
  const run = [], events = [], walk = k => { const c = G.get(k); if (!c) return; const from = run.length ? run[run.length - 1].to : 0; let list = c.mClipNameList; if (c.__type === 'SelectorClipData' || c.mSelectorPairDataList) list = [c.mSelectorPairDataList.slice().sort((a, b) => (b.mProbability || 0) - (a.mProbability || 0))[0].mClipName];
    if (list) list.forEach(walk); else { const clip = F.clips.get(F.names[G.key(k)] || F.names[k]) || F.clips.get(k); if (!clip) return; run.push({ clip, from, to: from + Math.round(clip.duration * FPS) / FPS }); }
    const to = run[run.length - 1]?.to ?? from; Object.values(c.mEventDataMap || {}).forEach(e => { const a = from + (e.mStartFrame || 0) / FPS, z = e.mEndFrame > 0 ? Math.min(to, from + e.mEndFrame / FPS) : to; if (a < to + .001) events.push({ e, a, z }); }); };
  walk(name); (SEEN[F.id] || []).forEach(([e, a, z]) => events.push({ e: { __type: 'SubmeshVisibilityEventData', ...e }, a, z }));
  return { run, events: events.sort((x, y) => x.a - y.a), long: run[run.length - 1]?.to || 0 };
}
/* The one it is played on: stands on the joint GameTarget of the scenes that have it */
async function visitor(file) {
  const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder); const glb = await l.parseAsync(await unzipped(file), ''), seat = new THREE.Group(), mixer = new THREE.AnimationMixer(glb.scene); seat.matrixAutoUpdate = false; seat.add(glb.scene);
  glb.scene.traverse(o => { if (!o.isMesh) return; const a = o.material, face = /eye|mouth|brow|lip|blush/i.test(o.name); if (a.map) { a.map.colorSpace = THREE.NoColorSpace; a.map.needsUpdate = true; } o.material = new THREE.MeshBasicMaterial({ map: a.map, color: a.color.clone().convertLinearToSRGB(), side: a.side, transparent: true, alphaTest: Math.max(.1, a.alphaTest) }); o.frustumCulled = false; o.renderOrder = face ? -5 : -10; });
  const c = glb.animations.find(x => /idle/i.test(x.name)) || glb.animations[0]; if (c) mixer.clipAction(c).play(); const skins = []; glb.scene.traverse(o => { if (o.isSkinnedMesh) skins.push(o); });
  // what the scene draws over it: on all of it, whatever its parts are called
  return { seat, mixer, root: glb.scene, shows: () => seat.visible, wear(m) { let first = null; for (const o of skins) { if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals(); const n = new THREE.SkinnedMesh(o.geometry, m); n.frustumCulled = false; n.bind(o.skeleton, o.bindMatrix); if (first) { n.renderOrder = 1e4; first.add(n); } else { first = n; seat.add(n); } } return first; } };
}

/* Everything one of its scenes needs, opened and loaded. info: { char, skin, theme } */
async function prepare(id, info, file, name) {
  const [F, G] = await Promise.all([figure(id, info, file), graph(info.char, info.theme)]), P = plan(F, G, name), n = { pics: [], meshes: [], gone: [], lost: 0, drawn: 0 }, seen = new Set(), missing = [];
  P.events.forEach(x => { if (x.e.__type === 'ParticleEventData') { x.sys = F.B.get(x.e.mEffectKey); if (x.sys) need(F.B, x.sys, n, seen); else missing.push(x.e.mEffectKey); } });
  const shapes = new Map(), pics = n.pics.map(p => picture(...p).done); await Promise.all([F.ready, ...pics, ...[...new Set(n.meshes)].map(u => shape(u).then(g => shapes.set(u, g)).catch(() => missing.push(u)))]); return { F, P, shapes, lost: n.lost, gone: n.gone, drawn: n.drawn, missing };
}

/* The finishing scene on a canvas over the whole picture. Resolves to { long, start(onEnd), at(seconds), stop() } */
async function finisher(host, id, info, file, foe) {
  const [R, V2] = await Promise.all([prepare(id, info, file, 'Finisher'), foe ? visitor(foe).catch(() => null) : null]), { F, P } = R, spot = F.node('GameTarget'); if (!P.long) throw new Error('no scene'); const canvas = document.createElement('canvas'); canvas.className = 'tac-show'; host.append(canvas); let r;
  try { r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: true, powerPreference: 'high-performance' }); } catch (x) { canvas.remove(); throw x; } r.outputColorSpace = THREE.LinearSRGBColorSpace; r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.setClearColor(0, 1); r.sortObjects = true;
  const scene = new THREE.Scene(), world = new THREE.Group(), camera = new THREE.PerspectiveCamera(35, 16 / 9, .01, 4000), mixer = new THREE.AnimationMixer(F.root); world.matrixAutoUpdate = false; world.matrix.makeScale(F.k, F.k, F.k).premultiply(F.turn); scene.add(F.root, world); const fx = new Effects(world, F.B, F); fx.shapes = R.shapes; if (V2 && spot) scene.add(V2.seat);
  const size = () => { const w = host.clientWidth || 1280, h = host.clientHeight || 720; r.setSize(w, h, false); camera.aspect = w / h; }; size(); const watch = new ResizeObserver(size); watch.observe(host);
  const cams = []; for (let i = 1; i < 12; i++) { const c = [`camera_00${i}`, `finisher_camera_00${i}`].map(n => { let hit = null; F.root.traverse(o => { const m = (o.userData.name || o.name).toLowerCase(); if (!hit && (m === n || m.endsWith('_' + n)) && !/fov/.test(m)) hit = o; }); return hit; }).find(Boolean); if (c) cams[i - 1] = c; } const one = F.node('GameCamera'), M = new THREE.Matrix4(), W = new THREE.Matrix4(), MIRROR = F.turn, LOOK = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeScale(-1, 1, 1).premultiply(F.own)), q = new THREE.Quaternion(), p = new THREE.Vector3(), z = new THREE.Vector3();
  const seat = n => () => { if (!n) return { M: N3, at: [0, 0, 0] }; W.copy(n.matrixWorld).decompose(p, q, z); M.makeRotationFromQuaternion(q).premultiply(MIRROR).multiply(F.own); const e = M.elements; return { M: [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]], at: p.applyMatrix4(MIRROR).divideScalar(F.k).toArray(), by: z.toArray() }; };
  let t = 0, cur = null, raf = 0, dead = false; const running = new Map();
  function pose(time) {
    const i = Math.max(0, P.run.findIndex(x => time < x.to - 1e-6)), at = time >= P.long ? P.run.length - 1 : i, x = P.run[at]; if (cur !== x) { mixer.stopAllAction(); const a = mixer.clipAction(x.clip); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; a.play(); cur = x; } mixer.clipAction(x.clip).time = Math.min(x.clip.duration, time - x.from); mixer.update(0);
    const show = new Set(), hide = new Set(), snaps = []; for (const { e, a, z } of P.events) if (time >= a - 1e-6 && time < z - 1e-6) { if (e.__type === 'SubmeshVisibilityEventData') { (e.mHideSubmeshList || []).forEach(n => { hide.add(tag(n)); show.delete(tag(n)); }); (e.mShowSubmeshList || []).forEach(n => { show.add(tag(n)); hide.delete(tag(n)); }); } else if (e.__type === 'JointSnapEventData') snaps.push(e); } F.dressUp(show, hide);
    F.root.updateMatrixWorld(true); snaps.forEach(e => { const a = F.node(e.mJointNameToOverride), b = F.node(e.mJointNameToSnapTo); if (a?.parent && b) { M.copy(a.parent.matrixWorld).invert().multiply(b.matrixWorld).decompose(a.position, a.quaternion, z); a.updateMatrixWorld(true); } });
    const c = cams[at] || one || cams[0]; if (c) { c.matrixWorld.decompose(camera.position, camera.quaternion, z); camera.quaternion.multiply(LOOK); const f = c.children.find(n => /fov/i.test(n.userData.name || n.name)) || F.node('GameFov'); const d = f ? f.position.length() : 0; if (d > .2) camera.fov = Math.min(150, d / F.k / 10); /* its distance: ten times the angle from top to bottom in degrees (229, 322.75, 441 … are 50, 35, 25 mm lenses) */ camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); }
    if (V2 && spot) { V2.seat.matrix.copy(spot.matrixWorld).multiply(F.own).multiply(FLIP); V2.seat.visible = Math.abs(V2.seat.matrix.determinant()) > 1e-9; V2.mixer.setTime(time); V2.root.visible = !fx.live.some(s => s.body && s.em.some(m => m.e.worn3 && m.e.rim && m.list.length)); /* seen through: only the coat the scene gives it */ }
  }
  function advance(dt) {
    const to = Math.min(P.long, t + dt); pose(to);
    for (const x of P.events) { if (!x.sys) continue; const on = running.get(x); if (!on && to >= x.a - 1e-6 && t <= x.z && !x.did) { x.did = true; const L = x.e.mParticleEventDataPairList?.length ? x.e.mParticleEventDataPairList : [{}]; running.set(x, L.map(b => { const n = b.mBoneName ? F.node(b.mBoneName) : null, s = fx.play(x.sys, seat(n)); if (s && n && n === spot && V2) s.body = V2; return s; }).filter(Boolean)); } if (on && to >= x.z - 1e-6) { on.filter(s => !s.body).forEach(s => fx.end(s, x.z >= P.long - .001 ? false : true)); running.delete(x); } }
    fx.step(to - t); t = to;
  }
  const paintNow = () => { scene.updateMatrixWorld(true); fx.draw(camera); r.render(scene, camera); };
  const stop = () => { if (dead) return; dead = true; cancelAnimationFrame(raf); watch.disconnect(); fx.clear(); scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) return; if (o.isSkinnedMesh) { o.geometry.dispose(); o.material.dispose(); } }); r.dispose(); r.forceContextLoss(); canvas.remove(); };
  advance(0); r.compile(scene, camera); return { pose, paintNow, long: P.long, lost: R.lost, gone: R.gone, drawn: R.drawn, missing: R.missing, stop, fx, F, P,
    at(s) { while (t < s - 1e-6) advance(Math.min(1 / 30, s - t)); paintNow(); return { t, camera }; },
    start(onEnd) { let was = performance.now(); const tick = now => { if (dead) return; if (!canvas.isConnected) return stop(); let dt = Math.min(.25, (now - was) / 1000); was = now; while (dt > 0) { const d = Math.min(1 / 30, dt); advance(d); dt -= d; } paintNow(); if (t >= P.long) { onEnd?.(); return; } raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); } };
}
window.TFT_SHOW = { finisher, prepare, figure, effects, graph, plan, Effects };
