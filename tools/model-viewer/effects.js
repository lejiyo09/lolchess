/* The mythic tacticians' own effects and the scene in which they finish an opponent off, played from the client's own definitions:
     data/characters/<name>/skins/skinN.bin.json          every effect (VfxSystemDefinitionData), the parts of the figure and their materials
     data/characters/<name>/animations/<theme>.bin.json   which clips a scene is made of, and at which frame which effect starts on which bone and which part shows
     assets/…/<theme>.skn and the .skn props              the figure with all its parts, and the scenery
   They and all pictures, bones, motions and cameras (rig.js) are read from CommunityDragon.
   Not drawn: screen filters (blur, distortion).
   Everything is worked out in the client's space (its units, x to the other side); the group `world` turns that into the space of the bones. */
import * as THREE from 'three';
import { Rig } from './rig.js';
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
/* A mesh without bones (.scb), in the same form */
function solidMesh(buf) {
  const v = new DataView(buf); if (new TextDecoder().decode(new Uint8Array(buf, 0, 8)) !== 'r3d2Mesh') throw new Error('scb'); const major = v.getUint16(8, true), minor = v.getUint16(10, true); let o = 140;
  const nv = v.getUint32(o, true), nf = v.getUint32(o + 4, true); o += 36; let coloured = 0; if (major === 3 && minor === 2) { coloured = v.getUint32(o, true); o += 4; }
  const at = o; o += nv * 12 + (coloured ? nv * 4 : 0) + 12; const pos = new Float32Array(nf * 9), uv = new Float32Array(nf * 6), index = new Uint32Array(nf * 3), f = k => v.getFloat32(k, true);
  for (let i = 0; i < nf; i++, o += 100) for (let k = 0; k < 3; k++) { const n = v.getUint32(o + k * 4, true), j = i * 3 + k; pos.set([f(at + n * 12), f(at + n * 12 + 4), f(at + n * 12 + 8)], j * 3); uv.set([f(o + 76 + k * 4), f(o + 88 + k * 4)], j * 2); index[j] = j; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals(); return { parts: [{ name: 'all', first: 0, start: 0, count: nf * 3 }], index, pos, nor: g.attributes.normal.array, uv };
}
/* 'ring:r0:y0:r1:y1': a band around the upright axis (a waveform that runs round a stage, a wall of light), the picture once around it, its top at r1 */
function band(u) {
  const [r0, y0, r1, y1] = u.split(':').slice(1).map(Number), N = 72, pos = [], nor = [], uv = [], index = []; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(c * r0, y0, s * r0, c * r1, y1, s * r1); nor.push(0, 1, 0, 0, 1, 0); uv.push(i / N, 1, i / N, 0); if (i < N) { const k = i * 2; index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }
  const g = new THREE.BufferGeometry(); [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]].forEach(([k, a, n]) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n))); g.setIndex(index); g.userData.parts = [{ name: 'all', first: 0, start: 0, count: index.length }]; return g;
}
/* 'fan:r0:r1:degrees': a flat sector that opens forward, the picture's width along the angle, its top at the rim */
function fan(u) {
  const [r0, r1, deg] = u.split(':').slice(1).map(Number), N = 48, pos = [], nor = [], uv = [], index = []; for (let i = 0; i <= N; i++) { const a = (i / N - .5) * deg * RAD, s = Math.sin(a), c = Math.cos(a); pos.push(s * r1, 0, c * r1, s * r0, 0, c * r0); nor.push(0, 1, 0, 0, 1, 0); uv.push(i / N, 0, i / N, 1); if (i < N) { const k = i * 2; index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }
  const g = new THREE.BufferGeometry(); [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]].forEach(([k, a, n]) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n))); g.setIndex(index); g.userData.parts = [{ name: 'all', first: 0, start: 0, count: index.length }]; return g;
}
/* '….skn#Part:85,86@x,y,z': of one part of a figure only what hangs on these bones, x, y, z becoming the middle: half a pair of scissors */
const piece = u => { const [f, how] = u.split('#'), [what, mid] = how.split('@'), [name, list] = what.split(':'), on = new Set(list.split(',').map(Number)), o = mid.split(',').map(Number);
  return shape(f).then(g => { const p = g.userData.parts.find(x => tag(x.name) === tag(name)), I = g.attributes.skinIndex, W = g.attributes.skinWeight, own = v => { let k = 0; for (let j = 1; j < 4; j++) if (W.array[v * 4 + j] > W.array[v * 4 + k]) k = j; return on.has(I.array[v * 4 + k]); }, out = []; for (let i = p.start; i < p.start + p.count; i += 3) { const t = [0, 1, 2].map(k => g.index.array[i + k]); if (own(t[0])) out.push(...t); }
    const n = new THREE.BufferGeometry(); n.setAttribute('position', g.attributes.position.clone().applyMatrix4(new THREE.Matrix4().makeTranslation(-o[0], -o[1], -o[2]))); n.setAttribute('normal', g.attributes.normal); n.setAttribute('uv', g.attributes.uv); n.setIndex(new THREE.BufferAttribute(new Uint32Array(out), 1)); n.userData.parts = [{ name: 'all', first: 0, start: 0, count: out.length }]; return n; }); };
const shape = u => once(u, async () => {
  if (u.startsWith('ring:')) return band(u); if (u.startsWith('fan:')) return fan(u); if (u.includes('#')) return piece(u);
  const s = (/\.sc[bo]$/.test(u) ? solidMesh : open)(await got(u).then(r => r.arrayBuffer())), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(s.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(s.uv, 2)); g.setIndex(new THREE.BufferAttribute(s.index, 1)); if (s.bones) { g.setAttribute('skinIndex', new THREE.BufferAttribute(s.bones, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(s.weights, 4)); } g.userData.parts = s.parts; return g;
});
/* Some parts of a geometry as one of their own; it shares the vertices */
/* Its vertices belong to the whole mesh: only the list of triangles goes */
const free = g => { Object.keys(g.attributes).forEach(k => g.deleteAttribute(k)); g.dispose(); };
const some = (g, parts) => { const own = new THREE.BufferGeometry(), all = g.index.array; for (const k in g.attributes) own.setAttribute(k, g.attributes[k]); const out = new Uint32Array(parts.reduce((n, p) => n + p.count, 0)); let at = 0; parts.forEach(p => { out.set(all.subarray(p.start, p.start + p.count), at); at += p.count; }); own.setIndex(new THREE.BufferAttribute(out, 1)); own.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); return own; };

const pictures = new Map(), blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
/* Pictures no longer needed; those that a tactician wears stay */
const held = new Set(), hold = l => l.forEach(u => held.add(u));
function forget(l) { for (const u of new Set(l)) { if (held.has(u)) continue; for (const k of [u, '|' + u]) { const e = pictures.get(k); if (e) { e.t.dispose(); pictures.delete(k); } } const p = memo.get('img:' + u); if (p) { memo.delete('img:' + u); p.then(im => im.close?.(), () => {}); } } }
/* Pictures of the new client that lie on black and have no transparency of their own: how bright they are says how much they cover */
async function bare(im) {
  const c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height), p = d.data; let dark = false; for (let i = 0; i < p.length; i += 4) { if (p[i + 3] < 250) return im; if (p[i] + p[i + 1] + p[i + 2] < 12) dark = true; } if (!dark) return im;
  for (let i = 0; i < p.length; i += 4) { const a = Math.max(p[i], p[i + 1], p[i + 2]); p[i + 3] = a; if (a) { p[i] = p[i] / a * 255; p[i + 1] = p[i + 1] / a * 255; p[i + 2] = p[i + 2] / a * 255; } } return createImageBitmap(d, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}
function picture(u, clamp) { // one texture for each way of repeating; .bad when there is none
  if (!u) return null; const k = (clamp ? '|' : '') + u; if (pictures.has(k)) return pictures.get(k);
  const t = new THREE.Texture(); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.anisotropy = 4; const e = { t, ok: false, bad: false }; pictures.set(k, e);
  e.done = once('img:' + u, () => got(u).then(r => r.blob()).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then(im => /gamefeatures/.test(u) ? bare(im) : im)).then(im => { t.image = im; t.needsUpdate = true; e.ok = true; }, () => { e.bad = true; }); return e;
}

const FS = `precision highp float;varying vec4 vt,vc,vx;varying vec3 vn,vw;uniform sampler2D a,m,w,r,l;uniform vec4 has,mixer,fe,rim;uniform vec3 eye;uniform float add,cut,opaque,edge;
  void main(){vec4 q=texture2D(a,vt.xy);if(has.w>0.)q.rgb=texture2D(l,vec2(clamp(q.r,.01,.99),.5)).rgb;if(has.x>0.)q*=texture2D(m,vt.zw);q*=vc;if(has.z>0.)q*=texture2D(r,vx.yz);
  if(edge>0.){float f=1.-abs(dot(normalize(vn),normalize(eye-vw)));if(edge>1.)f=f*f*f*f*f; /* on a figure only its very outline, as in the recordings of Gwen */ f=rim.a+(1.-rim.a)*f;q.rgb+=rim.rgb*f;}
  if(has.y>0.){float e=dot(texture2D(w,vt.xy),mixer);q.a*=vx.x<=0.?1.:clamp((e-vx.x)/max(fe.x,.004),0.,1.);q.a*=clamp((vx.x+fe.z-e)/max(fe.y,.004),0.,1.);}
  q.a=clamp(q.a,0.,1.);if(q.a<=cut)discard;if(opaque>0.)gl_FragColor=vec4(q.rgb,1.);else if(add>2.5)gl_FragColor=vec4(q.rgb*min(1.,q.a/max(vc.a,.01)),q.a);else if(add>1.5)gl_FragColor=vec4(q.rgb*q.a,0.);else gl_FragColor=vec4(q.rgb*q.a,add>.5?0.:q.a);}`;
const QUAD = `attribute vec4 t,c,x;varying vec4 vt,vc,vx;varying vec3 vn,vw;void main(){vt=t;vc=c;vx=x;vn=vec3(0.,0.,1.);vw=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const MESH = `uniform vec4 tint,wear,run,mid,mult,turn;uniform mat4 place;uniform float behind,swell,twist;varying vec4 vt,vc,vx;varying vec3 vn,vw;
  #include <common>
  #include <skinning_pars_vertex>
  void main(){vec2 p=(uv-mid.xy)*run.xy;p=vec2(p.x*turn.x-p.y*turn.y,p.x*turn.y+p.y*turn.x)+mid.xy;vec2 h=uv-.5;h=vec2(h.x*cos(twist)-h.y*sin(twist),h.x*sin(twist)+h.y*cos(twist));vt=vec4((p+mid.zw)/turn.zw+run.zw,h*mult.xy+.5+mult.zw);vc=tint;vx=wear;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #ifdef USE_SKINNING
  transformed*=swell;vec4 g=modelMatrix*vec4(transformed,1.);vn=mat3(modelMatrix)*objectNormal;
  #else
  vec4 g=modelMatrix*place*vec4(transformed,1.);vn=mat3(modelMatrix)*mat3(place)*objectNormal;
  #endif
  vw=g.xyz;vec4 u=viewMatrix*g;gl_Position=projectionMatrix*u;if(behind!=0.){vec4 q=projectionMatrix*(u-vec4(0.,0.,behind,0.));gl_Position.z=q.z/q.w*gl_Position.w;}}`;
/* How an emitter is painted. Numbers of the client: 1 over, 2 screen, 3 solid, 5 with its colour already weighed (alpha only covers), everything else added */
function paint(e, skinned, quad) {
  const solid = e.blend === 3, m = new THREE.ShaderMaterial({ vertexShader: quad ? QUAD : MESH, fragmentShader: FS, transparent: true, depthWrite: solid, depthTest: !e.over, side: quad || e.both || e.mark === 1 ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: { a: { value: blank }, m: { value: blank }, w: { value: blank }, r: { value: blank }, l: { value: blank }, has: { value: new THREE.Vector4() }, mixer: { value: new THREE.Vector4(...e.mix) }, fe: { value: new THREE.Vector4(e.wIn, e.wOut, e.wide, 0) }, add: { value: e.blend === 1 || solid ? 0 : e.blend === 5 ? 3 : 1 }, cut: { value: e.cutAlpha }, opaque: { value: +solid }, eye: { value: new THREE.Vector3() }, edge: { value: e.rim ? e.worn3 || e.fine ? 2 : 1 : 0 }, rim: { value: new THREE.Vector4(...(e.rim ? e.rim.c : [0, 0, 0, 0])) },
      tint: { value: new THREE.Vector4(1, 1, 1, 1) }, wear: { value: new THREE.Vector4() }, run: { value: new THREE.Vector4(1, 1, 0, 0) }, mid: { value: new THREE.Vector4(.5, .5, 0, 0) }, mult: { value: new THREE.Vector4(1, 1, 0, 0) }, turn: { value: new THREE.Vector4(1, 0, 1, 1) }, place: { value: new THREE.Matrix4() }, twist: { value: 0 }, behind: { value: skinned ? Math.max(0, e.behind) : 0 }, swell: { value: skinned ? e.grown : 1 } } });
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
/* The steady number of a value */
const born0 = (v, none = 1) => { const c = v?.constantValue ?? v?.dynamics?.values?.[0] ?? none; return Array.isArray(c) ? c[0] : c; };
const effects = (char, skin) => once(`fx:${char}/${skin}`, async () => define(await json(`${CD}data/characters/${char.toLowerCase()}/skins/skin${skin}.bin.json`)));
function define(d) {
  const all = new Map(Object.entries(d).map(([k, v]) => [k.toLowerCase(), v])), keys = new Map(), made = new Map(), names = new Map();
  for (const [k, v] of all) { if (v?.__type === 'ResourceResolver') for (const x in v.resourceMap || {}) keys.set(x.toLowerCase(), String(v.resourceMap[x]).toLowerCase()); if (v?.__type === 'VfxSystemDefinitionData') { names.set(v.particleName.toLowerCase(), k); names.set(hash(v.particlePath || ''), k); } }
  const moves = x => x.primitive?.mMesh?.mMeshName && (x.primitive.mMesh.mAnimationName || x.primitive.mMesh.mAnimationVariants); /* a prop with a motion of its own */
  const more = x => {
    if (x.CustomMaterial) { // drawn by a program of its own: those that only show a picture are drawn with it, not the shadows on the ground and the blurs
      const k = String(x.CustomMaterial.Material), M = all.get(k.toLowerCase()) || all.get(hash(k)), way = M?.techniques?.[0]?.passes?.[0], T = (M?.samplerValues || []).find(y => /^(diffuse_texture|_layertex01)$/i.test(y.TextureName || ''));
      if (!T?.texturePath || !/TFT_Sketchy|_Bloom|Diffuse_Alpha_mult/i.test(way?.shader || '')) return null; x = { ...x, texture: T.texturePath, blendMode: way.blendEnable ? 1 : 3 };
    }
    const e = V().emitter(x, true); if (!e) return null; const p = x.primitive || {}, mesh = p.mMesh || {}, kind = p.__type || ''; const file = mesh.mMeshName || mesh.mSimpleMeshName; if (kind === 'VfxPrimitiveMesh' && !file) return null;
    e.mesh = kind === 'VfxPrimitiveMesh' ? (/^(ring|fan):/.test(file) ? '' : CD) + file.toLowerCase() : null; e.worn3 = kind === 'VfxPrimitiveAttachedMesh'; if (e.worn3 && mesh.mSimpleMeshName) return null; if (e.mesh) e.kind = 'mesh'; if (e.worn3) { e.kind = 'worn'; if (mesh.mMeshName) return null; }
    const go = e.mesh && moves(x) && (mesh.mAnimationName || mesh.mAnimationVariants?.[0]); e.motion = go ? CD + go.toLowerCase() : null; e.bones = go && mesh.mMeshSkeletonName ? CD + mesh.mMeshSkeletonName.toLowerCase() : null; if (e.motion && !e.bones) e.motion = null;
    e.joints = x.childParticleSetDefinition?.boneToSpawnAt || null; e.passes = !!((x.childParticleSetDefinition?.ParentInheritanceDefinition?.Mode || 0) & 16); e.parts = mesh.mSubmeshesToDraw?.map(tag) || null; e.always = new Set((mesh.mSubmeshesToDrawAlways || []).map(tag)); e.face = !!(p.AlignPitchToCamera || p.AlignYawToCamera);
    e.blend = x.blendMode ?? 4; e.over = !!((x.miscRenderFlags || 0) & 1); e.both = !!x.disableBackfaceCull; e.cutAlpha = x.stencilMode === 1 && !x.alphaRef ? -1 /* a mask counts where it is seen through, too */ : (x.alphaRef ?? 5) / 255; e.own = x.isLocalOrientation !== 0 && x.isLocalOrientation !== false || !!x.particleIsLocalOrientation; e.turned = x.rotationOverride; e.moved = x.translationOverride; e.sized = x.scaleOverride; e.mid = x.uvTransformCenter || [.5, .5]; e.held = x.uvScrollClamp; e.mark = x.stencilMode || 0; e.ref = x.stencilRef || (x.StencilReferenceId ? 1 + [...String(x.StencilReferenceId)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 253, 7) : 0); e.dumb = !!x.WriteAlphaOnly;
    e.behind = x['{cb13aff1}'] || 0; e.grown = born0(x.birthScale0); e.turning = born0(x.birthUvRotateRate, 0); e.mTurning = born0(x.textureMult?.birthUvRotateRateMult, 0);
    e.fine = !!x.FineRim; e.path = x.Path ? V().value(x.Path, 3, [0, 0, 0]) : null; e.way = x.Heading ? V().value(x.Heading, 3, [0, 0, 0]) : null; /* where it is and how it is turned over its life, on top of the rest (tools/bake_ionic_boom.py) */ e.go = x.velocity ? V().value(x.velocity, 3, [0, 0, 0]) : null; e.tail = typeof x.emitterLinger === 'number' ? x.emitterLinger : 0; const f = x.reflectionDefinition; e.rim = f?.fresnelColor && (kind === 'VfxPrimitiveMesh' || e.worn3) && f.fresnelColor[3] !== 0 /* switched off */ && f.fresnelColor.slice(0, 3).some(c => c > .01) ? { c: [...f.fresnelColor.slice(0, 3).map(c => c * (f.fresnelColor[3] ?? 1)), Math.min(1, f.fresnel ?? 1)] } : null;
    const er = x.alphaErosionDefinition; if (er?.erosionMapName && !er.erosionDriveCurve) e.wear = () => 1e-4; /* not wearing away: only where its map is black there is nothing */ if (/default/i.test(e.pal || '')) e.pal = null; if (x.colorLookUpTypeX === 3) e.rampX = 3; return e;
  };
  const get = k => { let id = String(k || '').toLowerCase(); id = all.get(id)?.__type === 'VfxSystemDefinitionData' ? id : keys.get(id) || keys.get(hash(id)) || names.get(id); if (!id || all.get(id)?.__type !== 'VfxSystemDefinitionData') id = names.get(id) || names.get(hash(id || '')) || id; const v = all.get(id); if (v?.__type !== 'VfxSystemDefinitionData') return null;
    if (!made.has(id)) { const T = v.transform, M = T ? [].concat(...(Array.isArray(T[0]) ? T : [0, 4, 8, 12].map(i => T.slice(i, i + 4)))) : null; made.set(id, { name: v.particleName, grows: !!v.scaleDynamicallyWithAttachedBone, M, list: [...(v.complexEmitterDefinitionData || []), ...(v.simpleEmitterDefinitionData || [])].map(more).filter(Boolean) }); } return made.get(id); };
  const skinData = [...all.values()].find(v => v?.__type === 'SkinCharacterDataProperties'); return { all, get, skin: skinData, material: k => all.get(String(k).toLowerCase()) || all.get(hash(k)) };
}
const need = (B, s, out = { pics: [], meshes: [], props: [], gone: [], lost: 0, drawn: 0 }, seen = new Set()) => { if (!s || seen.has(s)) return out; seen.add(s); out.drawn += s.list.length; s.list.forEach(e => { [[e.tex, e.clamp], [e.mult, e.mClamp], [e.worn, e.clamp], [e.ramp, true], [e.pal, true]].forEach(p => p[0] && out.pics.push(p)); if (e.mesh) out.meshes.push(e.mesh); if (e.motion) out.props.push(e); e.kids.forEach(k => need(B, B.get(k), out, seen)); }); return out; };

/* Plays effects inside `world`. o.figure: { meshOf(part names | null, always) → SkinnedMesh to wear a material, shows(name) }  */
const N3 = [1, 0, 0, 0, 1, 0, 0, 0, 1], CORNER = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]], lerp = (a, b, k) => a + (b - a) * k;
const cross = (p, q) => { const c = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = Math.hypot(...c) || 1; return c.map(x => x / l); };
const times = (a, b) => { const o = []; for (let c = 0; c < 3; c++) o.push(...V().mul(a, b.slice(c * 3, c * 3 + 3))); return o; };
const PLACE = new THREE.Matrix4();
class Effects {
  constructor(world, B, figure) { Object.assign(this, { world, B, figure, live: [], sheets: new Map(), view: null }); }
  /* where() → { M: three columns, at } in the client's space. Returns the running system */
  play(sys, where, depth = 0, k = 1) { // k: as large as the particle that sets it off, times that
    if (!sys || this.live.length > 260) return null; const S = { sys, where, depth, k, t: 0, stop: false, em: sys.list.map(e => ({ e, left: 0, made: 0, list: [] })) }, w = this.seat(S); S.M = w.M; S.at = w.at; S.was = w.at; S.by = w.by; this.live.push(S); return S;
  }
  seat(S) { let w = S.where() || { M: S.M || N3, at: S.at || [0, 0, 0] }, T = S.sys.M; if (S.sys.grows && w.by) w = { M: w.M.map((x, i) => x * w.by[Math.floor(i / 3)]), at: w.at }; if (!T) return w; const M = [T[0], T[1], T[2], T[4], T[5], T[6], T[8], T[9], T[10]], at = V().mul(w.M, [T[12], T[13], T[14]]); return { M: times(w.M, M), at: w.at.map((x, i) => x + at[i]), by: w.by }; }
  end(S, now) { S.stop = true; S.em.forEach(m => { m.list = m.list.filter(z => { if (!now && !(z.life === Infinity || z.life >= 5 && z.e.single)) return true; this.drop(z); return false; }); }); (S.kids || []).forEach(k => this.end(k, now)); }
  drop(z) { if (z.node) { z.node.removeFromParent(); z.node.material.dispose(); if (z.ownGeo) free(z.node.geometry); z.rig?.skeleton.dispose(); z.rig = z.node = null; } }
  clear() { this.live.forEach(S => S.em.forEach(m => m.list.forEach(z => this.drop(z)))); this.live.length = 0; this.sheets.forEach(s => { s.removeFromParent(); s.geometry.dispose(); s.material.dispose(); }); this.sheets.clear(); }
  spawn(S, m, late = 0) {
    const { born, about, mul, euler } = V(), e = m.e, q = e.time === Infinity ? 0 : Math.min(1, Math.max(0, (S.t - e.wait) / (e.time || 1))); let p = born(e.off, q), v = born(e.vel, q);
    if (e.shape === 'Box' && e.size) p = p.map((x, i) => x + (Math.random() - .5) * 2 * e.size[i]); else if (e.shape === 'Sphere' || e.shape === 'Cylinder') { const g = Math.random() * 6.283, y = e.shape === 'Sphere' ? Math.random() * 2 - 1 : 0, r = Math.sqrt(1 - y * y), n = [Math.cos(g) * r, y, Math.sin(g) * r]; p = p.map((x, i) => x + n[i] * e.radius + (i === 1 && e.height ? Math.random() * e.height : 0)); if (!v[0] && !v[2] && v[1] && e.shape === 'Sphere') v = n.map(x => x * v[1]); }
    e.turn.forEach(([ang, axis]) => { const d = born(ang, q); p = about(axis, d, p); v = about(axis, d, v); }); const b = e.pos(q); p = p.map((x, i) => x + b[i]);
    if (e.sized) p = p.map((x, i) => x * e.sized[i]); if (e.turned) { p = euler(e.turned, p); v = euler(e.turned, v); } if (e.moved) p = p.map((x, i) => x + e.moved[i]);
    const life = born(e.life, q), z = { e, t: late, stay: S.body && e.single && e.worn3 /* the coat of the beaten one stays on, as in the client */, life: life < 0 ? Infinity : Math.max(.001, life), off: p, M: S.M, home: S.at, bind: Math.min(1, Math.max(0, e.bind(0))), v, drag: e.drag(q), rot: born(e.rot, q), spin: born(e.spin, q), size: S.k === 1 ? born(e.scale0, q) : born(e.scale0, q).map(x => x * S.k), tint: born(e.tint0, q), uv: born(e.uvOff, q), go: born(e.uvGo, q), us: born(e.uvScale, q), ua: born(e.uvTurn, q), mo: born(e.mOff, q), mg: born(e.mGo, q), ms: born(e.mScale, q), f: e.first + (e.anyFrame ? Math.floor(Math.random() * e.frames) : 0), r: Math.random(), orbit: e.hasOrbit ? born(e.orbit, q) : null };
    if (e.kind === 'trail') { const l = m.list[m.list.length - 1], a = this.at(S, z); z.d = l ? l.d + Math.hypot(...a.map((x, i) => x - l.p[i])) : 0; z.p = a; }
    m.list.push(z); m.made++; if (m.list.length > 400) this.drop(m.list.shift());
    if (e.kids.length && S.depth < 5) e.kids.forEach((k, i) => { const b = e.joints?.[Math.min(i, e.joints.length - 1)], here = () => ({ M: this.tilt(S, z), at: this.at(S, z) }), s = this.play(this.B.get(k), b ? () => this.joint(S, z, b) || here() : here, S.depth + 1, this.heirs && e.passes ? S.k * (z.size[0] || 1) : S.k); if (s) { s.until = z.life === Infinity ? null : z.life; (S.kids ||= []).push(s); } });
  }
  at(S, z) { const mul = V().mul, way = z.e.path?.(z.life === Infinity ? 0 : Math.min(1, z.t / z.life)), o = way ? z.off.map((x, i) => x + way[i]) : z.off, off = S.k === 1 ? o : o.map(x => x * S.k), a = mul(z.M, off), k = z.bind; if (!k) return a.map((x, i) => x + z.home[i]); const b = mul(S.M, off); return a.map((x, i) => lerp(x + z.home[i], b[i] + S.at[i], k)); }
  turn(S, z) { return z.bind > .5 ? S.M : z.M; }
  /* What a particle sets off is turned as the particle is */
  tilt(S, z) { const { euler } = V(), r = this.now(S, z).rot, L = z.e.own ? this.turn(S, z) : N3; return r.some(x => x) ? times(L, [...euler(r, [1, 0, 0]), ...euler(r, [0, 1, 0]), ...euler(r, [0, 0, 1])]) : L; }
  step(dt) {
    const { sum, euler } = V();
    for (let i = 0; i < this.live.length; i++) {
      const S = this.live[i], w = this.seat(S); S.was = S.at; S.at = w.at; S.M = w.M; S.pace = dt > 0 ? (S.pace || 0) * .5 + Math.hypot(...S.at.map((x, h) => x - S.was[h])) / dt * .5 : 0; S.t += dt; if (S.until != null && S.t >= S.until && !S.stop) this.end(S); /* what stands there all along goes with it; smoke may drift away */ let alive = false;
      for (const m of S.em) {
        const e = m.e, t = S.t - e.wait, on = !S.stop && t >= 0 && t <= e.time; if (!S.stop && t < 0) alive = true;
        if (on || (!S.stop && !m.made && t >= 0)) { if (e.single) { if (!m.made) this.spawn(S, m, Math.min(t, dt)); } else { const n0 = e.rate(e.time === Infinity ? 0 : Math.min(1, t / (e.time || 1))), n1 = e.swift ? n0 + Math.min(300, Math.max(0, e.swift[0] * S.pace + e.swift[1])) : n0, n = n1 > 1e6 ? 400 : n1; if (!m.made) { m.left = 0; this.spawn(S, m, Math.min(t, dt)); } m.left += n * dt; const k = Math.min(40, Math.floor(m.left)); m.left -= Math.floor(m.left); const at = S.at; for (let j = 0; j < k; j++) { const x = (j + 1) / k; S.at = at.map((y, h) => lerp(S.was[h], y, x)); this.spawn(S, m, dt * (1 - x)); } S.at = at; } alive ||= e.time !== Infinity || !S.stop; }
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
    const tint = e.tint ? e.tint(q).map((x, i) => x * z.tint[i]) : z.tint, rot = z.rot.map((x, i) => x + z.spin[i] * z.t); if (e.rotLife) sum(e.rotLife, q).forEach((x, i) => { rot[i] += x * L; }); if (e.way) e.way(q).forEach((x, i) => { rot[i] += x; });
    const [cs, rs] = e.div, f = e.frames > 1 ? (e.anyFrame && !e.fps ? z.f : e.first + (e.fps ? Math.floor(z.t * e.fps + z.f) % e.frames : Math.min(e.frames - 1, Math.floor(q * e.frames)))) : z.f, n = Math.abs(cs), fc = n >= 1 ? f % n : 0, fr = n >= 1 ? Math.floor(f / n) : 0;
    const run = e.uvRun ? sum(e.uvRun, q).map(x => x * L) : [0, 0], mr = e.mRun ? sum(e.mRun, q).map(x => x * L) : [0, 0]; let uv = [0, 1].map(i => z.uv[i] + z.go[i] * z.t + run[i] + e.uvAll[i] * S.t); if (e.held) uv = uv.map(x => Math.min(1, Math.max(-1, x)));
    return { q, size, tint, rot, fc, fr, uv, mu: [0, 1].map(i => z.mo[i] + z.mg[i] * z.t + mr[i]), wear: e.wear(q), rx: e.rampX === 3 ? z.r : q, ry: e.rampY === 3 ? z.r : e.rampY === 1 ? q : .5 };
  }
  quad(S, z, into) {
    const { mul, euler } = V(), e = z.e, o = this.now(S, z); if (o.tint[3] <= .002 && e.mark !== 1 || !o.size[0]) return; const beam = e.kind === 'beam', reach = beam && S.by?.[2]; if (beam && !reach) return; const at = this.at(S, z), cam = this.view, see = cam.at.map((x, i) => x - at[i]), L = e.own ? this.turn(S, z) : N3, back = e.turned ? v => euler(e.turned, v) : v => v; let X, Y, size = o.size;
    if (beam) { const d = S.M.slice(6, 9); X = cross(d, see); Y = d; size = [size[0], reach]; } else if (e.kind === 'quad') { X = mul(L, back(euler(o.rot, [1, 0, 0]))); Y = mul(L, back(euler(o.rot, [0, 1, 0]))); } else if (e.kind === 'ray') { const l = Math.hypot(...z.v); Y = e.along && l > .5 ? mul(this.turn(S, z), z.v.map(x => x / l)) : mul(L, back(euler(o.rot, [0, 0, 1]))); X = cross(Y, see); } else { const d = o.rot[0] * RAD, c = Math.cos(d), s = Math.sin(d); X = cam.right.map((x, i) => x * c + cam.up[i] * s); Y = cam.up.map((x, i) => x * c - cam.right[i] * s); }
    if (e.along && e.kind !== 'ray' && !beam) { const l = Math.hypot(...z.v); if (l > .5) { const n = mul(this.turn(S, z), z.v.map(x => x / l)); Y = n; X = cross(Y, see); if (e.kind === 'quad') [X, Y] = [Y, X]; if (e.stretch) size[1] *= Math.max(1, l * e.stretch); } }
    const [cs, rs] = e.div, ua = z.ua * RAD, uc = Math.cos(ua), us = Math.sin(ua), [mx, my] = e.mid;
    for (const [x, y] of CORNER) {
      const yy = e.kind === 'ray' || beam ? (y + 1) / 2 : y; let u = (beam ? yy * (e.long ? reach / e.long : 1) : x * .5 + .5) - mx, v = (beam ? x : -y) * .5 + .5 - my; /* a beam's picture runs along it */ const m0 = u * z.ms[0] + .5 + o.mu[0], m1 = v * z.ms[1] + .5 + o.mu[1]; if (ua) [u, v] = [u * uc - v * us, u * us + v * uc]; u = u * z.us[0] + mx; v = v * z.us[1] + my; if (e.fu) u = 1 - u; if (e.fv) v = 1 - v;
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
    const e = z.e, o = this.now(S, z);
    if (!z.node) {
      if (z.none) return; let g = null; if (e.mesh) { g = this.shapes?.get(e.mesh); if (!g) return; const only = e.parts && g.userData.parts.filter(p => e.parts.includes(tag(p.name))); if (only?.length && only.length < g.userData.parts.length) { g = some(g, only); z.ownGeo = true; } }
      const m = paint(e, !e.mesh); m.visible = !e.mesh || !!(e.tex || e.mult); /* a shape without a picture only carries others on its bones */ const bones = e.mesh && g.attributes.skinIndex && this.bones(z); if (!bones) z.rig = null; else { const n = bones.skl.influences.length, I = g.attributes.skinIndex; if ((g.userData.most ??= I.array.reduce((a, b) => Math.max(a, b), 0)) >= n) { const f = g.userData.fits ||= new Map(); if (!f.has(n)) { const c = new THREE.BufferGeometry(), J = I.clone(); for (const k in g.attributes) c.setAttribute(k, k === 'skinIndex' ? J : g.attributes[k]); c.setIndex(g.index); g.groups.forEach(x => c.addGroup(x.start, x.count, x.materialIndex)); for (let i = 0; i < J.array.length; i++) if (J.array[i] >= n) J.array[i] = 0; f.set(n, c); } g = f.get(n); } } // one shape, skeletons of several sizes
      z.node = z.rig ? new THREE.SkinnedMesh(g, m) : e.mesh ? new THREE.Mesh(g, m) : (S.body || this.figure)?.wear(m, e.parts, e.always); if (!z.node) { z.none = true; m.dispose(); return; } z.ownGeo ||= !e.mesh && !S.body; z.node.frustumCulled = false; z.node.renderOrder = order(e); if (e.mesh) { z.node.matrixAutoUpdate = false; this.world.add(z.node); } if (z.rig) { z.node.add(z.rig.root); z.node.updateMatrixWorld(true); z.node.bind(z.rig.skeleton, new THREE.Matrix4()); }
    }
    const n = z.node, m = n.material, U = m.uniforms; n.visible = dress(e, m) && (o.tint[3] > .002 || e.mark === 1) && (!e.worn3 || (S.body || this.figure).shows(e.parts, e.always)); if (!n.visible) return;
    U.tint.value.set(...o.tint); U.wear.value.set(o.wear, o.rx, o.ry, 0); const ua = (z.ua + e.turning * z.t) * RAD; U.twist.value = e.mTurning * z.t * RAD; U.turn.value.set(Math.cos(ua), Math.sin(ua), e.div[0], e.div[1]); U.run.value.set(z.us[0], z.us[1], o.uv[0], o.uv[1]); U.mid.value.set(e.mid[0], e.mid[1], o.fc, o.fr); U.mult.value.set(z.ms[0], z.ms[1], o.mu[0], o.mu[1]); U.eye.value.copy(this.view.eye);
    if (e.mesh) { const M = this.place(S, z, o); if (z.rig) { this.move(z); n.matrix.copy(M); } else n.material.uniforms.place.value.copy(M); n.matrixWorldNeedsUpdate = true; }
  }
  /* Where a shape stands, how it is turned and how large it is */
  place(S, z, o) {
    const { mul, euler } = V(), e = z.e, at = this.at(S, z), L = e.own ? this.turn(S, z) : N3, back = e.turned ? v => euler(e.turned, v) : v => v; let ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(a => mul(L, back(euler(o.rot, a))));
    if (e.face && this.view) { const f = this.view.at.map((x, i) => x - at[i]), l = Math.hypot(...f) || 1, F = f.map(x => x / l), X = cross([0, 1, 0], F), Y = cross(F, X), K = [...X, ...Y, ...F]; ax = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(a => mul(K, euler(o.rot, a))); }
    return PLACE.set(ax[0][0] * o.size[0], ax[1][0] * o.size[1], ax[2][0] * o.size[2], at[0], ax[0][1] * o.size[0], ax[1][1] * o.size[1], ax[2][1] * o.size[2], at[1], ax[0][2] * o.size[0], ax[1][2] * o.size[1], ax[2][2] * o.size[2], at[2], 0, 0, 0, 1);
  }
  /* A prop with bones: they are made when it appears and take the pose of the moment */
  bones(z) { if (z.rig !== undefined) return z.rig; const e = z.e, b = e.motion && this.rigs?.get(e.bones); return z.rig = b && this.rigs.get(e.motion) ? new Rig(b) : null; }
  move(z) { if (z.posed === z.t) return; z.posed = z.t; const m = this.rigs.get(z.e.motion); z.rig.pose(m, z.life > m.long * 1.5 ? z.t % (m.long || 1) : Math.min(m.long, z.t)); }
  /* Where one of these bones is: what an emitter sets off can sit there */
  joint(S, z, name) {
    if (z.e.worn3) return this.figure?.seat?.(name) || null; const rig = this.bones(z), b = rig?.node(name); if (!b) return null; this.move(z); const M = new THREE.Matrix4(); for (let x = b; x && x !== rig.root; x = x.parent) { x.updateMatrix(); M.premultiply(x.matrix); } M.premultiply(this.place(S, z, this.now(S, z)));
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), k = new THREE.Vector3(); M.decompose(p, q, k); const c = M.makeRotationFromQuaternion(q).elements; return { M: [c[0], c[1], c[2], c[4], c[5], c[6], c[8], c[9], c[10]], at: p.toArray(), by: k.toArray() };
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
export { CD, FPS, V, RAD, url, tag, hash, memo, once, got, json, unzipped, open, shape, free, some, picture, forget, hold, paint, dress, effects, define, need, N3, Effects, FLIP, order, lerp };
