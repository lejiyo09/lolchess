/* 3D layer over the battle board, through the same camera as js/arena.js. World units are hex widths, origin at the board centre. */
import * as THREE from 'three';
import { loadModel, loadClips, loadRig } from './skn.js';
import { pickClips, repick } from './clips.js';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { finale, devour } from './finale.js';
import { Aura } from './aura.js';
import { Boom } from './boom.js';
import { clone as cloneAll } from 'three/examples/jsm/utils/SkeletonUtils.js';

const HEX_T = 212 / 550, LEAP = 0.42; // seconds for one hex (550 units a second, as in js/battle.js) and for a dash of any length
const BLEND = 0.16, twins = new WeakMap(); // seconds from one motion into the next; a second copy of a clip, so that it can also blend into itself
/* A swing and the pieces that go on from it (clips.js goesOn) as one clip. Its blow falls where the swing ends, in the others about 0.3 s in */
const joined = new WeakMap(), BLOW = 0.3; // where nothing else was measured (blows.js)
const whole = (clip, rest) => {
  if (!rest?.length) return clip; let w = joined.get(clip); if (w) return w; const by = new Map(); let t0 = 0;
  for (const c of [clip, ...rest]) { for (const k of c.tracks) { let b = by.get(k.name); if (!b) by.set(k.name, b = { T: k.constructor, t: [], v: [] }); const n = k.getValueSize(); k.times.forEach((t, i) => { const at = t0 && !i ? t0 + Math.min(t + 0.04, (k.times[1] ?? 1) * 0.8) : t0 + t; if (b.t.length && at <= b.t[b.t.length - 1]) return; b.t.push(at); for (let j = 0; j < n; j++) b.v.push(k.values[i * n + j]); }); } t0 += c.duration; }
  w = new THREE.AnimationClip(clip.name + '+', t0, [...by].map(([name, b]) => new b.T(name, b.t, b.v))); w.blow = clip.duration; joined.set(clip, w); return w;
};
const twin = c => { let t = twins.get(c); if (!t) twins.set(c, t = new THREE.AnimationClip(c.name + "'", c.duration, c.tracks, c.blendMode)); return t; };
const CACHE_MAX = (navigator.deviceMemory || 8) <= 4 ? 48 : 64; // models kept ready: a fight, the shop and the next carousel; 2 to 6 MB each
const protos = new Map(); // key → Promise<proto>, oldest first
/* Settings, Graphics: with 'high' nothing below is ever left out, whatever the device makes of it */
const high = () => window.TL?.state?.settings?.gfx === 'high';
let renderer = null, active = null, quality = 1, raised = 0, soft = false, weak = false; // weak: a small graphics chip in a small computer. soft: no graphics chip at work, the processor draws everything (hardware acceleration switched off)
 // starts without the extra dots; a device that runs freely gets them within a few seconds
const recall = () => { quality = 1; raised = 0; if (high()) { quality = 0; return; } if (window.TL?.state?.settings?.gfx === 'low') { quality = 3; raised = 2; return; } try { const [q, at] = (localStorage.getItem('tftLab19.3dq4') || '1:0').split(':'); if (Date.now() - at < 864e5) quality = Math.min(4, +q || 0), raised = quality ? 2 : 1; } catch (e) { /* storage blocked */ } };
recall();
const lean = () => { document.documentElement.classList.toggle('lean', quality > 2); if (window.TL?.pace) { window.TL.pace.low = quality > 2; window.TL.pace.light = quality > 1 && !high(); } }; lean();
// More picture dots than the screen has keep the small figures crisp; a device that cannot keep up steps down by itself (ease)
const ratio = () => { const d = window.devicePixelRatio || 1; if (high()) return Math.min(3, Math.max(2, d)); if (soft && quality > 3) return .7; return quality ? Math.max(1, Math.min(2, d) * [0, .9, .8, .7, .62][quality]) : Math.min(2, Math.max(1.6, d)); };

/* Shadows only need the outline. A figure without cut-out holes has the same one in one plain material, which nothing ever changes: the usual shared one is set anew
   for every part (picture on, picture off, holes on, holes off) and had the page put its shader's description together again and again, in every frame with shadows */
const plainDepth = () => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), fix = v => ({ get: () => v, set() {} }); Object.defineProperties(m, { map: fix(null), alphaMap: fix(null), alphaTest: fix(0) }); return m; };
const DEPTH = [plainDepth(), plainDepth()], holes = m => m.alphaMap || m.map && m.alphaTest > 0 || m.alphaToCoverage || m.displacementMap;
const shady = o => { if (![].concat(o.material).some(holes)) o.customDepthMaterial = DEPTH[+!!o.isSkinnedMesh]; };
// Bones carry no picture: the renderer need not walk through them, twice per frame. Their places are still worked out
const quiet = root => { const bare = o => { let all = !!o.isBone; for (const c of o.children) all = bare(c) && all; if (!all) for (const c of o.children) if (c.isBone && c.userData.bare) c.visible = false; o.userData.bare = all; return all; }; bare(root); };
// Only the middle of a part is asked for (which of the see-through ones comes first), so a sample of its points will do
THREE.SkinnedMesh.prototype.computeBoundingSphere = function () {
  const n = this.geometry.attributes.position.count, step = Math.max(1, Math.floor(n / 160)), box = new THREE.Box3(), v = new THREE.Vector3(); for (let i = 0; i < n; i += step) box.expandByPoint(this.getVertexPosition(i, v)); box.getBoundingSphere(this.boundingSphere ||= new THREE.Sphere());
};

// Size, ground height and middle of a model in its idle pose, from sampled vertices of all body parts.
// Percentiles keep raised weapons and stray parts from counting.
function measure(meshes) {
  const count = o => o.geometry.attributes.position.count, most = Math.max(...meshes.map(count), 1), v = new THREE.Vector3();
  const parts = meshes.filter(o => o.visible && count(o) > most * 0.12).map(o => {
    const n = count(o), step = Math.max(1, Math.floor(n / 1200)), pts = [];
    for (let i = 0; i < n; i += step) { v.fromBufferAttribute(o.geometry.attributes.position, i); if (o.isSkinnedMesh) o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); pts.push([v.x, v.y, v.z]); }
    return { n, pts, y: pts.reduce((s, p) => s + p[1], 0) / pts.length, x: pts.reduce((s, p) => s + p[0], 0) / pts.length };
  }).sort((a, b) => b.n - a.n);
  if (!parts.length) return { height: 1, width: 1, floor: 0, cx: 0, cz: 0 };
  const range = (pts, k, p) => { const l = pts.map(q => q[k]).sort((a, b) => a - b); return [l[Math.floor(l.length * p)], l[Math.floor((l.length - 1) * (1 - p))]]; };
  const main = range(parts[0].pts, 1, 0), reach = (main[1] - main[0]) * 1.6;
  const pts = parts.filter(p => Math.abs(p.y - parts[0].y) < reach && Math.abs(p.x - parts[0].x) < reach).flatMap(p => p.pts); // parked parts sit far away
  const [lo, hi] = range(pts, 1, 0.01), h = Math.max(hi - lo, 1e-3), mid = (l, k) => { const [a, b] = range(l, k, 0.04); return (a + b) / 2; };
  const feet = pts.filter(p => p[1] < lo + h * 0.14), hover = lo > h * 0.12; // y = 0 is the ground; some champions float
  const at = k => hover ? mid(pts, k) : mid(feet, k) * 0.6 + mid(pts, k) * 0.4;
  const w = k => { const [a, b] = range(pts, k, 0.01); return b - a; };
  const floor = hover ? lo - h * 0.12 : lo;
  return { height: hi - floor, width: Math.max(w(0), w(2), 1e-3), floor, cx: at(0), cz: at(2) };
}
// 2 stars: measured in the same video; 3 and 4 stars carry the step on
let sent = false; // some of the pictures are on the graphics chip alone: another drawing surface has to open the models anew
const starSize = u => ([1, 1.1, 1.2, 1.3][(u.star || 1) - 1] || 1) * (u.huge && u.star >= 3 ? 1.5 : 1); // a three-star 5-cost: client, CT_ThreeStarSpecialBonuses FiveCostScaleMult
async function loadProto(url, scale = 1, height = 0, id = '') {
  const gltf = await loadModel(url);
  const root = gltf.scene, clips = pickClips(gltf.animations, id), meshes = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    o.frustumCulled = false; meshes.push(o); o.castShadow = ![].concat(o.material).some(m => m.transparent && !m.alphaTest);
    for (const n of Object.keys(o.geometry.attributes)) if (/^(tangent|uv[1-9]|texcoord_|joints_|weights_)/i.test(n)) o.geometry.deleteAttribute(n);
  });
  meshes.forEach(o => { if ([].concat(o.material).map(lit).some(Boolean)) smooth(o.geometry); });
  // See-through parts with two sides are drawn back side first. three.js takes that for a new material and looks for its shader anew, three times in every picture; the shader is the same for both sides
  meshes.forEach(o => { for (const m of [].concat(o.material)) if (m.transparent && m.side === THREE.DoubleSide && m.isMeshBasicMaterial) Object.defineProperty(m, 'needsUpdate', { set() {}, configurable: true }); });
  if (clips.idle) { const m = new THREE.AnimationMixer(root); m.clipAction(clips.idle).play(); m.update(0); }
  root.updateMatrixWorld(true); { const pieces = new Set([...clips.after || []].flatMap(([c, l]) => l.length ? [c, ...l] : [])); Object.values(clips).flat().forEach(c => { c = c?.clip || c; if (!pieces.has(c)) trim(c, root); }); } // pieces: whole() joins them track by track
  const m = gltf.size || measure(meshes);
  // A model is in metres of 100 game units and a hex is 212 wide, so champions need only the game's own scale. height (in hexes): monsters
  // and the like, whose models come in any size. The limits catch models in other units, and Baron.
  const tall = height || THREE.MathUtils.clamp(m.height * scale / 2.12, 0.3, 2.1);
  const dance = typeof url === 'string' && gltf.asset?.extras?.also?.includes('.dance') ? () => loadClips(url, '.dance').then(c => { clips.dance = pickClips(c).dance; }) : null; // a file of its own: only the end of a fight needs it
  const also = typeof url === 'string' && gltf.asset?.extras?.also || [], named = Object.fromEntries(gltf.animations.map(c => [c.name, c])); // every clip by its name, for tacticians
  const more = () => Promise.all((/\/tacticians\/|the-beast/.test(url) ? ['.more', '.dance'] : ['.more']).filter(x => also.includes(x)).map(x => loadClips(url, x).then(l => l.forEach(c => { named[c.name] = c; })).catch(() => {}))).then(() => repick(clips, Object.values(named), id));
  /* Once the graphics chip has a picture, the unpacked one beside it only takes up memory: about as much again, 48 models long late in a game. Let go on slow devices; a picture two materials share stays */
  if (quality > 1 && !high() && gltf.small) { const used = new Map(); meshes.forEach(o => { for (const m of [].concat(o.material)) if (m.map) used.set(m.map.source, (used.get(m.map.source) || new Set()).add(m.map)); }); used.forEach((l, s) => { const [t] = l; if (l.size === 1 && s.data?.close) t.onUpdate = () => { t.onUpdate = null; setTimeout(() => { s.data?.close(); sent = true; }); }; }); }
  return { root, clips, dance, named, more, small: gltf.small, gait: gltf.gait, ...m, fit: height ? Math.min(tall / m.height, 9 * tall / m.width) : tall / m.height };
}
/* On a slow device a figure is drawn with fewer triangles: corners are left out only where that moves the surface by less than half a hundredth of its size, which is less than one dot on the screen.
   All copies of a figure share the list of corners, so those already standing there change along */
const slim = new Map(); // model → its lists of corners. Late in a game models are let go and opened again every round; the list is small and need not be worked out twice
const thin = async p => {
  if (p.thinned) return; p.thinned = true; const old = p.key && slim.get(p.key), had = old ? null : []; await MeshoptSimplifier.ready; if (high()) { p.thinned = false; return; } const l = []; p.root.traverse(o => { if (o.isMesh) l.push(o.geometry); });
  let at = 0; for (const g of new Set(l)) {
    if (old) { const r = old[at++]; if (r && g.index && r.of === g.index.count) g.userData.full = g.index, g.setIndex(new THREE.BufferAttribute(r.to, 1)); continue; } if (at++ && quality > 1) await idle(); const put = had.push(null) - 1;
    const v = g.attributes.position, uv = g.attributes.uv, ix = g.index; if (!ix || ix.count < 900 || g.groups.length > 1) continue; const n = v.count, P = new Float32Array(n * 3), T = new Float32Array(n * 2), I = new Uint32Array(ix.count);
    for (let i = 0; i < n; i++) { P[i * 3] = v.getX(i); P[i * 3 + 1] = v.getY(i); P[i * 3 + 2] = v.getZ(i); if (uv) { T[i * 2] = uv.getX(i); T[i * 2 + 1] = uv.getY(i); } } for (let i = 0; i < I.length; i++) I[i] = ix.getX(i);
    try { const [r] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, T, 2, [.5, .5], null, 3, .005); if (r.length > 2 && r.length < I.length * .9) g.userData.full = ix, had[put] = { of: ix.count, to: n < 65536 ? new Uint16Array(r) : r }, g.setIndex(new THREE.BufferAttribute(had[put].to, 1)); } catch (e) { /* stays as it is */ }
  }
  if (had && p.key) slim.set(p.key, had);
};
const thinLater = new Set(); // opened in the middle of a fight: made lighter when it is over
const refill = p => { if (!p.thinned) return; p.thinned = false; p.root.traverse(o => { const g = o.isMesh && o.geometry; if (g?.userData.full) { g.setIndex(g.userData.full); delete g.userData.full; } }); };
// The setting was changed: the figures change at once, the smoothing of the edges with the next field
window.TFT_BATTLE_STATE = () => ({ chip: renderer?.chip, quality, soft, frame: renderer?.info.render.frame, dots: renderer && [renderer.domElement.width, renderer.domElement.height], triangles: renderer?.info.render.triangles, calls: renderer?.info.render.calls, resting: active?.resting(), kept: protos.size, memory: renderer && { ...renderer.info.memory } });
// Resolves when the graphics chip has nothing left to do of what it was given so far (4 s at the most); asks without waiting for it
window.TFT_BATTLE_CALM = async () => {
  const g = renderer?.getContext(), f = g?.fenceSync?.(g.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!f) return; g.flush();
  for (let i = 0; i < 80 && !g.isContextLost(); i++) { await new Promise(ok => setTimeout(ok, 50)); if (g.getSyncParameter(f, g.SYNC_STATUS) === g.SIGNALED) break; }
  g.deleteSync(f);
};
window.TFT_BATTLE_QUALITY = () => { recall(); lean(); protos.forEach((p, key) => { p.then(quality > 1 ? thin : refill, () => {}); if (high()) p.then(q => { if (q.small) protos.delete(key); }, () => {}); /* opened anew with its full pictures */ }); active?.regrade(); };
function getProto(key, load, scale, height, ahead) { // ahead: nobody waits for it yet, so it is made lighter at once
  let p = protos.get(key);
  if (p) protos.delete(key);
  else {
    p = (async () => { const { url, release } = await load(); try { const r = await loadProto(url, scale, height, key.match(/([\w-]+)(?:\.glb[^/]*)?$/)?.[1]); r.key = key; if (quality > 1) { if (window.TL?.state?.sim?.phase === 'combat') thinLater.add(r); else if (ahead) await thin(r); else soon(() => window.TL?.state?.sim?.phase === 'combat' ? thinLater.add(r) : thin(r)).catch(() => {}); /* it is shown first */ } return r; } finally { release?.(); } })();
    p.catch(() => protos.delete(key));
  }
  protos.set(key, p);
  return p;
}
/* Files of further movements are opened one after the other, with a pause between two: all at once, right after the start of a fight, they were what made it jerk */
let line = Promise.resolve(); const soon = job => { const p = line.then(() => new Promise(ok => setTimeout(ok, quality > 1 ? 450 : 150))).then(idle).then(job); line = p.catch(() => {}); return p; };
const rest = p => { const m = p.clips.short && p.more; if (!m) return null; p.more = null; return p.late = m(); }; // the rest of its ability
const danced = new Map(); // proto → Promise, so a dance is fetched once
const loadDance = p => { if (p.dance && !danced.has(p)) danced.set(p, p.dance().catch(() => {}).finally(() => { p.dance = null; danced.delete(p); })); return danced.get(p); };
// Figures of a field that is gone are taken apart one at a time; all at once they held up the first picture of the next one
const clear = l => { const go = () => { const t = performance.now(); while (l.length && performance.now() - t < 3) l.pop().dispose(); if (l.length) setTimeout(go, 20); }; setTimeout(go, 60); };
function trimCache(used) {
  for (const [key, p] of [...protos]) {
    if (protos.size <= CACHE_MAX) return;
    if (used.has(key)) continue;
    protos.delete(key);
    p.then(({ root }) => root.traverse(o => {
      if (!o.isMesh && !o.isSprite) return;
      if (o.isMesh) o.geometry.dispose(); o.skeleton?.dispose();
      for (const m of [].concat(o.material)) { m.map?.dispose(); m.dispose(); }
    }), () => {});
  }
}

/* A line of light around a figure: the same meshes once more, inside out, pushed outward on the screen and set behind the figure */
const rimMaterial = () => {
  const m = new THREE.MeshBasicMaterial({ color: 0xffd21c, side: THREE.BackSide, transparent: true, depthWrite: false }); m.rim = { value: new THREE.Vector2(0.003, 0.005) };
  m.onBeforeCompile = s => {
    s.uniforms.rim = m.rim; s.vertexShader = 'uniform vec2 rim;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      #ifdef USE_SKINNING
        vec3 rn = objectNormal;
      #else
        vec3 rn = normal;
      #endif
      vec4 rc = projectionMatrix * vec4(normalMatrix * rn, 0.), rb = projectionMatrix * (mvPosition - vec4(0., 0., .6, 0.));
      gl_Position.xy += rc.xy / max(length(rc.xy), 1e-5) * rim * gl_Position.w; gl_Position.z = rb.z / rb.w * gl_Position.w;`);
  };
  m.customProgramCacheKey = () => 'rim'; return m;
};

/* Packed models come without normals; light around a figure needs them. Points at the same place share one, so the line has no gaps at texture seams. */
const smooth = g => {
  if (g.attributes.normal) return; const p = g.attributes.position, n = p.count, ids = new Int32Array(n), seen = new Map(), sum = []; let k = 0;
  g.computeBoundingBox(); const { min, max } = g.boundingBox, fine = 131071 / Math.max(max.x - min.x, max.y - min.y, max.z - min.z, 1e-9);
  for (let i = 0; i < n; i++) { const key = (Math.round((p.getX(i) - min.x) * fine) * 131072 + Math.round((p.getY(i) - min.y) * fine)) * 131072 + Math.round((p.getZ(i) - min.z) * fine); let id = seen.get(key); if (id == null) { seen.set(key, id = k++); sum.push(0, 0, 0); } ids[i] = id; }
  const ix = g.index, m = ix ? ix.count : n, at = i => (ix ? ix.getX(i) : i), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i + 2 < m; i += 3) {
    const t = [at(i), at(i + 1), at(i + 2)]; a.fromBufferAttribute(p, t[0]); b.fromBufferAttribute(p, t[1]).sub(a); c.fromBufferAttribute(p, t[2]).sub(a); b.cross(c);
    t.forEach(v => { const q = ids[v] * 3; sum[q] += b.x; sum[q + 1] += b.y; sum[q + 2] += b.z; });
  }
  const out = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const q = ids[i] * 3, l = Math.hypot(sum[q], sum[q + 1], sum[q + 2]) || 1; for (let j = 0; j < 3; j++) out[i * 3 + j] = sum[q + j] / l; }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
};
// The parts of a figure that get the light: the solid ones, or all of them when none is
const solid = model => { const l = []; model.traverse(o => { if (o.isMesh && o.visible && !o.userData.light) l.push(o); }); const size = q => q.reduce((n, o) => n + (o.geometry.index || o.geometry.attributes.position).count, 0); let s = l.filter(o => !o.material.transparent); if (size(s) * 2 < size(l)) s = []; /* Sett's body itself is marked see-through */ (s.length ? s : l).forEach(o => smooth(o.geometry)); return s.length ? s : l; };
/* The game lights its figures: bright from above, dark underneath, and drawn sharply. The exported models are flat ("unlit") pictures, which looked hazy next to the
   recording (93:20, eleven champions side by side). Normals are made here; the texture is read one step finer than usual. */
const LIT = { sun: { value: new THREE.Vector3(0.3, 0.86, 0.42).normalize() }, k: { value: new THREE.Vector4(0.6, 1.16, 1.12, 1.1) } }; // in view space; dark side, bright side, contrast, colour
const lit = m => {
  if (!m.isMeshBasicMaterial || !m.map || m.blending !== THREE.NormalBlending || m.userData.lit) return false; m.userData.lit = true; const was = m.onBeforeCompile, key = m.customProgramCacheKey?.() ?? '';
  m.onBeforeCompile = (s, r) => {
    was?.call(m, s, r); s.uniforms.sunV = LIT.sun; s.uniforms.litK = LIT.k;
    s.vertexShader = 'varying vec3 litN;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      #ifdef USE_SKINNING
        litN = normalMatrix * objectNormal;
      #else
        litN = normalMatrix * normal;
      #endif`);
    s.fragmentShader = 'varying vec3 litN; uniform vec3 sunV; uniform vec4 litK;\n' + s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vMapUv, -.9);').replace('#include <opaque_fragment>', `
      float ln = dot(normalize(litN), sunV) * .5 + .5, lg = dot(outgoingLight, vec3(.2126, .7152, .0722));
      outgoingLight = max(mix(vec3(lg), outgoingLight, litK.w), 0.); outgoingLight = pow(outgoingLight * mix(litK.x, litK.y, smoothstep(.1, .95, ln)), vec3(litK.z));
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key + 'lit'; m.map.anisotropy = 4; return true;
};
/* The places of all bones of a figure in one plain run, from the root outward: a late board has some 1,500 bones, and three.js visits every one by itself, twice in each frame.
   A shape that is not shown (the other one of Nidalee or Swain) is left alone */
const still = () => {};
const run = model => {
  const tops = []; model.traverse(o => { if (!o.isBone) return; o.quaternion._onChange(still); /* the same turn kept a second time as three angles, which nobody reads */ if (!o.parent?.isBone) tops.push(o); });
  tops.forEach(top => {
    const list = [], odd = []; const walk = o => { list.push(o); for (const c of o.children) if (c.isBone) walk(c); else odd.push(c); }; walk(top);
    if (list.some(o => !o.matrixAutoUpdate)) return; const n = list.length;
    top.updateMatrixWorld = force => {
      if (!model.visible && !force) return;
      for (let i = 0; i < n; i++) {
        const o = list[i], a = o.parent.matrixWorld.elements, w = o.matrixWorld.elements, { x, y, z, w: v } = o.quaternion, p = o.position, s = o.scale, sx = s.x, sy = s.y, sz = s.z, px = p.x, py = p.y, pz = p.z;
        const x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, vx = v * x2, vy = v * y2, vz = v * z2;
        const b0 = (1 - yy - zz) * sx, b1 = (xy + vz) * sx, b2 = (xz - vy) * sx, b4 = (xy - vz) * sy, b5 = (1 - xx - zz) * sy, b6 = (yz + vx) * sy, b8 = (xz + vy) * sz, b9 = (yz - vx) * sz, b10 = (1 - xx - yy) * sz;
        const a0 = a[0], a1 = a[1], a2 = a[2], a4 = a[4], a5 = a[5], a6 = a[6], a8 = a[8], a9 = a[9], a10 = a[10];
        w[0] = a0 * b0 + a4 * b1 + a8 * b2; w[1] = a1 * b0 + a5 * b1 + a9 * b2; w[2] = a2 * b0 + a6 * b1 + a10 * b2; w[3] = 0;
        w[4] = a0 * b4 + a4 * b5 + a8 * b6; w[5] = a1 * b4 + a5 * b5 + a9 * b6; w[6] = a2 * b4 + a6 * b5 + a10 * b6; w[7] = 0;
        w[8] = a0 * b8 + a4 * b9 + a8 * b10; w[9] = a1 * b8 + a5 * b9 + a9 * b10; w[10] = a2 * b8 + a6 * b9 + a10 * b10; w[11] = 0;
        w[12] = a0 * px + a4 * py + a8 * pz + a[12]; w[13] = a1 * px + a5 * py + a9 * pz + a[13]; w[14] = a2 * px + a6 * py + a10 * pz + a[14]; w[15] = 1;
      }
      for (const c of odd) c.updateMatrixWorld(true);
    };
  });
};
const bend = k => {
  const { bones, boneInverses, boneMatrices: m } = k;
  for (let i = 0, j = 0, n = bones.length; i < n; i++, j += 16) {
    const a = bones[i].matrixWorld.elements, b = boneInverses[i].elements, a0 = a[0], a1 = a[1], a2 = a[2], a4 = a[4], a5 = a[5], a6 = a[6], a8 = a[8], a9 = a[9], a10 = a[10];
    for (let c = 0; c < 16; c += 4) { const x = b[c], y = b[c + 1], z = b[c + 2], w = c === 12 ? 1 : 0; m[j + c] = a0 * x + a4 * y + a8 * z + a[12] * w; m[j + c + 1] = a1 * x + a5 * y + a9 * z + a[13] * w; m[j + c + 2] = a2 * x + a6 * y + a10 * z + a[14] * w; m[j + c + 3] = w; }
  }
  if (k.boneTexture) k.boneTexture.needsUpdate = true;
};
/* A bone that a motion never moves from where the figure has it anyway need not be worked out in every frame: a sixth of all in most models */
const trimmed = new WeakSet(), trim = (clip, root) => {
  if (!clip?.tracks || trimmed.has(clip)) return; trimmed.add(clip);
  clip.tracks = clip.tracks.filter(k => {
    const at = k.name.lastIndexOf('.'), o = root.getObjectByName(k.name.slice(0, at)), own = o?.isBone && o[k.name.slice(at + 1)]; if (!own?.toArray) return true;
    const n = k.getValueSize(), v = k.values, s = own.toArray(), flip = n === 4 && v[0] * s[0] + v[1] * s[1] + v[2] * s[2] + v[3] * s[3] < 0 ? -1 : 1; for (let i = 0; i < v.length; i++) if (Math.abs(v[i] * flip - s[i % n]) > 1e-5) return true; return false;
  });
};
/* Parts of a figure that hang on the same bones share one skeleton, so its pose is worked out and sent to the graphics card once, not once per part */
const cloneSkinned = root => {
  const model = cloneAll(root), sets = model.userData.skeletons = [];
  model.traverse(o => {
    if (!o.isSkinnedMesh) return; const k = o.skeleton;
    const same = sets.find(q => q === k || q.bones.length === k.bones.length && q.bones.every((b, i) => b === k.bones[i] && q.boneInverses[i].equals(k.boneInverses[i])));
    if (same) { if (same !== k) { o.skeleton = same; k.dispose(); } } else sets.push(k);
  });
  sets.forEach(k => { k.update = () => { if (!k.rests) bend(k); }; }); run(model); model.traverse(o => { if (o.isMesh) shady(o); }); quiet(model);
  return model;
};
/* A unit that dies falls at its own pace for FALL seconds, then breaks up into flakes with white edges within MELT (read off the recording, 15 pictures a second) */
const SPLIT = 0.9, FALL = 0.37, MELT = 0.24;
const melting = (m, k) => {
  const c = m.clone(), was = m.onBeforeCompile, key = m.customProgramCacheKey?.() ?? '';
  c.onBeforeCompile = (s, r) => {
    was?.call(m, s, r); s.uniforms.meltK = k;
    s.fragmentShader = `uniform float meltK;
float mh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mh(i), mh(i + vec2(1., 0.)), f.x), mix(mh(i + vec2(0., 1.)), mh(i + 1.), f.x), f.y); }
` + s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      float mv = mn(gl_FragCoord.xy / 9.) * .7 + mn(gl_FragCoord.xy / 4.) * .3 - meltK * 1.15; if (mv < 0.) discard; if (mv < .05) gl_FragColor.rgb = vec3(1.);`);
  };
  c.customProgramCacheKey = () => key + 'melt'; return c;
};
/* Gold over the whole figure, strongest along its edges: a five-cost champion that reached three stars */
const gildMaterial = () => { // .full: all of the figure, not only its edges
  const m = new THREE.MeshBasicMaterial({ color: 0xffb400, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  m.onBeforeCompile = s => {
    s.vertexShader = 'varying vec3 gN; varying vec3 gV;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      #ifdef USE_SKINNING
        gN = normalMatrix * objectNormal;
      #else
        gN = normalMatrix * normal;
      #endif
      gV = -mvPosition.xyz;`);
    s.fragmentShader = 'varying vec3 gN; varying vec3 gV;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `diffuseColor.a *= ${m.full ? '.8' : '.22'} + pow(1. - abs(dot(normalize(gN), normalize(gV))), 1.6);\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'gild' + !!m.full; return m;
};

/* Teemo's Viral (YouTube still SD_yJvj41u4): lime green climbs up the figure from the ground; whatever is low, a hand as well as the legs, takes it first */
const stainMaterial = (map, front) => { // the picture only says where the figure has holes
  const m = new THREE.MeshBasicMaterial({ map, alphaTest: map ? .4 : 0, side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); m.front = front;
  m.onBeforeCompile = s => {
    s.uniforms.front = m.front;
    s.vertexShader = 'varying float gY; varying vec3 gN;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      gY = (modelMatrix * vec4(transformed, 1.)).y;
      #ifdef USE_SKINNING
        gN = normalMatrix * objectNormal;
      #else
        gN = normalMatrix * normal;
      #endif`);
    s.fragmentShader = 'varying float gY; varying vec3 gN; uniform float front;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a = opacity * .86 * smoothstep(front, front - .3, gY); outgoingLight = vec3(.27, 1., .006) * (.72 + .4 * smoothstep(-.2, .9, normalize(gN).y));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'stain'; return m;
};

const rigs = new Map(); // address of a mesh → Promise<rig>
const getRig = d => { const k = d.base + d.skn; if (!rigs.has(k)) { const p = loadRig(d).then(r => { lit(r.material); return r; }); p.catch(() => rigs.delete(k)); rigs.set(k, p); } return rigs.get(k); };
const onBones = (rig, model) => new THREE.Skeleton(rig.bones.map(n => model.getObjectByName(n)), rig.inverses.map(m => m.clone()));
/* The client's clip for the hopping little Gwen is not published. It is made from the doll's dance, which has the same two hops with the arms changing sides: as slow and as high as in the recording (1.133 s for two hops; its head goes up by three quarters of its width, quickly off the ground, slowly at the top) */
const hopping = of => {
  const c = of.clone(), k = 1.1333 / of.duration; c.name = 'FanDoll'; c.tracks = c.tracks.map(t => { t = t.clone(); t.times = t.times.map(x => x * k); return t; }).filter(t => t.name !== 'Doll_Root.position');
  const n = 34, at = Array.from({ length: n + 1 }, (_, i) => i * 1.1333 / n); c.tracks.push(new THREE.VectorKeyframeTrack('Doll_Root.position', at, at.flatMap(t => { const q = (t / .56667 + .4177) % 1; return [0, 0, -.12 - .9 * (4 * q * (1 - q)) ** 1.4]; }))); c.duration = 1.1333; return c;
};
let asDoll = null; // the player's own Ionic Spark Gwen stays a doll through portals, for the length of a game
class Actor {
  constructor(proto, unit) {
    this.unit = unit; this.proto = proto; this.clips = proto.clips; this.named = proto.named; this.fit = proto.fit;
    this.group = new THREE.Group();
    this.model = cloneSkinned(proto.root); this.model.position.set(-proto.cx, -proto.floor, -proto.cz);
    this.body = new THREE.Group(); this.body.add(this.model); this.group.add(this.body);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.mix = [];
    this.mixer.addEventListener('finished', e => { if (e.action !== this.action || this.risen && this.state === 'attack' /* keeps aiming until the next shot */) return; /* one that is only fading out */ if (this.state === 'act' && this.then) { this.play('act', this.then, !this.last); this.then = null; return; } if (this.state !== 'death' && this.state !== 'cast') this.loop(); });
    this.flies = /\/(elder-)?dragon\.glb/.test(unit.key); // sits on the ground until the fight begins, then stays in the air (footage 4290 s, round 5-7)
    this.gait = proto.gait; this.grow = this.grown = 1;
    this.home = unit.face != null ? unit.face : unit.side === 'P' && (!unit.x || unit.tactician) ? Math.PI : 0; // in a fight toward the opposing half; between fights and on the bench toward the player (footage 93:20, 101:00)
    this.angle = this.want = this.home; this.body.rotation.y = this.angle;
    this.pos = null; this.way = []; this.alive = true; this.risen = false; this.swing = 0; this.busy = 0; this.moving = 0; this.gone = 0; this.dancing = false; this.queue = []; this.left = 0;
    this.play('idle', this.clips.idle, true); this.wear(unit.bias); this.prop(false);
  }
  play(state, clip, repeat, rate = 1) {
    if (!clip) return false;
    let next = this.mixer.clipAction(clip);
    if (this.mix.includes(next)) { const b = this.mixer.clipAction(twin(clip)); if (next === this.action || !this.mix.includes(b) || b.share < next.share) next = b; }
    next.reset(); next.setLoop(repeat ? THREE.LoopRepeat : THREE.LoopOnce); next.clampWhenFinished = !repeat; next.timeScale = rate; next.play();
    this.mix = this.mix.filter(a => a !== next); next.share = this.mix.length ? 0 : 1; this.mix.push(next); next.setEffectiveWeight(next.share); this.action = next; this.state = state; if (state !== 'cast') this.prop(false); this.ball(/bias_?selection/i.test(clip.name), clip.name); return true;
  }
  // Weights always add up to one and never jump, also when a motion is broken off in the middle of a blend
  blend(dt) {
    const a = this.action; if (!a || a.share >= 1) return; const was = a.share, now = Math.min(1, was + dt / (this.flies ? 0.25 : BLEND)), k = (1 - now) / (1 - was);
    this.mix = this.mix.filter(x => { x.share = x === a ? now : x.share * k; const on = x === a || x.share > 0.004; if (on) x.setEffectiveWeight(x.share); else x.stop(); return on; });
  }
  loop() {
    if (!this.alive) return;
    if (this.rolling && this.named['AS_NunuSpell2']) { if (this.state !== 'roll') this.play('roll', this.named['AS_NunuSpell2'], true); return; }
    const O = this.fan ? null : this.shape2, was = this.state; const state = this.dancing && !(this.moving > 0) && this.clips.dance ? 'dance' : (this.moving > 0 || this.walking) && this.clips.run ? 'run' : 'idle';
    if (state === 'run') this.tale = null; if (this.state !== state) {
      const halt = was === 'run' && state === 'idle' && !this.fan && this.named[(O || this.aura?.acts?.D)?.halt]; if (halt && this.play('act', halt, false)) { this.then = null; return; } // Ionic Spark Gwen's guitar comes flying back when she stops
      this.play(state, this.aloft && state === 'idle' ? this.clips.run : O && this.named[O[state]] || this.clips[state], true);
    }
  }
  // A second shape (Nidalee's cougar): both stay on the body, one is seen
  setForm(proto, own) {
    const model = own || cloneSkinned(proto.root), mixer = new THREE.AnimationMixer(model); model.position.set(-proto.cx, -proto.floor, -proto.cz); model.visible = false; this.body.add(model);
    mixer.addEventListener('finished', e => { if (e.action === this.action && this.state !== 'death' && this.state !== 'cast') this.loop(); });
    this.other = { model, mixer, clips: proto.clips.death ? proto.clips : { ...proto.clips, death: this.clips.death } /* Swain's demon falls as he does: the same bones */, fit: proto.fit, gait: proto.gait, action: null, state: null, mix: [] }; this.formed = false; if (this.wantForm) this.shift(true);
  }
  shift(on, calm) { // calm: the change is the whole of it, no ability goes on
    this.wantForm = on; if (!this.other || this.formed === on) return; this.formed = on; this.dark(); const casting = this.state === 'cast' ? this.said : null;
    const o = this.other; this.other = { model: this.model, mixer: this.mixer, clips: this.clips, fit: this.fit, gait: this.gait, action: null, state: null, mix: [] };
    this.mixer.stopAllAction(); this.model.visible = false; Object.assign(this, o); this.model.visible = true; this.loop(); if (casting && !calm) this.cast(...casting); // the ability goes on in the new shape
  }
  // K'Sante spins a basketball on his finger as he becomes the Bias; the clip keeps his weapons under the floor, which here is a picture that hides nothing; dancing, he has none (the client's submesh events)
  ball(on, clip) { const m = this.model.getObjectByName('Ball_all'), w = this.model.getObjectByName('Blades_all'); if (m) m.visible = on; if (w) w.visible = !on && !/dance_?loop/i.test(clip); }
  prop(on) { const m = this.model.getObjectByName('Mushroom_all'); if (m) m.visible = on; }
  // Sett wears his shirt until he is the Bias; chosen, he tears it off (his clip BiasSelection)
  wear(bare) { const on = this.model.getObjectByName('Shirt_all'), off = this.model.getObjectByName('Recall_Body_all'); if (!on || !off) return; on.visible = !bare; off.visible = !!bare; }
  /* Beat Master: a horse under her (js/cdragon-models.js 'rell-horse': the clips, and a horse for a file without one). The horse hangs on bones of her own figure; mounted, she plays the clips made for it */
  setMount(rig, desc) {
    const own = this.model.getObjectByName('Horse_all'); if (own) rig = { geometry: own.geometry, material: own.material, bones: own.skeleton.bones.map(b => b.name), inverses: own.skeleton.boneInverses };
    const find = part => Object.entries(this.named).find(([n]) => n.endsWith(part))?.[1], C = desc.clips, clip = Object.fromEntries(Object.keys(C).map(k => [k, find(C[k])])); if (!clip.idle || !clip.run || !clip.attack) return;
    const mesh = own || new THREE.SkinnedMesh(rig.geometry, rig.material); if (!own) { mesh.bind(onBones(rig, this.model), new THREE.Matrix4()); mesh.frustumCulled = false; mesh.castShadow = true; shady(mesh); mesh.visible = false; this.model.add(mesh); }
    this.horse = { rig, mesh, clip, armour: this.model.getObjectByName(desc.hide), clips: { ...this.clips, idle: clip.idle, run: clip.run, attack: [clip.attack], after: new Map(), next: [], third: null, cast: clip.cast && [{ clip: clip.cast, how: '=', sec: 1.39 }, clip.then && { clip: clip.then, how: '=', sec: 1.04 }].filter(Boolean), death: clip.death, dance: clip.dance } }; if (this.riding) this.mount();
  }
  mount() {
    this.riding = true; const h = this.horse; if (!h || this.clips === h.clips) return; this.dark(); h.mesh.visible = true; if (h.armour) h.armour.visible = false; this.clips = h.clips; if (!this.alive) return;
    this.queue = []; if (h.clip.up && !(this.moving > 0)) this.play('act', h.clip.up, false); else this.loop();
  }
  // Held by the pointer or walking on its own: { x, z, y: height, run, angle }
  put(p) {
    this.pos = { x: p.x, y: p.z }; this.to = { ...this.pos }; this.way = []; this.lift = p.y || 0; if (p.angle != null) this.want = p.angle;
    const was = this.moving; this.moving = 0; this.walking = !!p.run; this.quiet = 0; if (was || this.walking !== (this.state === 'run')) this.loop();
  }
  /* Struck by Ionic Spark Gwen's scissors a tactician is a little Gwen with two light sticks for so long, hopping on the spot (the client's fan form: 6 s, ended by whatever it does itself). of: her model */
  async crowd(of, id, sec, less, scene) {
    if (this.fan || this.other || !this.alive) return; const F = this.fan = { t: 0, sec }, from = Object.keys(of.named).find(n => n.endsWith('DollDance01')), drop = () => { if (this.fan === F) this.fan = null; }; if (!from) return drop();
    const root = cloneSkinned(of.root), clip = of.crowd ||= hopping(of.named[from]), aura = await Aura.on(id, root, this.body, less).catch(() => null); if (!aura) return drop(); await aura.more(id, scene, shady).catch(() => {});
    if (this.fan !== F || !this.alive || !aura.acts) { aura.stop(); return drop(); } aura.only = true; aura.fx.clear();
    this.setForm({ ...of, root, clips: { idle: clip, run: clip, dance: clip, attack: [], death: this.clips.death } }, root); F.aura = aura; this.aura?.hush(true); this.shift(true, true); this.mix.forEach(a => { a.share = 1; });
  }
  uncrowd() {
    const F = this.fan; if (!F) return; this.fan = null; if (!F.aura) return; this.shift(false, true); const o = this.other; this.other = null; this.wantForm = this.formed = false; F.aura.stop(); this.aura?.hush(false);
    if (o) { o.mixer.stopAllAction(); o.mixer.uncacheRoot(o.model); o.model.removeFromParent(); o.model.traverse(x => x.skeleton?.dispose()); }
  }
  /* She was a doll on the field she came from: so she is on this one, as soon as the doll's motions are here */
  again() { const O = this.aura.acts?.D.other; if (!O || !this.named[O.idle]) return; this.recall = false; this.shape2 = O; if (this.state === 'idle' || this.state === 'run') { this.state = null; this.loop(); } }
  /* A clip by name, once (o.fit: squeezed into so many seconds) or again and again until it walks */
  act(name, o = {}) {
    this.uncrowd();
    // Ionic Spark Gwen's last emote makes her a doll until it is asked for again: a doll stands, walks, leaps and jokes in her own way (assets/tacfx/68006.json: other)
    const O = this.aura?.acts?.D.other; if (O) { if (name === O.into) { const back = !!this.shape2; this.shape2 = back ? null : O; this.recall = false; if (this.unit.id === 's:tac:me') asDoll = back ? null : { key: this.unit.key, game: TL.state?.sim?.id }; if (back) { name = O.back; const c = this.named[name]; if (O.stand && c && !c.stood) { const s = this.clips.idle.clone(); s.name = name; s.duration = O.stand; s.stood = true; this.named[name] = s; } /* in the recording she just stands there while the lights go on round her, she does not leap as in the clip */ } } else if (this.shape2) name = O.as[String(name).split('>')[0]] || name; }
    // 'a|b|c': one after the other each time it is asked for again; 'a>b/c>b': c when it is asked for while b goes on
    if (O?.cone && O.cone.of.includes(name)) this.cut = { t: 0, ...O.cone }; // whoever stands before her now is in for it
    this.last = String(name).endsWith('.'); const [main, again] = String(name).replace(/\.$/, '').split('/'), row = main.split('|'), k = this.tale?.name === name ? (this.tale.k + 1) % row.length : 0, [first, then] = (again?.split('>').includes(this.action?.getClip().name) ? again : row[k]).split('>'), c = this.named[first] || this.named[then]; if (o.stay) { this.alive = false; this.gone = -1e9; } if (c) this.play(o.stay ? 'death' : 'act', c, !!o.loop, o.fit ? c.duration / o.fit : 1); this.then = c && !o.stay && this.named[then]; this.tale = row.length > 1 ? { name, k } : null;
  }
  /* An attack: the swing starts so much ahead that its blow falls together with the damage (late: seconds until then), at the clip's own speed or as fast as the attacks follow on each other.
     The way back gives way to the next swing, a step or an ability. more: changed by an ability or a passive */
  attack(more, late = 0, at = null) {
    (this.due ||= []).push({ more, at, t: late }); if (this.due.length > 3) this.due.shift(); if (!late) this.swings(0);
  }
  swings(dt) {
    if (this.later && (this.later.t -= dt) <= 0) { const l = this.later; this.later = null; this.cast(l.lock, l.n); }
    if (!this.due?.length) return; const list = this.due; list.forEach(d => { d.t -= dt; });
    for (; list.length;) {
      const d = list[0], gap = (this.beat || 0) > 0 ? this.clock + d.t - this.beat : 9, C = this.clips, own = d.more > 1 && C.risen?.length ? C.risen : d.more && C.next?.length ? C.next : C.attack; if (!this.alive || !own.length) { list.shift(); continue; }
      const rate = gap > 0.05 ? Math.min(4, Math.max(1, 1.43 / gap)) : 4, part = own[own === C.next && C.close && own[1] ? +(d.at && Math.hypot(d.at[0] - this.pos.x, d.at[1] - this.pos.y) < 1.3) : this.swing % own.length], blow = (C.blows?.[part.name] ?? (C.after?.get(part)?.length && part.duration < .7 ? part.duration : BLOW)) / (this.flies ? 1 : rate);
      if (d.t > blow) return; if (d.t > 0.02 && (this.busy > 0 || this.moving > 0)) return; list.shift(); if (this.busy > 0) continue; this.beat = this.clock + d.t; this.swing++; if (d.at) this.face(d.at[0], d.at[1]);
      if (this.flies) { this.aloft = true; this.play('attack', part, false, part.duration / 1.43); continue; } // one after the other at the dragons' attack speed, wings beating all the while
      this.risen = own === C.risen; if (own === C.next && C.close) this.arm((blow - d.t) * 1000 + 250);
      this.play('attack', whole(part, C.after?.get(part)), false, rate); this.action.time = Math.max(0, (blow - d.t) * rate);
    }
  }
  /* The ability: its clips one after another (clips.js), once per cast. lock: how long the champion does nothing else; what is left after that gives way to the next attack or step */
  release() { if (this.alive && this.state === 'cast') { this.busy = 0; this.queue = []; this.loop(); } } // its channel broke off
  cast(lock = 0.5, n = 1, more) {
    if (!this.alive) return; if (!more) this.said = [lock, n]; const C = this.clips; if (C.close) this.gild(1100, 0xff3c00); const list = more ? more : C.star3 && this.unit.star >= 3 ? C.star3 : C.third && n % 3 === 0 ? C.third : C.fifth && (n % 5 === 0 || this.unit.star >= 3) ? C.fifth : C.cast || C.attack.slice(0, 1).map(clip => ({ clip, how: '', sec: 0 })); if (!list.length) return;
    const own = s => s.how === '=' ? s.sec : s.how === ':' ? Math.min(s.sec, s.clip.duration) : s.how === '~' ? 0 : s.clip.duration, open = s => s.how === '~' || s.how === '=' && !s.sec, all = list.reduce((t, s) => t + own(s), 0);
    this.queue = list.map(s => { const sec = open(s) ? Math.max(0.3, lock - (list.length > 1 && s.how === '~' ? all : 0)) : list.length === 1 && !s.how ? Math.min(s.clip.duration, Math.max(1.4, lock)) : own(s); return { clip: s.clip, loop: s.how === '~', sec, rate: s.how === '~' || s.how === ':' ? 1 : (s.to ? s.to - s.from : s.clip.duration) / sec, from: s.from }; });
    this.busy = Math.max(lock, 0.5); this.left = 0; this.state = 'cast'; this.follow(); this.prop(true);
  }
  follow() { const s = this.queue.shift(); if (!s) return this.loop(); this.left += s.sec; if (this.clips.close && /Spell1(Short)?$/.test(s.clip.name)) this.arm(s.sec * 1000 + 250); this.play('cast', s.clip, s.loop, s.rate); if (s.from) { this.action.time = s.from; } }
  // Wukong's clones: six copies of the figure run out in a ring and straight back (SPLIT seconds, the same path as the clouds in js/ability-scenes.js)
  split(r) {
    this.ready6(); this.twinT = 0; this.twinR = r || 2.4;
  }
  ready6() {
    if (!this.twins) this.twins = Array.from({ length: 6 }, (_, i) => { const model = cloneSkinned(this.proto.root), g = new THREE.Group(), mixer = new THREE.AnimationMixer(model); if (this.unit.key.includes('wukong')) model.traverse(o => { if (o.isMesh) o.material = [].concat(o.material).map(m => { m = m.clone(); m.transparent = true; m.opacity = 0.86; m.onBeforeCompile = c => { c.fragmentShader = c.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = vec3(dot(diffuseColor.rgb, vec3(.35, .55, .1))) * vec3(1.35, 1.0, .36) + vec3(.09, .065, 0.);'); }; m.customProgramCacheKey = () => 'clone-gold'; return m; })[0]; }); model.position.set(-this.proto.cx, -this.proto.floor, -this.proto.cz); g.add(model); mixer.clipAction(this.clips.run || this.clips.idle).play(); return { g, mixer, a: i / 6 * Math.PI * 2 + 0.3 }; });
  }
  spread(dt) {
    if (this.twinT == null) return; this.twinT += dt; const q = this.twinT / SPLIT, on = q < 1 && this.alive, d = this.twinR * Math.sin(Math.PI * q), s = this.fit * starSize(this.unit) * this.grown;
    this.twins.forEach(w => { if (!on) return w.g.removeFromParent(); if (!w.g.parent) this.group.add(w.g); w.g.position.set(Math.cos(w.a) * d, 0, Math.sin(w.a) * d); w.g.scale.setScalar(s); w.g.rotation.y = Math.atan2(Math.cos(w.a), Math.sin(w.a)) + (q > 0.5 ? Math.PI : 0); w.mixer.update(dt * 1.6); });
    if (!on) this.twinT = null;
  }
  /* Neeko's fan club (BV17RknzLEaJ 41.4): another of her, tinged pink, stands almost in the same place, throws like she does and is gone again */
  club() {
    if (!this.alive) return; this.fans ||= [1].map(side => { const model = cloneSkinned(this.proto.root), g = new THREE.Group(), mixer = new THREE.AnimationMixer(model); model.position.set(-this.proto.cx, -this.proto.floor, -this.proto.cz); g.add(model); return { g, mixer, side }; });
    this.fanT = 0; this.fans.forEach((w, i) => { w.mixer.stopAllAction(); const clip = this.clips.attack[(i + 1) % this.clips.attack.length] || this.clips.idle, a = w.mixer.clipAction(clip); a.reset().play(); a.timeScale = clip.duration / 1.5; });
  }
  crowdOut(dt) {
    if (this.fanT == null) return; this.fanT += dt; const on = this.fanT < 1.15 && this.alive, k = Math.min(1, this.fanT * 9) * Math.min(1, Math.max(0, (1.15 - this.fanT) * 9)), s = this.fit * starSize(this.unit) * this.grown * k, a = this.want || 0;
    this.fans.forEach(w => { if (!on) return w.g.removeFromParent(); if (!w.g.parent) this.group.add(w.g); const x = w.side * 0.12, z = 0.3; w.g.position.set(Math.cos(a) * x + Math.sin(a) * z, 0, -Math.sin(a) * x + Math.cos(a) * z); w.g.rotation.y = a; w.g.scale.setScalar(Math.max(s, 1e-3)); w.mixer.update(dt); });
    if (!on) this.fanT = null;
  }
  /* Yone's flurry (footage 1:52:38): red shades of him stand round whoever he strikes, one after the other, cut once and are gone; w.on: the actors struck, w.d: seconds */
  shades(on, d) {
    if (!this.alive || !on.length) return; this.ghosts ||= Array.from({ length: 4 }, () => { const model = cloneSkinned(this.proto.root), g = new THREE.Group(), mixer = new THREE.AnimationMixer(model), mat = new THREE.MeshBasicMaterial({ color: 0xe8332f, transparent: true, opacity: 0, depthWrite: false }); model.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = false; } }); model.position.set(-this.proto.cx, -this.proto.floor, -this.proto.cz); g.add(model); return { g, mixer, mat, t: 9 }; });
    this.shadeRun = { on, d, t: 0, n: 0 };
  }
  shadeOut(dt) {
    const R = this.shadeRun; if (!R) return; R.t += dt; const field = this.group.parent, k = this.fit * starSize(this.unit) * this.grown;
    while (field && this.alive && R.n < R.d / 0.13 && R.t >= R.n * 0.13) { const w = this.ghosts[R.n % 4], v = R.on[R.n % R.on.length], a = R.n * 2.4 + 0.6, r = 0.85, clip = this.clips.attack[R.n % this.clips.attack.length] || this.clips.idle; R.n++; if (!v.pos) continue;
      w.t = 0; field.add(w.g); w.g.position.set(v.pos.x + Math.cos(a) * r, 0, v.pos.y + Math.sin(a) * r); w.g.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)); w.g.scale.setScalar(k); w.mixer.stopAllAction(); const c = w.mixer.clipAction(clip); c.reset().play(); c.timeScale = 2.2; w.mixer.setTime(0.12); }
    let on = R.n < R.d / 0.13 && this.alive; this.ghosts.forEach(w => { w.t += dt; const q = w.t / 0.32; if (q >= 1) return w.g.removeFromParent(); on = true; w.mat.opacity = 0.62 * Math.min(1, q * 6, (1 - q) * 2.4); w.mixer.update(dt); }); if (!on) this.shadeRun = null;
  }
  /* Zeri's shades (Riot's video NCaLi3NL4Cw): she herself, dark violet with a yellow line round her, stands at the rim of the arena and shoots; from x, y toward tx, ty. she flashes yellow as she fires */
  // Zeri's shades: they take their places round the arena one after another, wait there and go once each has fired (BV1YkkHzGERo 0:38.1)
  ringed(pts, to, gap) { pts.forEach((p, i) => { const w = this.gun(p, to); if (w) { w.hold = true; w.t = -i * gap; w.g.visible = false; } }); }
  lasers(p, to) { const w = this.guns?.find(g => g.hold && Math.hypot(g.p[0] - p[0], g.p[1] - p[1]) < .05) || this.gun(p, to); if (!w) return; w.hold = false; w.t = 0; w.g.visible = true; w.mixer.setTime(w.at); w.g.rotation.y = Math.atan2(to[0] - p[0], to[1] - p[1]); }
  gun([x, y], [tx, ty]) {
    const field = this.group.parent; if (!field || !this.alive) return null; this.guns ||= [];
    let w = this.guns.find(g => g.done); if (!w) { const model = cloneSkinned(this.proto.root), g = new THREE.Group(), mixer = new THREE.AnimationMixer(model), mat = new THREE.MeshBasicMaterial({ color: 0x24087e, transparent: true }), rim = rimMaterial(); solid(model).forEach(o => { o.material = mat; o.castShadow = false; const n = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, rim) : new THREE.Mesh(o.geometry, rim); if (n.isSkinnedMesh) n.bind(o.skeleton, o.bindMatrix); n.frustumCulled = false; n.userData.light = true; o.add(n); }); model.traverse(o => { if (o.isMesh && o.material !== mat && o.material !== rim) o.visible = false; }); model.position.set(-this.proto.cx, -this.proto.floor, -this.proto.cz); g.add(model); this.guns.push(w = { g, mixer, mat, rim }); }
    const clip = this.clips.attack[0] || this.clips.idle; w.t = 0; w.done = w.hold = false; w.p = [x, y]; w.at = Math.min(.3, clip.duration / 2); w.mixer.stopAllAction(); w.mixer.clipAction(clip).reset().play(); w.mixer.setTime(w.at); w.g.position.set(x, 0, y); w.g.rotation.y = Math.atan2(tx - x, ty - y); w.g.scale.setScalar(this.fit * starSize(this.unit) * this.grown); field.add(w.g); return w;
  }
  gunning(dt, w, h) {
    const px = Math.max(1.2, h / 420); this.guns?.forEach(g => { if (g.done) return; g.t += dt; if (g.hold ? !this.alive || g.t > 6 : g.t > .74) { g.done = true; return g.g.removeFromParent(); } if (!(g.g.visible = g.t >= 0)) return; if (!g.hold) g.mixer.update(dt * .4); const k = g.hold ? Math.min(1, g.t * 12) : Math.min(1, (.74 - g.t) * 14); g.mat.opacity = g.rim.opacity = k; if (!g.hold && g.t > .15 && g.t < .24) g.mat.color.setHex(0xfff000); else g.mat.color.setHex(0x24087e); g.rim.rim.value.set(2 * px / w, 2 * px / h); });
  }
  setAlive(alive) {
    if (alive === this.alive) return;
    this.alive = alive; this.gone = 0; this.busy = 0;
    if (alive) { if (this.field && !this.group.parent) this.field.add(this.group); this.state = null; this.group.visible = true; this.loop(); }
    else if (this.clips.death) this.play('death', this.clips.death, false, 1);
    if (alive) { this.whole(); this.undead = this.flung = null; this.body.rotation.x = 0; }
  }
  // Lee Sin's last blow: away from him over the edge of the arena and up towards the camera, turning over once, whole to the end (BV1vgUYzsEg1 22:52.8-22:53.7)
  fling(from) { const x = from ? this.pos.x - from.x : 0, y = from ? this.pos.y - from.y : -1, L = Math.hypot(x, y) || 1; this.flung = { t: 0, x: this.pos.x, y: this.pos.y, dx: x / L, dy: y / L }; this.want = Math.atan2(-x, -y); }
  // Half gone: every part of the figure wears a copy of its material with holes in it
  melt(k) {
    if (!this.melted) { this.dark(); this.melted = { k: { value: 0 }, l: [] }; this.model.traverse(o => { if (!o.isMesh || !o.visible) return; const m = o.material; this.melted.l.push([o, m]); o.material = Array.isArray(m) ? m.map(x => melting(x, this.melted.k)) : melting(m, this.melted.k); }); }
    this.melted.k.value = k; if (k > 0.5) this.melted.l.forEach(([o]) => { o.castShadow = false; });
  }
  whole() { this.melted?.l.forEach(([o, m]) => { [].concat(o.material).forEach(x => x.dispose()); o.material = m; o.castShadow = ![].concat(m).some(x => x.transparent && !x.alphaTest); }); this.melted = null; }
  moveTo(x, y, instant) {
    if (this.pos && this.to.x === x && this.to.y === y) return;
    if (!this.pos || instant) { this.pos = { x, y }; this.to = { x, y }; this.way = []; this.moving = 0; return; }
    const L = Math.hypot(x - this.to.x, y - this.to.y); this.to = { x, y }; if (L > 1.3) this.way = []; // a dash goes straight there
    this.way.push({ x, y, v: L > 1.3 ? Math.hypot(x - this.pos.x, y - this.pos.y) / LEAP : 1 / HEX_T }); if (this.way.length === 1) this.face(x, y, this.pos); this.moving = 1;
    if (this.state === 'idle' || this.state === 'attack' || this.state === 'cast' && this.busy <= 0) this.loop(); // it does not slide along in the pose of a blow
  }
  /* Nunu pushes his disco ball: told his place ten times a second, he goes there in a tenth of one, always in that motion */
  glide(x, y) {
    if (!this.pos) return this.moveTo(x, y, true); const L = Math.hypot(x - this.pos.x, y - this.pos.y); if (Math.hypot(x - this.to.x, y - this.to.y) > .01) this.face(x, y, this.pos); this.to = { x, y }; this.way = L > .001 ? [{ x, y, v: L / .1 }] : []; this.moving = L > .001 ? 1 : 0;
  }
  rolls(on) { if (!!this.rolling === on) return; this.rolling = on; if (this.alive) this.loop(); }
  face(x, y, from = this.to) { const dx = x - from.x, dz = y - from.y; if (dx || dz) this.want = Math.atan2(dx, dz); }
  update(dt, speed) {
    if (this.script) { let d = (this.want - this.angle) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; this.angle += d * Math.min(1, dt * 12); this.body.rotation.y = this.angle; this.blend(dt * speed); this.mixer.update(dt * speed); return; } // the finale moves it (finale.js)
    if (this.tear > 0 && (this.tear -= dt) <= 0) this.wear(this.unit.bias);
    if (!this.alive && this.gone > 1.8) { if (this.group.parent) { this.field = this.group.parent; this.group.removeFromParent(); } return; } // broken up and gone: nothing left to move
    if (this.walking && ++this.quiet > 5) { this.walking = false; if (this.state === 'run') this.loop(); } // walking is told anew every frame; when nobody does any more (the view changed, it arrived), it stands
    this.busy -= dt * speed; if (this.state === 'cast' && (this.left -= dt * speed) <= 0) this.follow(); if (this.air > 0) this.air -= dt * speed;
    if (this.moving > 0) {
      // from hex to hex at one speed; a little faster only when it has fallen behind
      for (let left = dt * speed; left > 0 && this.way.length;) {
        const p = this.way[0], v = p.v * (this.way.length > 2 ? 1.25 : 1), dx = p.x - this.pos.x, dy = p.y - this.pos.y, d = Math.hypot(dx, dy), go = v * left;
        if (go < d) { this.pos.x += dx / d * go; this.pos.y += dy / d * go; break; }
        this.pos.x = p.x; this.pos.y = p.y; left -= d / v; this.way.shift(); if (this.way.length) this.face(this.way[0].x, this.way[0].y, this.pos);
      }
      this.moving = this.way.length ? 1 : 0;
      if (!this.moving && this.state === 'run') this.rest = 0.12; // a new step may follow at once
    } else if (this.rest > 0 && (this.rest -= dt) <= 0 && this.state === 'run' && !this.walking) this.loop();
    let d = (this.want - this.angle) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
    this.angle += d * Math.min(1, dt * 12); this.body.rotation.y = this.angle;
    if (this.flung && !this.alive) { const f = this.flung, q = f.t += dt * speed, far = 5 * q + 5 * q * q; this.gone = 0; this.pos.x = f.x + f.dx * far; this.pos.y = f.y + f.dy * far; this.lift = 4.2 * q; this.body.rotation.x = -Math.min(1, Math.max(0, q - .25) / .75) * 2.4; if (q > 1.05) { this.flung = null; this.gone = 9; this.group.visible = false; } }
    else if (!this.alive) { this.gone += dt * speed; const k = (this.gone - (this.clips.death ? FALL : 0)) / MELT; if (k > 1) this.group.visible = false; else if (k > 0) this.melt(k); }
    this.clock = (this.clock || 0) + dt * speed; this.swings(dt * speed); this.blend(dt * speed); this.mixer.update(dt * speed);
    if (this.grown !== this.grow) { const d2 = this.grow - this.grown; this.grown = Math.abs(d2) < 0.002 ? this.grow : this.grown + d2 * Math.min(1, dt * 5); }
    if (this.gait) { this.gait.t.value += dt * speed; const k = this.state === 'run' ? 1 : this.air > 0 || this.state === 'cast' ? 0.6 : 0; this.gait.k.value += (k - this.gait.k.value) * Math.min(1, dt * 10); }
  }
  /* Mordekaiser's mace blazes up in yellow while he swings it (BV1DhkoziEf5 9.2-9.5) */
  arm(ms) {
    this.armEnd = performance.now() + ms; this.armFor = ms; if (this.armed) return; const w = []; this.model.traverse(o => { if (o.isMesh && !o.userData.light && /weapon/i.test(o.name + [].concat(o.material)[0].name)) w.push(o); }); if (!w.length) return;
    const m = gildMaterial(); m.color.setHex(0xffc814); m.full = true; this.armed = { m, l: w.map(o => { const n = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, m) : new THREE.Mesh(o.geometry, m); if (n.isSkinnedMesh) n.bind(o.skeleton, o.bindMatrix); n.frustumCulled = false; n.renderOrder = 4; n.userData.light = true; o.add(n); return n; }) };
  }
  arms() { const A = this.armed; if (!A) return; const left = this.armEnd - performance.now(); if (left > 0) { A.m.opacity = Math.min(1, (this.armFor - left) / 120, left / 200); return; } A.l.forEach(n => n.removeFromParent()); A.m.dispose(); this.armed = null; }
  glow(ms, colour) {
    this.until = performance.now() + ms; if (this.rim) return; const l = solid(this.model);
    this.rim = rimMaterial(); if (colour != null) this.rim.color.setHex(colour); this.rims = l.map(o => { const n = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, this.rim) : new THREE.Mesh(o.geometry, this.rim); if (n.isSkinnedMesh) n.bind(o.skeleton, o.bindMatrix); n.frustumCulled = false; n.renderOrder = 5; n.userData.light = true; o.add(n); return n; });
  }
  glowing(w, h) {
    if (!this.rim) return; const left = this.until - performance.now(), px = Math.max(1.5, h / (this.unit?.line != null ? 190 : 330)); if (left <= 0) return this.dark();
    this.rim.opacity = Math.min(1, left / 450); this.rim.rim.value.set(2 * px / w, 2 * px / h);
  }
  gild(ms, colour, full) { // colour: a trait lights the figure for a moment
    this.gildEnd = performance.now() + ms; this.gildFor = ms; if (this.gold) return; const l = solid(this.model);
    this.gold = gildMaterial(); if (colour != null) this.gold.color.setHex(colour); this.gold.full = this.held = !!full; if (full) this.gold.color.setHex(0xc87800); this.golds = l.map(o => { const n = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, this.gold) : new THREE.Mesh(o.geometry, this.gold); if (n.isSkinnedMesh) n.bind(o.skeleton, o.bindMatrix); n.frustumCulled = false; n.renderOrder = 4; n.userData.light = true; o.add(n); return n; });
  }
  stain() {
    if (this.ill || !this.alive && !this.undead) return; solid(this.model); const l = [], front = { value: 0 }, mats = []; this.model.traverse(o => { if (o.isMesh && o.visible && !o.userData.light && ![].concat(o.material).some(m => m.blending !== THREE.NormalBlending)) l.push(o); }); this.ill = { mats, front, t: 0, l: l.map(o => { smooth(o.geometry); const mat = stainMaterial([].concat(o.material)[0].map, front); mats.push(mat); const n = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, mat) : new THREE.Mesh(o.geometry, mat); if (n.isSkinnedMesh) n.bind(o.skeleton, o.bindMatrix); n.frustumCulled = false; n.renderOrder = 4; n.userData.light = true; o.add(n); return n; }) };
  }
  stained(dt) {
    const I = this.ill; if (!I) return; I.t += dt; const top = this.proto.height * this.fit * starSize(this.unit) * this.grown + .4; I.front.value = this.undead ? 9 : Math.min(1, I.t / .7) * top; const op = this.undead ? .8 : Math.min(1, Math.max(0, (1.15 - I.t) / .4)); I.mats.forEach(m => { m.opacity = op; }); if (!this.undead && I.t > 1.15) this.clean();
  }
  clean() { this.ill?.l.forEach(n => n.removeFromParent()); this.ill?.mats.forEach(m => m.dispose()); this.ill = null; }
  // An infected figure that falls gets up again at once and runs, green all over, at its nearest friend, where it bursts
  rise(to, d) {
    if (this.alive || !this.pos) return; this.whole(); this.clean(); this.undead = { to, d, t: 0, x: this.pos.x, y: this.pos.y }; this.gone = 0; this.group.visible = true; this.stain(); this.play('run', this.clips.run || this.clips.idle, true);
  }
  shamble(dt) {
    const Z = this.undead; if (!Z) return; Z.t += dt; const q = Math.min(1, Z.t / Z.d), p = Z.to.pos || Z; this.gone = 0; this.pos.x = Z.x + (p.x - Z.x) * q; this.pos.y = Z.y + (p.y - Z.y) * q; if (q < .9) this.face(p.x, p.y, this.pos); if (q >= 1) { this.undead = null; this.clean(); this.gone = 9; this.group.visible = false; }
  }
  gilded() { if (!this.gold) return; const left = this.gildEnd - performance.now(); if (left <= 0) return this.ungild(); if (this.held && this.shieldGone) return this.ungild(); this.gold.opacity = Math.min(1, (this.gildFor - left) / (this.held ? 60 : 200), left / (this.held ? 250 : this.gildFor * .6)); }
  ungild() { this.golds?.forEach(n => n.removeFromParent()); this.gold?.dispose(); this.golds = this.gold = null; if (this.held) { this.held = this.shieldGone = false; return; } if (this.dancing) { this.dancing = false; this.loop(); } } // only the dance ends with the light: a blow or an ability goes on
  dark() { this.rims?.forEach(n => n.removeFromParent()); this.rim?.dispose(); this.rims = this.rim = null; }
  dispose() { this.fan?.aura?.stop(); this.fan = null; this.aura?.stop(); this.aura = null; this.dark(); this.clean(); this.ghosts?.forEach(w => { w.g.removeFromParent(); w.mat.dispose(); }); this.golds?.forEach(n => n.removeFromParent()); this.gold?.dispose(); this.gold = null; this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.model); this.model.traverse(o => o.skeleton?.dispose()); this.other?.model.traverse(o => o.skeleton?.dispose()); this.horse?.mesh.skeleton.dispose(); this.crowds?.forEach(c => c.l.forEach(m => m.g.removeFromParent())); this.crowds = null; [...this.twins || [], ...this.fans || []].forEach(w => { w.mixer.stopAllAction(); w.g.traverse(o => o.skeleton?.dispose()); }); }
}

const idle = () => new Promise(ok => window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 160 }) : setTimeout(ok, 30));
/* The edge of a shadow on the ground is worked out from 16 looks at the shadow picture for every dot; on a slower device 4 have to do, which makes it about a dot sharper */
const FEW = `vec2 uv = shadowCoord.xy * shadowMapSize - 0.5, f = fract( uv ); uv = ( floor( uv ) + 0.5 ) / shadowMapSize; vec2 e = vec2( 1.0 ) / shadowMapSize;
  shadow = mix( mix( texture2DCompare( shadowMap, uv, shadowCoord.z ), texture2DCompare( shadowMap, uv + vec2( e.x, 0.0 ), shadowCoord.z ), f.x ), mix( texture2DCompare( shadowMap, uv + vec2( 0.0, e.y ), shadowCoord.z ), texture2DCompare( shadowMap, uv + e, shadowCoord.z ), f.x ), f.y );`;
const lighter = m => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <shadowmap_pars_fragment>', () => THREE.ShaderChunk.shadowmap_pars_fragment.replace(/#if defined\( SHADOWMAP_TYPE_PCF \)[\s\S]*?#elif defined\( SHADOWMAP_TYPE_PCF_SOFT \)[\s\S]*?#elif/, () => '#if defined( SHADOWMAP_TYPE_PCF_SOFT )\n' + FEW + '\n#elif')); }; m.customProgramCacheKey = () => 'few'; return m; };
let warming = 0;
// Kept from one field to the next: thrown away with the field, their shaders were put together anew at the start and at the end of every fight
const kept = {}, keep = (k, make) => kept[k] ||= make();
/* What draws here? Asked of a tiny drawing surface, because smoothed edges are settled when the real one is made */
const chipOf = g => { const x = g.getExtension('WEBGL_debug_renderer_info'); return String(x && g.getParameter(x.UNMASKED_RENDERER_WEBGL) || g.getParameter(g.RENDERER)); };
let probed = false; const probe = () => {
  if (probed) return; probed = true; try { const g = document.createElement('canvas').getContext('webgl2'), chip = chipOf(g); g.getExtension('WEBGL_lose_context')?.loseContext(); weak = /intel|mali|powervr|adreno|videocore/i.test(chip) && !/swiftshader/i.test(chip) && ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4); } catch (e) { /* taken for a strong one */ }
  if (weak && !high() && quality < 2) { quality = 2; lean(); } // begins where such a chip can keep up, not where it stutters first
};
// Edges are smoothed by the graphics chip, a fifth of its work. On a small one with a fine screen (1.5 dots and more) the dots themselves do that
const fine = () => high() || quality < 4 && !(weak && (window.devicePixelRatio || 1) >= 1.5);
/* Opens models before they are needed, one at a time while the page has nothing else to do: [{ key, load, scale, height }], most urgent first. A new call replaces the list. */
window.TFT_BATTLE_WARM = async function warm(list) {
  const turn = ++warming; if (quality > 1 && window.TL?.state?.sim?.phase !== 'combat') for (const p of [...thinLater]) { thinLater.delete(p); await idle(); await thin(p); }
  const todo = list.slice(0, CACHE_MAX - 10), lane = async () => { for (let u; u = todo.shift();) { // two at a time: most of it is waiting for the workers that unpack them
    while (window.TL?.current === 'sim' && window.TL.state?.sim?.phase === 'combat' && turn === warming) await new Promise(ok => setTimeout(ok, 500)); // not while a fight runs
    if (turn !== warming) return; if (protos.has(u.key)) continue;
    await idle(); if (turn !== warming) return;
    try { const p = await getProto(u.key, u.load, u.scale, u.height, true); if (quality > 1 && !u.fights) await new Promise(ok => setTimeout(ok, 60)); /* a breath between two models nobody waits for */ if (renderer) { await idle(); p.root.traverse(o => { for (const m of [].concat(o.material || [])) if (m.map) renderer.initTexture(m.map); }); } } catch (e) { /* its portrait stays */ }
  } };
  await Promise.all([lane(), lane()]); if (turn !== warming) return;
  trimCache(new Set([...active?.keys() || [], ...list.map(u => u.key)]));
  // With time left, how those move who will fight next: the rest of their abilities, then the dance of the winners
  for (const what of [rest, loadDance]) for (const u of list) {
    const p = u.fights && protos.get(u.key); if (!p) continue; const q = await p.catch(() => null); if (!q) continue;
    while (window.TL?.state?.sim?.phase === 'combat' && turn === warming) await new Promise(ok => setTimeout(ok, 500)); if (turn !== warming) return;
    if (what === rest ? q.clips.short && q.more : q.dance) await soon(() => what(q)).catch(() => {});
  }
};

/* units: [{ id, side, star, key, load() → { url, release } }]; onReady(id, height) fires when a model replaces its portrait.
   frame(positions, events, speed): positions = [[id, x, z, alive]] in hex widths (the unit's feet). view: from TL.arena.view() */
window.TFT_BATTLE_STAGE = function mount(field, view, units, { onReady, onFail, onMove } = {}) {
  active?.fail(); // whoever drew before shows its portraits again and reopens by itself
  if (renderer && !units.length && renderer.fine !== fine() && (renderer.fine || high() || !weak)) { const old = renderer; renderer = null; if (sent) { protos.clear(); sent = false; } old.dispose(); old.forceContextLoss(); } // smoothed edges are settled when a drawing surface is made; a new one takes a moment, so not when a fight begins
  probe(); if (!renderer) {
    renderer = new THREE.WebGLRenderer({ stencil: true, antialias: fine(), alpha: true, powerPreference: 'high-performance' });
    renderer.fine = fine(); const mine = renderer; { renderer.chip = chipOf(renderer.getContext()); soft = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer.chip); } renderer.debug.checkShaderErrors = false; // asking makes the page wait for the graphics driver
    renderer.setPixelRatio(ratio()); renderer.shadowMap.autoUpdate = false;
    renderer.domElement.className = 'ar-3d'; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.addEventListener('webglcontextlost', () => { if (renderer !== mine) return; const a = active; renderer = null; protos.clear(); a?.fail(); });
  }
  const gl = renderer, canvas = gl.domElement; field.appendChild(canvas);
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xffffff, 0x8888aa, 2.5));
  const { camera: cam, crop, unit } = view, pitch = THREE.MathUtils.degToRad(cam.pitch);
  const palm = new THREE.Vector3(), camera = new THREE.PerspectiveCamera(cam.fov, cam.w / cam.h, 1, 60);
  camera.setViewOffset(cam.w, cam.h, crop.x, crop.y, crop.w, crop.h);
  const aim = new THREE.Vector3((cam.x - 2000) / unit, 0, (2000 - cam.z) / unit);
  camera.position.set(aim.x, Math.sin(pitch) * cam.dist / unit, aim.z + Math.cos(pitch) * cam.dist / unit); camera.lookAt(aim);
  // Units throw a short shadow toward the lower left (footage 93:20)
  const sun = new THREE.DirectionalLight(0xffffff, 0.01), ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 14, 40, 40).rotateX(-Math.PI / 2), null), few = quality > 1 && !high();
  ground.material = keep(few ? 'few' : 'soft', () => { const m = new THREE.ShadowMaterial({ opacity: 0.42, depthWrite: false }); return few ? lighter(m) : m; });
  sun.position.set(2.8, 9, -3.4); sun.castShadow = true; sun.shadow.mapSize.setScalar(quality > 1 ? 1024 : 2048); sun.shadow.radius = 2; sun.shadow.bias = -0.002;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 6.5, bottom: -6.5, near: 1, far: 24 }); ground.receiveShadow = true; ground.frustumCulled = false; ground.visible = !view.airy; /* nothing below it to cast a shadow on */ scene.add(sun, ground);
  /* The see-through ground that takes the shadows was more than half of what a frame costs the graphics chip, because it asked for shadows on the whole board. Only the squares a shadow can fall on are
     drawn: those round the points under the bones of everything that throws one, looked for along the light */
  const N = 40, all = ground.geometry.index.array.slice(), some = new Uint8Array(N * N); ground.geometry.index.setUsage(THREE.DynamicDrawUsage); scene.matrixWorldAutoUpdate = false;
  const sx = -sun.position.x / sun.position.y, sz = -sun.position.z / sun.position.y, reach = new THREE.Vector3(), seen = new Set();
  const under = (x, y, z, d) => { x = (x + sx * y + 7) / 14 * N; z = (z + sz * y + 7) / 14 * N; d *= N / 14; const x1 = Math.min(N - 1, Math.floor(x + d)), z0 = Math.max(0, Math.floor(z - d)), z1 = Math.min(N - 1, Math.floor(z + d)); for (let i = Math.max(0, Math.floor(x - d)); i <= x1; i++) for (let j = z0; j <= z1; j++) some[j * N + i] = 1; };
  const shade = () => {
    some.fill(0); seen.clear(); scene.traverseVisible(o => { if (!o.isMesh || !o.castShadow) return; if (o.isSkinnedMesh) { if (seen.has(o.skeleton)) return; seen.add(o.skeleton); for (const { matrixWorld: { elements: e } } of o.skeleton.bones) under(e[12], e[13], e[14], 0.65); } else { const b = o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere); reach.copy(b.center).applyMatrix4(o.matrixWorld); under(reach.x, reach.y, reach.z, b.radius * o.matrixWorld.getMaxScaleOnAxis() * 1.4 + 0.1); } });
    const to = ground.geometry.index.array; let n = 0; for (let c = 0; c < some.length; c++) if (some[c]) { for (let k = 0; k < 6; k++) to[n + k] = all[c * 6 + k]; n += 6; }
    ground.geometry.index.needsUpdate = true; ground.geometry.setDrawRange(0, n);
  };
  const actors = new Map(); let wanted = new Map(), W = 0, H = 0, hidden = false, last = null, speed = 1, stopped = false, ended = false, lost = 0; const held = new Map(), stars = new Map();
  const disc = new THREE.CircleGeometry(0.24, 28).rotateX(-Math.PI / 2);
  const discMat = { P: 0x0c140c, E: 0x1a0c0c }; for (const k in discMat) discMat[k] = keep(k, () => new THREE.MeshBasicMaterial({ color: discMat[k], transparent: true, opacity: 0.24, depthWrite: false }));
  // The dark discs under the fighters of a side are drawn in one go, not one by one
  const discs = Object.fromEntries(Object.entries(discMat).map(([k, m]) => { const d = new THREE.InstancedMesh(disc, m, 40); d.count = 0; d.visible = false; d.frustumCulled = false; d.renderOrder = -1; scene.add(d); return [k, d]; })); ground.renderOrder = -2;
  const lay = () => { for (const k in discs) discs[k].count = 0; actors.forEach(a => { const d = a.ring && a.group.visible && a.group.parent && discs[a.unit.side]; if (!d || d.count > 39) return; const p = a.group.position, m = d.instanceMatrix.array, i = d.count++ * 16; m.fill(0, i, i + 16); m[i] = m[i + 5] = m[i + 10] = m[i + 15] = 1; m[i + 12] = p.x; m[i + 13] = p.y + .01; m[i + 14] = p.z; }); for (const k in discs) if (discs[k].visible = discs[k].count > 0) discs[k].instanceMatrix.needsUpdate = true; };

  const resize = () => {
    const w = field.clientWidth, h = field.clientHeight; hidden = !w; if (!w || !h || (w === W && h === H)) return;
    W = w; H = h; gl.setSize(W, H, false);
  };
  const place = a => { a.group.position.set(a.pos.x, (a.lift || 0) + (a.air > 0 ? Math.sin(Math.PI * a.air / a.airTime) * 0.7 : 0), a.pos.y); a.body.scale.setScalar(a.fit * starSize(a.unit) * a.grown * (a.small || 1)); };
  const apply = (positions, events, instant) => { positions.forEach(p => { const x = actors.get(p[0]); if (x?.held && p[4] === 0 && x.gildFor - (x.gildEnd - performance.now()) > 350) x.shieldGone = true; });
    const at = new Map(positions.map(p => [p[0], p]));
    for (const [id, a] of actors) {
      if (a.script) { a.group.visible = true; continue; }
      if (a.still || a.flung && !a.alive) continue; // on its way out: nothing calls it back
      const p = at.get(id); a.group.visible = !!p && (a.alive || a.gone < 1.8);
      if (!p) continue;
      if (instant && !p[3]) { a.alive = false; a.gone = 9; a.group.visible = false; a.moveTo(p[1], p[2], true); continue; }
      a.setAlive(!!p[3]); a.rolls(!!p[5]); p[5] && !instant ? a.glide(p[1], p[2]) : a.moveTo(p[1], p[2], instant);
    }
    const struck = new Set();
    for (const [type, id, target, up, n, hold] of events) {
      if (type === 'v') { if (id === 'finale') { fin?.stop(); fin = null; show = { ...up, u: target }; } else if (id === 'form') actors.get(target)?.shift(!!up.k, up.calm); else if (id === 'cut') actors.get(target)?.release(); else if (id === 'act') { const a = actors.get(target); if (a?.clips.later) a.cast(up.d, 1, a.clips.later); } else if (id === 'fling') { const v = actors.get(up.to), l = actors.get(target); if (v?.pos) v.fling(l?.pos); } else if (id === 'viral') actors.get(up.to)?.stain(); else if (id === 'zombie') { const z = actors.get(up.from), g = actors.get(up.to); if (z && g) z.rise(g, up.d); } else if (id === 'rim') actors.get(target)?.ringed(up.pts, up.q, up.g); else if (id === 'line' && up.rim) actors.get(target)?.lasers(up.p, up.q); else if (id === 'clones') actors.get(target)?.split(up.r); else if (id === 'fans') actors.get(target)?.club(); else if (id === 'shield' && actors.get(target)?.unit.key.includes('braum')) actors.get(target).gild(Math.min(8, up.d || 4) * 1000, null, true); else if (id === 'zone' && actors.get(target)?.unit.key.includes('nasus')) actors.get(target).gild(Math.min(8, up.d || 5) * 1000); else if (id === 'mount') actors.get(target)?.mount(); else if (id === 'herd') stampede(actors.get(target)); else if (id === 'shot' && !up.ba && actors.get(target)?.unit.key.includes('teemo')) skull(actors.get(target), actors.get(up.to), up.d || .5); else if (id === 'flurry') actors.get(target)?.shades((up.ids || [up.to]).map(x => actors.get(x)).filter(Boolean), up.d || 1.35); else if (id === 'revive') actors.get(target)?.cast(0.6); continue; }
      const a = actors.get(id); if (a && type === 's' && up) a.air = a.airTime = target; // knocked up
      if (!a || (type !== 'a' && type !== 'b' && type !== 'c' && type !== 'f')) continue;
      const t = target && at.get(target); if (type === 'b') { if (a.flies) continue; a.told = Math.min(3, (a.told || 0) + 1); a.attack(up, n, t && [t[1], t[2]]); continue; } // b: the attack that comes in n seconds
      if (type === 'a') { // told of before: under way, or it starts now if it had to wait (a slow device). Counted, not timed: the drawing may lag behind the fight
        if (struck.has(a)) continue; struck.add(a); if (a.told > 0) { a.told--; const n = (a.due?.length || 0) - a.told; if (n > 0) for (let i = 0; i < n; i++) a.due[i].t = 0; continue; }
      }
      if (t) a.face(t[1], t[2]);
      if (type === 'a') a.attack(up); else if (type === 'c') { if (a.rolling) continue; /* he goes on rolling */ if (hold) a.later = { t: hold, lock: up - hold, n }; else a.cast(up, n); }
    }
  };
  /* Rell at three stars, mounted: a herd of her horses gallops over the whole board from her side (YouTube stills yJoiS9GQeK0, H0MCQ9V1hck). Three of them move, the others are
     the same three drawn elsewhere */
  /* The finale waits for its figures: the four, those of the ring and the Beast */
  let fin = null, show = null, eat = null; const beastOf = side => actors.get('s:beast:' + side), direct = dt => {
    if (show && !fin) { const l = [show.u, show.w, show.l, show.j, ...show.ring].map(id => actors.get(id)); if (l.every(a => a?.pos) || (show.wait = (show.wait || 0) + dt) > 1) { const side = units.find(u => u.id === show.u)?.side || 'P'; fin = finale({ spec: show, actors, side, beast: () => beastOf(side), scene, clone: cloneSkinned, size: a => a.fit * starSize(a.unit), field, canvas, camera, cam, crop, view }); fin.sync(show.now ?? show.t); show = null; } }
    fin?.step(dt);
  };
  let herd = null; const RUSH = 11; // hexes a second
  const stampede = a => {
    if (!a?.horse || herd) return; const { rig, clip } = a.horse, g = new THREE.Group(), dir = a.unit.side === 'P' ? -1 : 1, gang = [0, .37, .71].map(o => { const m = cloneAll(a.proto.root), off = []; m.traverse(x => { if (x.isMesh) off.push(x); }); off.forEach(x => { x.skeleton?.dispose(); x.removeFromParent(); }); const mixer = new THREE.AnimationMixer(m); mixer.clipAction(clip.gallop).play(); mixer.setTime(o * clip.gallop.duration); return { m, mixer, bones: onBones(rig, m) }; });
    const s = a.fit * starSize(a.unit); for (let i = 0; i < 25; i++) { const c = i % 5, r = Math.floor(i / 5), w = new THREE.SkinnedMesh(rig.geometry, rig.material); w.bindMode = 'detached'; w.bind(gang[i % 3].bones, new THREE.Matrix4()); w.frustumCulled = false; w.castShadow = true; shady(w); w.scale.setScalar(s); w.rotation.y = dir < 0 ? Math.PI : 0; w.position.set((c - 2) * 1.55 + ((i * 37) % 10 / 10 - .5) * .8, 0, -dir * (6 + r * 2.1 + ((i * 53) % 10) / 10 * 1.5)); g.add(w); }
    scene.add(g); herd = { g, gang, dir, t: 0 };
  };
  /* Teemo's mushroom: a green skull with a fuse. It lies at his feet, he swings his blowgun at it like a golf club, and it flies, as wide as a hex (YouTube stills 22WtAnm0wEo, QcbT9ODgst4) */
  const skulls = [];
  const skullOf = proto => {
    if (proto.skull !== undefined) return proto.skull; const src = proto.root.getObjectByName('Mushroom_all'); if (!src) return proto.skull = null;
    const g = src.geometry.clone(), P = g.attributes.position, p = new Float32Array(P.count * 3), v = new THREE.Vector3(); for (let i = 0; i < P.count; i++) v.fromBufferAttribute(P, i).toArray(p, i * 3);
    ['skinIndex', 'skinWeight'].forEach(n => g.deleteAttribute(n)); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()), z = g.boundingBox.getSize(new THREE.Vector3()), k = 1 / Math.max(z.x, z.z, 1e-3); g.translate(-c.x, -c.y, -c.z); g.scale(k, k, k);
    return proto.skull = { g, m: src.material };
  };
  const skull = (a, b, d) => { const s = a?.pos && b?.pos && skullOf(a.proto); if (!s) return; const o = new THREE.Mesh(s.g, s.m); o.castShadow = true; shady(o); o.frustumCulled = false; scene.add(o); a.prop(false); skulls.push({ o, a: { ...a.pos }, b, d, t: 0 }); };
  const toss = dt => { for (let i = skulls.length; i--;) { const k = skulls[i], q = (k.t += dt) / k.d; if (q >= 1) { k.o.removeFromParent(); skulls.splice(i, 1); continue; } const e = k.b.pos; k.o.position.set(k.a.x + (e.x - k.a.x) * q, .75 + 4 * .5 * q * (1 - q), k.a.y + (e.y - k.a.y) * q); k.o.scale.setScalar(1.15 * Math.min(1, .35 + q * 5)); k.o.rotation.set(.25 * Math.sin(q * 7), Math.atan2(k.a.x - e.x, k.a.y - e.y) - Math.PI / 2 + .5 * Math.sin(q * 5), 0); } };
  const gallop = dt => { if (!herd) return; herd.t += dt; herd.g.position.z = herd.dir * herd.t * RUSH; herd.gang.forEach(x => { x.mixer.update(dt); x.m.updateMatrixWorld(true); }); if (herd.t * RUSH > 23) { herd.g.removeFromParent(); herd.gang.forEach(x => { x.mixer.stopAllAction(); x.bones.dispose(); }); herd = null; } };
  const party = () => actors.forEach(a => { if (a.script && a.alive) { a.script = false; a.lift = 0; } if (a.alive && !a.still && !a.dancing) { a.dancing = true; a.busy = 0; a.want = a.home; if (a.state !== 'attack' && a.state !== 'cast') a.loop(); } });
  /* On a slow device the figures never get fewer dots than the screen shows (they looked hazy): the extra dots go first, then the fine shadow map, then every third frame is enough for
     shadows, and last, from the next field on, the smoothing of the edges, which costs a third of a picture. Judged by the middle one of the times between frames, so that a hitch while something loads does not count, twice in a row; a device that then runs freely gets one step back */
  let slow = 0, free = 0, spent = 0; const gaps = []; const step = q => {
    quality = q; settle = 1; slow = free = 0; if (!high()) try { localStorage.setItem('tftLab19.3dq4', q + ':' + Date.now()); } catch (e) { /* storage blocked */ } lean();
    if (q > 1) protos.forEach(p => p.then(thin, () => {}));
    const m = q > 1 ? 1024 : 2048; if (sun.shadow.mapSize.x !== m) { sun.shadow.mapSize.set(m, m); sun.shadow.map?.dispose(); sun.shadow.map = null; turn = 0; /* the very next frame draws the shadows: without them every square of the ground that takes some is dark */ } const d = ratio(); if (d !== gl.getPixelRatio()) gl.setPixelRatio(d); // makes the drawing surface anew by itself; once is enough
  };
  let calm = null; const ease = dt => {
    if (high()) return; const P = window.TL?.pace, at30 = !!P?.slow; if (calm !== at30) { calm = at30; gaps.length = spent = 0; settle = Math.max(settle, 1); slow = free = 0; } // times of the two paces are not mixed
    if (dt > 0.4) return; gaps.push(dt); spent += dt; if (gaps.length < 40 && (spent < 1.5 || gaps.length < 9)) return; const mid = gaps.sort((a, b) => a - b)[gaps.length >> 1]; gaps.length = spent = 0; if (settle > 0) { settle--; return; }
    if (P?.low && !at30) { if (mid > 1 / 42) P.until = performance.now() + 60000; return; } // between fights: 30 even pictures are better than 40 uneven ones; tried again after a minute
    if (mid > (quality > 2 ? 1 / 26 : 1 / 48)) { free = 0; if (++slow > (weak ? 0 : 1) && quality < (mid > 1 / 24 ? 4 : 3)) { if (raised) raised = 2; step(mid > 1 / 24 ? Math.max(3, quality + 1) : quality + 1); } return; } slow = 0;
    if (quality > (weak ? 2 : 0) && mid < 1 / 55 && raised < 1 && ++free > 5) { raised = 1; step(quality - 1); }
  };
  let settle = 1, turn = 0, boom = null, gates = []; const sizer = new ResizeObserver(() => { fit = true; }); let fit = true; sizer.observe(field);
  let then = performance.now(), beat = then;
  const tick = now => {
    ease(Math.min(0.1, Math.max(0, (now - beat) / 1000))); beat = now; if (window.TL?.pace && !window.TL.pace.turn(now)) return;
    const dt = Math.min(0.1, Math.max(0, (now - then) / 1000)); then = now;
    // The combat panel is briefly detached when the simulator re-renders around it.
    if (!canvas.isConnected) { if ((lost += dt) > 1.5) stage.stop(); return; }
    lost = 0; if (fit || !W) { fit = false; resize(); } if (!W || hidden || window.TL?.finisher?.covers) return;
    const cast = gl.shadowMap.needsUpdate = !(turn++ % (high() ? 1 : quality > 2 ? 3 : 2)); // shadows move every other frame
    /* On a slow device whoever only stands on the bench takes a new pose in every other picture, half of them in one, half in the next. Everybody on the field moves in all of them */
    direct(dt * (ended ? 1 : speed)); eat?.step(dt);
    let nth = 0; const half = quality > 2 && !high(); actors.forEach(a => {
      const rests = half && a.still && a.state === 'idle' && a.mix.length < 2 && !a.unit.tactician && !a.walking && !(a.lift > 0) && !a.rims && !a.golds && Math.abs(a.angle - a.seenAt) < 1e-3 && (nth++ + turn & 1) === 1 && !a.rests && a.pos; a.seenAt = a.angle;
      if (rests !== !!a.rests) { a.rests = !!rests; a.model.userData.skeletons?.forEach(k => { k.rests = a.rests; }); } if (a.rests) a.owed = dt; });
    actors.forEach(a => { if (!a.pos || a.rests) return; const own = dt; { const dt = own + (a.owed || 0); a.owed = 0; a.update(dt, ended ? 1 : speed); if (a.barAt != null && a.grown !== a.barAt && (a.grown === a.grow || Math.abs(a.grown - a.barAt) > .02)) ready(a.unit, a); } a.spread(dt * (ended ? 1 : speed)); a.crowdOut(dt * (ended ? 1 : speed)); a.shamble(dt * (ended ? 1 : speed)); a.arms(); a.stained(dt * (ended ? 1 : speed)); if (a.shadeRun) a.shadeOut(dt * (ended ? 1 : speed)); place(a); if (onMove && !a.still && (a.barX !== a.pos.x || a.barY !== a.pos.y)) onMove(a.unit.id, a.barX = a.pos.x, a.barY = a.pos.y); a.glowing(W, H); a.gilded(); if (a.guns) a.gunning(dt * (ended ? 1 : speed), W, H); });
    gallop(dt * (ended ? 1 : speed)); toss(dt * (ended ? 1 : speed)); actors.forEach(a => { a.group.rests = a.rests; }); scene.children.forEach(c => { if (!c.rests) c.updateMatrixWorld(); }); actors.forEach(a => { if (!a.aura || !a.group.visible || a.fan?.aura) return; if (a.recall) a.again(); a.aura.sort(quality > 2 && !high()); a.aura.step(dt, eat ? eat.camera : camera, a.action); });
    actors.forEach(a => {
      if (a.fan) { a.fan.t += dt; if (a.fan.t > a.fan.sec || !a.alive) a.uncrowd(); else a.fan.aura?.step(dt, eat ? eat.camera : camera, a.action); }
      const c = a.cut; if (!c) return; c.t += dt; if (c.t > c.to || !a.pos) { a.cut = null; return; } if (c.t < c.from) return; const id = a.unit.key.match(/tacticians\/(\d+)/)?.[1], f = [Math.sin(a.angle), Math.cos(a.angle)];
      actors.forEach(b => { if (b === a || !b.unit.tactician || !b.pos || !b.group.visible || c.hit?.has(b)) return; const x = b.pos.x - a.pos.x, z = b.pos.y - a.pos.y, l = Math.hypot(x, z); if (l > c.far || (x * f[0] + z * f[1]) < l * c.cos) return; (c.hit ||= new Set()).add(b); b.crowd(a.proto, id, c.sec, quality > 2 && !high(), scene); });
    }); if (gates.length) { gates.forEach(g => g.step(dt, eat ? eat.camera : camera)); gates = gates.filter(g => !g.done); } if (boom) { boom.step(dt, eat ? eat.camera : camera); if (boom.done) boom = null; } lay(); if (cast) shade(); gl.render(scene, eat ? eat.camera : camera);
  };
  const stage = {
    regrade: () => step(quality),
    resting: () => [[...actors.values()].filter(a => a.rests).length, actors.size],
    keys: () => [...actors.values()].map(a => a.unit.key),
    swings: () => Object.fromEntries([...actors].map(([id, a]) => [id, [a.state, a.action?.getClip().name || '', +(a.action?.time || 0).toFixed(3), a.action?.timeScale || 0, a.swing, +(a.clock || 0).toFixed(3), a.beat]])), // the same in detail
    moves: () => Object.fromEntries([...actors].map(([id, a]) => [id, a.state])), // who does what just now (tests/battle3d.js)
    frame(positions, events, sp, t) { if (show) show.now = t; fin?.sync(t); const jump = last && ended; speed = Math.min(sp, 4); last = positions; apply(positions, events, jump); },
    end(positions) { ended = true; last = positions; apply(positions, [], true); party(); },
    // Units outside the fight: [{ id, side, star, key, load, x, z }]. Call again with the full list after every change.
    statics(list) {
      wanted = new Map(list.map(u => [u.id, u]));
      for (const [id, a] of actors) {
        const u = a.still && wanted.get(id); if (!a.still || (u && u.key === a.unit.key && u.side === a.unit.side)) continue;
        leave(id); if (u && a.group.visible) leaving.set(id, a); else { a.dispose(); scene.remove(a.group); } actors.delete(id);
      }
      leaving.forEach((_, id) => { if (!wanted.has(id)) leave(id); });
      list.forEach(u => { const a = actors.get(u.id); if (!a) return add(u, true); const was = a.unit; a.unit = u; if (u.line != null && was.line == null) a.glow(Infinity, u.line); if (u.pose !== was.pose) pose(a, u, was); if (!(a.tear > 0)) a.wear(u.bias); a.grow = u.grow || 1; ready(u, a); if (held.has(u.id)) return; a.lift = 0; a.walking = false; a.moveTo(u.x, u.z, true); a.want = a.home; if (a.state !== 'act') a.loop(); });
      held.forEach((p, id) => { const a = actors.get(id); a?.put({ ...p, run: a.walking }); }); // a redraw never sets anybody walking
    },
    put(id, p) { if (p) held.set(id, p); else held.delete(id); const a = actors.get(id); if (a && p) a.put(p); },
    // the Beast eats the player; false while one of the two is not there yet
    eaten: () => (eat?.t || 0) > 7.75, // long enough to have seen it whole
    devour() { const b = beastOf('P'), tac = actors.get('s:tac:me'); if (!b?.pos || !tac?.pos) return false; Promise.resolve(b.proto.late).then(() => { if (!stopped) eat = devour({ b, tac, camera, crop }); }); return true; },
    size(id, k) { const a = actors.get(id); if (a) a.grow = k; }, // times its usual size
    tint(id, ms, colour) { const a = actors.get(id); if (a && !a.dancing) a.gild(ms, colour); },
    glow(id, ms) { actors.get(id)?.glow(ms); },
    // A five-cost champion became three stars: it turns gold and dances for so long. Waits for a model that is not open yet.
    star(id, ms) { stars.set(id, performance.now() + ms); const a = actors.get(id); if (a) shine(id, a); },
    // both hands on the picture, as x, y of the field
    hands(id) { const a = actors.get(id); if (!a?.group.visible) return null; a.palms ||= ['R_Hand', 'L_Hand'].map(n => a.model.getObjectByName(n)).filter(Boolean); return a.palms.length ? a.palms.map(b => { b.getWorldPosition(palm).project(camera); return { x: (palm.x + 1) / 2 * crop.w, y: (1 - palm.y) / 2 * crop.h }; }) : null; },
    act(id, name, o) { actors.get(id)?.act(name, o); },
    /* A portal at the spot; way: 'arrive' or 'depart'; open for so many seconds. One that is open there already only stays longer */
    gate(D, { at, way, stay }) {
      if (quality > 3 && !high()) return false; const was = gates.find(g => !g.done && g.way === way && Math.hypot(g.o.from[0] - at[0], g.o.from[1] - at[1]) < .3); if (was) { was.keep(stay); return true; }
      const cut = D.cut.filter(e => e.n === way).map(e => ({ ...e, d: Math.min(e.d, stay) })); if (!cut.length) return false; const g = new Boom({ ...D, cut, unit: null }, scene, { from: at, to: () => [at[0], at[1] - 1] }); g.way = way; gates.push(g); return true;
    },
    boom(D, o) { if (quality > 3 && !high()) return false; boom?.stop(); boom = new Boom(D, scene, o); return true; }, // the loser's or the winner's own (boom.js); not on a device that has no room for it
    // a clip most fights never need, found by its name and fetched with the model's other rare clips
    async flair(id, part) { for (let i = 0; i < 50 && !stopped && actors.get(id)?.unit.key !== wanted.get(id)?.key; i++) await new Promise(r => setTimeout(r, 100)); /* he comes back in another model */ const a = actors.get(id), P = a?.proto; if (!P) return false; if (/bias/i.test(part.source)) { a.wear(false); a.tear = 9; } if (P.more) { const m = P.more; P.more = null; P.late = m(); } await P.late; const n = Object.keys(P.named).find(x => part.test(x)); if (n && !stopped) { a.act(n); if (a.tear > 0) a.tear = 1.2; } return !!n; },
    fail() { stage.stop(); onFail?.(); },
    stop() {
      if (stopped) return; stopped = true; if (active === stage) active = null;
      gl.setAnimationLoop(null); sizer.disconnect(); skulls.length = 0; boom?.stop(); boom = null; gates.forEach(g => g.stop()); gates = []; herd?.gang.forEach(x => { x.mixer.stopAllAction(); x.bones.dispose(); }); herd = null; fin?.stop(); fin = null; clear([...actors.values()]); actors.clear();
      ground.geometry.dispose(); sun.dispose(); disc.dispose(); Object.values(discs).forEach(d => d.dispose()); canvas.remove();
    },
  };
  active = stage; gl.clear(); gl.setAnimationLoop(tick);
  if (protos.size > CACHE_MAX) trimCache(new Set(units.map(u => u.key)));
  // A figure that stands in one of several ways; from: what leads there from the way before ("in>loop", names of clips)
  const pose = (a, u, was) => { const late = !was && u.enter && a.proto.late; if (late) a.model.visible = false; /* it comes down from above: not seen standing before that motion is there */ const go = () => { a.model.visible = true; if (stopped || actors.get(u.id) !== a || a.unit.pose !== u.pose || fin && a === beastOf(a.unit.side === 'P' ? 'P' : 'E')) return; const P = u.poses?.[u.pose]; if (!P) return a.loop(); a.act(was ? P.in + '>' + P.loop : u.enter ? u.enter + '>' + P.loop : P.loop + '>' + P.loop, {}); }; Promise.resolve(a.proto.late).then(go, go); };
  const ready = (u, a) => onReady?.(u.id, a.tall * starSize(u) * (1 + (u.tactician ? 1 : .57) * ((a.barAt = a.grown) - 1))); // the bar goes up a little more than half as much as the body (Renekton's duel: 12 and 11 of 119 points for two steps of .17). // height in hex widths
  function shine(id, a) {
    const left = (stars.get(id) || 0) - performance.now(); stars.delete(id); if (left < 300) return;
    a.gild(left); a.dancing = true; a.loop(); Promise.resolve(loadDance(a.proto)).then(() => { if (!stopped && a.dancing) a.loop(); });
  }
  // The figure it had before stays in its place until the new one is there: nothing blinks
  const leaving = new Map(), leave = id => { const a = leaving.get(id); if (a) { leaving.delete(id); a.dispose(); scene.remove(a.group); } };
  /* A figure is shown once its pictures and shaders are on the graphics chip: they go there picture by picture and the shaders are put together aside, instead of all within the frame that first shows it */
  const nextFrame = () => new Promise(ok => { const t = setTimeout(ok, 120); requestAnimationFrame(() => { clearTimeout(t); ok(); }); });
  async function send(proto, a) {
    const maps = new Set(); a.model.traverse(o => { for (const m of [].concat(o.material || [])) if (m.map) maps.add(m.map); });
    let began = performance.now(); for (const t of maps) if (gl.properties.get(t).__version !== t.version) { if (stopped) return; gl.initTexture(t); if (performance.now() - began > 5) { await nextFrame(); began = performance.now(); } }
    if (!stopped) await Promise.race([gl.compileAsync(a.group, camera, scene), new Promise(ok => setTimeout(ok, 1500))]); proto.sent = gl;
  }
  async function add(u, still) {
    let proto; try { proto = await getProto(u.key, u.load, u.scale, u.height); } catch (e) { leave(u.id); return; } // portrait stays
    if (stopped || (still && wanted.get(u.id) !== u) || actors.has(u.id)) return;
    const a = new Actor(proto, u); a.tall = proto.height * proto.fit; a.still = still; a.grow = a.grown = u.grow || 1;
    if (proto.sent !== gl) { await send(proto, a).catch(() => {}); if (stopped || (still && wanted.get(u.id) !== u) || actors.has(u.id)) return a.dispose(); }
    if (u.form && !still) getProto(u.form.key, u.form.load, u.form.scale, u.form.height).then(p => { if (!stopped && actors.get(u.id) === a) a.setForm(p); }, () => {});
    if (u.rare && proto.more) { const m = proto.more; proto.more = null; proto.late = m(); } // clips it needs in any case
    if (u.mount && !still) { const m = proto.more; if (m) { proto.more = null; proto.late = m(); } Promise.all([a.model.getObjectByName('Horse_all') ? null : getRig(u.mount), proto.late]).then(([rig]) => { if (!stopped && actors.get(u.id) === a) a.setMount(rig, u.mount); }, () => {}); }
    if (!still) { a.ring = true; }
    a.group.visible = !!still; actors.set(u.id, a); scene.add(a.group); leave(u.id);
    if (still) { a.moveTo(u.x, u.z, true); if (held.has(u.id)) a.put(held.get(u.id)); } else { if (last) apply(last, [], true); if (ended) party(); }
    if (!still && u.key.includes('wukong')) idle().then(() => { if (!stopped) a.ready6(); }); // his clones must not wait for the cast
    if (!proto.warm) { proto.warm = []; idle().then(() => { if (stopped) { if (!proto.warm.length) proto.warm = null; return; } gl.compile(discs.P, camera, scene); const l = []; a.model.traverse(o => { if (o.isMesh) l.push([o, o.material]); }); l.forEach(([, m]) => [].concat(m).forEach(x => { if (x.map) gl.initTexture(x.map); })); gl.compile(a.model, camera, scene); /* before it comes through the portal */ l.forEach(([o, m]) => { const c = [].concat(m).map(x => melting(x, { value: 0 })); proto.warm.push(...c); o.material = Array.isArray(m) ? c : c[0]; }); gl.compile(a.model, camera, scene); l.forEach(([o, m]) => { o.material = m; }); }); } // the first death must not wait for its shader
    ready(u, a); if (stars.has(u.id)) shine(u.id, a); if (u.line != null) a.glow(Infinity, u.line); if (u.pose) pose(a, u);
    if (u.tactician) { const id = u.key.match(/tacticians\/(\d+)/)?.[1]; if (id) Aura.on(id, a.model, a.body, quality > 2 && !high()).then(x => { if (!x) return; if (stopped || actors.get(u.id) !== a) return x.stop(); a.aura = x; a.recall = u.id === 's:tac:me' && asDoll?.key === u.key && asDoll.game === TL.state?.sim?.id; idle().then(() => x.more(id, scene, shady)).catch(() => {}); }, () => {}); }
    if (u.tactician && proto.more) { const m = proto.more; proto.more = null; still && u.id !== 's:tac:me' ? soon(m) : still ? idle().then(m) : soon(m); }
    if (!still && proto.clips.short && proto.more) soon(() => rest(proto));
    if (!still && proto.dance) setTimeout(() => { if (!stopped && proto.dance) soon(() => !stopped && a.alive && loadDance(proto)).then(() => { if (a.dancing) a.loop(); }); }, 4000);
  }
  /* The other side comes through its portals two seconds into the fight: its figures are made one per picture, not all in the one moment in which the fight begins */
  units.filter(u => u.side === 'P').forEach(u => add(u, false)); (async () => { for (const u of units) if (u.side !== 'P') { if (!last?.some(p => p[0] === u.id)) await nextFrame(); if (stopped) return; add(u, false); } })();
  return stage;
};
