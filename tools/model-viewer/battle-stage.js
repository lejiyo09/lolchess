/* 3D layer over the battle board, through the same camera as js/arena.js. World units are hex widths, origin at the board centre. */
import * as THREE from 'three';
import { loadModel, loadClips } from './skn.js';
import { pickClips, repick } from './clips.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

const MOVE = 0.42; // same as the CSS transition of .ar-u, so health bars stay attached. A hex takes 0.385 s: the next step starts before this one ends, so nobody stops in between
const CACHE_MAX = (navigator.deviceMemory || 8) <= 4 ? 36 : 60; // models kept ready; about 6 MB each
const protos = new Map(); // key → Promise<proto>, oldest first
let renderer = null, active = null, quality = 0;
try { const [q, at] = (localStorage.getItem('tftLab19.3dq') || '0:0').split(':'); if (Date.now() - at < 864e5) quality = Math.min(3, +q || 0); } catch (e) { /* storage blocked */ }
const ratio = () => Math.min(window.devicePixelRatio || 1, [1.5, 1, 0.8, 0.65][quality]);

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
const starSize = u => [1, 1.1, 1.2, 1.3][(u.star || 1) - 1] || 1;
async function loadProto(url, scale = 1, height = 0, id = '') {
  const gltf = await loadModel(url);
  const root = gltf.scene, clips = pickClips(gltf.animations, id), meshes = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    o.frustumCulled = false; meshes.push(o); o.castShadow = ![].concat(o.material).some(m => m.transparent && !m.alphaTest);
    for (const n of Object.keys(o.geometry.attributes)) if (/^(tangent|uv[1-9]|texcoord_|joints_|weights_)/i.test(n)) o.geometry.deleteAttribute(n);
  });
  if (clips.idle) { const m = new THREE.AnimationMixer(root); m.clipAction(clips.idle).play(); m.update(0); }
  root.updateMatrixWorld(true);
  const m = gltf.size || measure(meshes);
  // A model is in metres of 100 game units and a hex is 212 wide, so champions need only the game's own scale. height (in hexes): monsters
  // and the like, whose models come in any size. The limits catch models in other units, and Baron.
  const tall = height || THREE.MathUtils.clamp(m.height * scale / 2.12, 0.3, 2.1);
  const dance = typeof url === 'string' && gltf.asset?.extras?.also?.includes('.dance') ? () => loadClips(url, '.dance').then(c => { clips.dance = pickClips(c).dance; }) : null; // a file of its own: only the end of a fight needs it
  const also = typeof url === 'string' && gltf.asset?.extras?.also || [], named = Object.fromEntries(gltf.animations.map(c => [c.name, c])); // every clip by its name, for tacticians
  const more = () => Promise.all(['.more', '.dance'].filter(x => also.includes(x)).map(x => loadClips(url, x).then(l => l.forEach(c => { named[c.name] = c; })).catch(() => {}))).then(() => repick(clips, Object.values(named), id));
  return { root, clips, dance, named, more, gait: gltf.gait, ...m, fit: height ? Math.min(tall / m.height, 9 * tall / m.width) : tall / m.height };
}
function getProto(key, load, scale, height) {
  let p = protos.get(key);
  if (p) protos.delete(key);
  else {
    p = (async () => { const { url, release } = await load(); try { return await loadProto(url, scale, height, key.match(/([\w-]+)(?:\.glb[^/]*)?$/)?.[1]); } finally { release?.(); } })();
    p.catch(() => protos.delete(key));
  }
  protos.set(key, p);
  return p;
}
const danced = new Map(); // proto → Promise, so a dance is fetched once
const loadDance = p => { if (p.dance && !danced.has(p)) danced.set(p, p.dance().catch(() => {}).finally(() => { p.dance = null; danced.delete(p); })); return danced.get(p); };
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
  for (let i = 0; i < n; i++) { const key = p.getX(i).toFixed(4) + ',' + p.getY(i).toFixed(4) + ',' + p.getZ(i).toFixed(4); let id = seen.get(key); if (id == null) { seen.set(key, id = k++); sum.push(0, 0, 0); } ids[i] = id; }
  const ix = g.index, m = ix ? ix.count : n, at = i => (ix ? ix.getX(i) : i), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i + 2 < m; i += 3) {
    const t = [at(i), at(i + 1), at(i + 2)]; a.fromBufferAttribute(p, t[0]); b.fromBufferAttribute(p, t[1]).sub(a); c.fromBufferAttribute(p, t[2]).sub(a); b.cross(c);
    t.forEach(v => { const q = ids[v] * 3; sum[q] += b.x; sum[q + 1] += b.y; sum[q + 2] += b.z; });
  }
  const out = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const q = ids[i] * 3, l = Math.hypot(sum[q], sum[q + 1], sum[q + 2]) || 1; for (let j = 0; j < 3; j++) out[i * 3 + j] = sum[q + j] / l; }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
};
// The parts of a figure that get the light: the solid ones, or all of them when none is
const solid = model => { const l = []; model.traverse(o => { if (o.isMesh && o.visible && !o.userData.light) l.push(o); }); const s = l.filter(o => !o.material.transparent); (s.length ? s : l).forEach(o => smooth(o.geometry)); return s.length ? s : l; };
/* A unit that dies falls at its own pace for FALL seconds, then breaks up into flakes with white edges within MELT (read off the recording, 15 pictures a second) */
const FALL = 0.37, MELT = 0.24;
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
const gildMaterial = () => {
  const m = new THREE.MeshBasicMaterial({ color: 0xffb400, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  m.onBeforeCompile = s => {
    s.vertexShader = 'varying vec3 gN; varying vec3 gV;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      #ifdef USE_SKINNING
        gN = normalMatrix * objectNormal;
      #else
        gN = normalMatrix * normal;
      #endif
      gV = -mvPosition.xyz;`);
    s.fragmentShader = 'varying vec3 gN; varying vec3 gV;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a *= .22 + pow(1. - abs(dot(normalize(gN), normalize(gV))), 1.6);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'gild'; return m;
};

class Actor {
  constructor(proto, unit) {
    this.unit = unit; this.proto = proto; this.clips = proto.clips; this.named = proto.named; this.fit = proto.fit;
    this.group = new THREE.Group();
    this.model = cloneSkinned(proto.root); this.model.position.set(-proto.cx, -proto.floor, -proto.cz);
    this.body = new THREE.Group(); this.body.add(this.model); this.group.add(this.body);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.mixer.addEventListener('finished', () => { if (this.state === 'act' && this.then) { this.play('act', this.then, true); this.then = null; return; } if (this.state !== 'death' && this.state !== 'cast') this.loop(); });
    this.gait = proto.gait; this.grow = this.grown = 1;
    this.home = unit.side === 'P' ? Math.PI : 0; // toward the opposing half
    this.angle = this.want = this.home; this.body.rotation.y = this.angle;
    this.pos = null; this.alive = true; this.swing = 0; this.busy = 0; this.moving = 0; this.gone = 0; this.dancing = false; this.queue = []; this.left = 0;
    this.play('idle', this.clips.idle, true);
  }
  play(state, clip, repeat, rate = 1) {
    if (!clip) return false;
    const next = this.mixer.clipAction(clip);
    next.reset(); next.setLoop(repeat ? THREE.LoopRepeat : THREE.LoopOnce); next.clampWhenFinished = !repeat; next.timeScale = rate; next.play();
    if (this.action && this.action !== next) this.action.crossFadeTo(next, 0.12, false);
    this.action = next; this.state = state; return true;
  }
  loop() {
    if (!this.alive) return;
    const state = this.dancing && this.clips.dance ? 'dance' : (this.moving > 0 || this.walking) && this.clips.run ? 'run' : 'idle';
    if (this.state !== state) this.play(state, this.clips[state], true);
  }
  // A second shape (Nidalee's cougar): both stay on the body, one is seen
  setForm(proto) {
    const model = cloneSkinned(proto.root), mixer = new THREE.AnimationMixer(model); model.position.set(-proto.cx, -proto.floor, -proto.cz); model.visible = false; this.body.add(model);
    mixer.addEventListener('finished', () => { if (this.state !== 'death' && this.state !== 'cast') this.loop(); });
    this.other = { model, mixer, clips: proto.clips, fit: proto.fit, gait: proto.gait, action: null, state: null }; this.formed = false; if (this.wantForm) this.shift(true);
  }
  shift(on) {
    this.wantForm = on; if (!this.other || this.formed === on) return; this.formed = on; this.dark();
    const o = this.other; this.other = { model: this.model, mixer: this.mixer, clips: this.clips, fit: this.fit, gait: this.gait, action: null, state: null };
    this.mixer.stopAllAction(); this.model.visible = false; Object.assign(this, o); this.model.visible = true; this.loop();
  }
  // Held by the pointer or walking on its own: { x, z, y: height, run, angle }
  put(p) {
    this.pos = { x: p.x, y: p.z }; this.to = { ...this.pos }; this.from = { ...this.pos }; this.lift = p.y || 0; if (p.angle != null) this.want = p.angle;
    const was = this.moving; this.moving = 0; this.walking = !!p.run; this.quiet = 0; if (was || this.walking !== (this.state === 'run')) this.loop();
  }
  /* A clip by name, once (o.fit: squeezed into so many seconds) or again and again until it walks */
  act(name, o = {}) { const [first, then] = String(name).split('>'), c = this.named[first] || this.named[then]; if (o.stay) { this.alive = false; this.gone = -1e9; } if (c) this.play(o.stay ? 'death' : 'act', c, !!o.loop, o.fit ? c.duration / o.fit : 1); this.then = c && !o.stay && this.named[then]; }
  attack(more) { // more: changed by an ability or a passive
    const list = more && this.clips.next?.length ? this.clips.next : this.clips.attack; if (!this.alive || this.busy > 0 || !list.length) return;
    const clip = list[this.swing++ % list.length];
    this.play('attack', clip, false, Math.max(1, clip.duration / 1.1)); // long clips include a slow wind-down
  }
  /* The ability: its clips one after another (clips.js), once per cast. lock: how long the champion does nothing else; what is left after that gives way to the next attack or step */
  release() { if (this.alive && this.state === 'cast') { this.busy = 0; this.queue = []; this.loop(); } } // its channel broke off
  cast(lock = 0.5, n = 1) {
    if (!this.alive) return; const C = this.clips, list = C.third && n % 3 === 0 ? C.third : C.cast || C.attack.slice(0, 1).map(clip => ({ clip, how: '', sec: 0 })); if (!list.length) return;
    const own = s => s.how === '=' ? s.sec : s.how === ':' ? Math.min(s.sec, s.clip.duration) : s.how === '~' ? 0 : s.clip.duration, open = s => s.how === '~' || s.how === '=' && !s.sec, all = list.reduce((t, s) => t + own(s), 0);
    this.queue = list.map(s => { const sec = open(s) ? Math.max(0.3, lock - (list.length > 1 && s.how === '~' ? all : 0)) : list.length === 1 && !s.how ? Math.min(s.clip.duration, Math.max(1.4, lock)) : own(s); return { clip: s.clip, loop: s.how === '~', sec, rate: s.how === '~' || s.how === ':' ? 1 : s.clip.duration / sec }; });
    this.busy = Math.max(lock, 0.5); this.left = 0; this.state = 'cast'; this.follow();
  }
  follow() { const s = this.queue.shift(); if (!s) return this.loop(); this.left += s.sec; this.play('cast', s.clip, s.loop, s.rate); }
  setAlive(alive) {
    if (alive === this.alive) return;
    this.alive = alive; this.gone = 0; this.busy = 0;
    if (alive) { this.state = null; this.group.visible = true; this.loop(); }
    else if (this.clips.death) this.play('death', this.clips.death, false, 1);
    if (alive) this.whole();
  }
  // Half gone: every part of the figure wears a copy of its material with holes in it
  melt(k) {
    if (!this.melted) { this.dark(); this.melted = { k: { value: 0 }, l: [] }; this.model.traverse(o => { if (!o.isMesh || !o.visible) return; const m = o.material; this.melted.l.push([o, m]); o.material = Array.isArray(m) ? m.map(x => melting(x, this.melted.k)) : melting(m, this.melted.k); }); }
    this.melted.k.value = k; if (k > 0.5) this.melted.l.forEach(([o]) => { o.castShadow = false; });
  }
  whole() { this.melted?.l.forEach(([o, m]) => { [].concat(o.material).forEach(x => x.dispose()); o.material = m; o.castShadow = ![].concat(m).some(x => x.transparent && !x.alphaTest); }); this.melted = null; }
  moveTo(x, y, instant) {
    if (this.pos && this.to.x === x && this.to.y === y) return;
    if (!this.pos || instant) { this.pos = { x, y }; this.to = { x, y }; this.from = { x, y }; this.moving = 0; return; }
    this.from = { ...this.pos }; this.to = { x, y }; this.moving = MOVE; this.face(x, y, this.pos);
    if (this.state === 'idle' || this.state === 'cast' && this.busy <= 0) this.loop();
  }
  face(x, y, from = this.to) { const dx = x - from.x, dz = y - from.y; if (dx || dz) this.want = Math.atan2(dx, dz); }
  update(dt, speed) {
    if (this.walking && ++this.quiet > 5) { this.walking = false; if (this.state === 'run') this.loop(); } // walking is told anew every frame; when nobody does any more (the view changed, it arrived), it stands
    this.busy -= dt * speed; if (this.state === 'cast' && (this.left -= dt * speed) <= 0) this.follow(); if (this.air > 0) this.air -= dt * speed;
    if (this.moving > 0) {
      this.moving = Math.max(0, this.moving - dt); const k = 1 - this.moving / MOVE;
      this.pos.x = this.from.x + (this.to.x - this.from.x) * k; this.pos.y = this.from.y + (this.to.y - this.from.y) * k;
      if (!this.moving && this.state === 'run') this.rest = 0.12; // a new step may follow at once
    } else if (this.rest > 0 && (this.rest -= dt) <= 0 && this.state === 'run' && !this.walking) this.loop();
    let d = (this.want - this.angle) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
    this.angle += d * Math.min(1, dt * 12); this.body.rotation.y = this.angle;
    if (!this.alive) { this.gone += dt * speed; const k = (this.gone - (this.clips.death ? FALL : 0)) / MELT; if (k > 1) this.group.visible = false; else if (k > 0) this.melt(k); }
    this.mixer.update(dt * speed);
    if (this.grown !== this.grow) { const d2 = this.grow - this.grown; this.grown = Math.abs(d2) < 0.002 ? this.grow : this.grown + d2 * Math.min(1, dt * 5); }
    if (this.gait) { this.gait.t.value += dt * speed; const k = this.state === 'run' ? 1 : this.air > 0 || this.state === 'cast' ? 0.6 : 0; this.gait.k.value += (k - this.gait.k.value) * Math.min(1, dt * 10); }
  }
  glow(ms) {
    this.until = performance.now() + ms; if (this.rim) return; const l = solid(this.model);
    this.rim = rimMaterial(); this.rims = l.map(o => { const n = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, this.rim) : new THREE.Mesh(o.geometry, this.rim); if (n.isSkinnedMesh) n.bind(o.skeleton, o.bindMatrix); n.frustumCulled = false; n.renderOrder = 5; n.userData.light = true; o.add(n); return n; });
  }
  glowing(w, h) {
    if (!this.rim) return; const left = this.until - performance.now(), px = Math.max(1.5, h / 330); if (left <= 0) return this.dark();
    this.rim.opacity = Math.min(1, left / 450); this.rim.rim.value.set(2 * px / w, 2 * px / h);
  }
  gild(ms, colour) { // colour: a trait lights the figure for a moment
    this.gildEnd = performance.now() + ms; this.gildFor = ms; if (this.gold) return; const l = solid(this.model);
    this.gold = gildMaterial(); if (colour != null) this.gold.color.setHex(colour); this.golds = l.map(o => { const n = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, this.gold) : new THREE.Mesh(o.geometry, this.gold); if (n.isSkinnedMesh) n.bind(o.skeleton, o.bindMatrix); n.frustumCulled = false; n.renderOrder = 4; n.userData.light = true; o.add(n); return n; });
  }
  gilded() { if (!this.gold) return; const left = this.gildEnd - performance.now(); if (left <= 0) return this.ungild(); this.gold.opacity = Math.min(1, (this.gildFor - left) / 200, left / (this.gildFor * .6)); }
  ungild() { this.golds?.forEach(n => n.removeFromParent()); this.gold?.dispose(); this.golds = this.gold = null; this.dancing = false; this.loop(); }
  dark() { this.rims?.forEach(n => n.removeFromParent()); this.rim?.dispose(); this.rims = this.rim = null; }
  dispose() { this.dark(); this.golds?.forEach(n => n.removeFromParent()); this.gold?.dispose(); this.gold = null; this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.model); this.model.traverse(o => o.skeleton?.dispose()); this.other?.model.traverse(o => o.skeleton?.dispose()); }
}

const idle = () => new Promise(ok => window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 400 }) : setTimeout(ok, 30));
let warming = 0;
/* Opens models before they are needed, one at a time while the page has nothing else to do: [{ key, load, scale, height }], most urgent first. A new call replaces the list. */
window.TFT_BATTLE_WARM = async function warm(list) {
  const turn = ++warming;
  for (const u of list.slice(0, CACHE_MAX - 14)) {
    if (turn !== warming) return; if (protos.has(u.key)) continue;
    await idle(); if (turn !== warming) return;
    try { const p = await getProto(u.key, u.load, u.scale, u.height); if (renderer) { await idle(); p.root.traverse(o => { for (const m of [].concat(o.material || [])) if (m.map) renderer.initTexture(m.map); }); } } catch (e) { /* its portrait stays */ }
  }
  trimCache(new Set([...active?.keys() || [], ...list.map(u => u.key)]));
};

/* units: [{ id, side, star, key, load() → { url, release } }]; onReady(id, height) fires when a model replaces its portrait.
   frame(positions, events, speed): positions = [[id, x, z, alive]] in hex widths (the unit's feet). view: from TL.arena.view() */
window.TFT_BATTLE_STAGE = function mount(field, view, units, { onReady, onFail } = {}) {
  active?.fail(); // whoever drew before shows its portraits again and reopens by itself
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: quality < 3, alpha: true, powerPreference: 'high-performance' });
    renderer.debug.checkShaderErrors = false; // asking makes the page wait for the graphics driver
    renderer.setPixelRatio(ratio()); renderer.shadowMap.autoUpdate = false;
    renderer.domElement.className = 'ar-3d'; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.addEventListener('webglcontextlost', () => { const a = active; renderer = null; protos.clear(); a?.fail(); });
  }
  const gl = renderer, canvas = gl.domElement; field.appendChild(canvas);
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xffffff, 0x8888aa, 2.5));
  const { camera: cam, crop, unit } = view, pitch = THREE.MathUtils.degToRad(cam.pitch);
  const palm = new THREE.Vector3(), camera = new THREE.PerspectiveCamera(cam.fov, cam.w / cam.h, 1, 60);
  camera.setViewOffset(cam.w, cam.h, crop.x, crop.y, crop.w, crop.h);
  const aim = new THREE.Vector3((cam.x - 2000) / unit, 0, (2000 - cam.z) / unit);
  camera.position.set(aim.x, Math.sin(pitch) * cam.dist / unit, aim.z + Math.cos(pitch) * cam.dist / unit); camera.lookAt(aim);
  // Units throw a long shadow toward the lower right, as in the game
  const sun = new THREE.DirectionalLight(0xffffff, 0.01), ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.42, depthWrite: false }));
  sun.position.set(-4.4, 9, -5.6); sun.castShadow = true; sun.shadow.mapSize.setScalar(quality > 1 ? 1024 : 2048); sun.shadow.radius = 2; sun.shadow.bias = -0.002;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 6.5, bottom: -6.5, near: 1, far: 24 }); ground.receiveShadow = true; scene.add(sun, ground);
  const actors = new Map(); let wanted = new Map(), W = 0, H = 0, hidden = false, last = null, speed = 1, stopped = false, ended = false, lost = 0; const held = new Map(), stars = new Map();
  const disc = new THREE.CircleGeometry(0.24, 28).rotateX(-Math.PI / 2);
  const discMat = { P: 0x0c140c, E: 0x1a0c0c }; for (const k in discMat) discMat[k] = new THREE.MeshBasicMaterial({ color: discMat[k], transparent: true, opacity: 0.24, depthWrite: false });

  const resize = () => {
    const w = field.clientWidth, h = field.clientHeight; hidden = !w; if (!w || !h || (w === W && h === H)) return;
    W = w; H = h; gl.setSize(W, H, false);
  };
  const place = a => { a.group.position.set(a.pos.x, (a.lift || 0) + (a.air > 0 ? Math.sin(Math.PI * a.air / a.airTime) * 0.7 : 0), a.pos.y); a.body.scale.setScalar(a.fit * starSize(a.unit) * a.grown); };
  const apply = (positions, events, instant) => {
    const at = new Map(positions.map(p => [p[0], p]));
    for (const [id, a] of actors) {
      if (a.still) continue;
      const p = at.get(id); a.group.visible = !!p && (a.alive || a.gone < 1.8);
      if (!p) continue;
      if (instant && !p[3]) { a.alive = false; a.gone = 9; a.group.visible = false; a.moveTo(p[1], p[2], true); continue; }
      a.setAlive(!!p[3]); a.moveTo(p[1], p[2], instant);
    }
    for (const [type, id, target, up, n] of events) {
      if (type === 'v') { if (id === 'form') actors.get(target)?.shift(!!up.k); else if (id === 'cut') actors.get(target)?.release(); continue; }
      const a = actors.get(id); if (a && type === 's' && up) a.air = a.airTime = target; // knocked up
      if (!a || (type !== 'a' && type !== 'c' && type !== 'f')) continue;
      const t = target && at.get(target); if (t) a.face(t[1], t[2]);
      if (type === 'a') a.attack(up); else if (type === 'c') a.cast(up, n);
    }
  };
  const party = () => actors.forEach(a => { if (a.alive && !a.still && !a.dancing) { a.dancing = true; a.moving = 0; a.busy = 0; a.want = a.home; if (a.state !== 'attack' && a.state !== 'cast') a.loop(); } });
  // On a slow device: fewer pixels, then a smaller shadow map. Judged by the average time between frames; remembered for a day.
  let spent = 0, seen = 0; const ease = dt => {
    if (dt > 0.4) return; spent += dt; if (++seen < 40 && spent < 2) return; const mean = spent / seen; spent = seen = 0; if (settle > 0) { settle--; return; }
    if (mean < 1 / 40 || quality > 2) return; quality++; settle = 1; try { localStorage.setItem('tftLab19.3dq', quality + ':' + Date.now()); } catch (e) { /* storage blocked */ }
    if (quality === 2) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; } gl.setPixelRatio(ratio()); W = 0;
  };
  let settle = 1, turn = 0; const sizer = new ResizeObserver(() => { fit = true; }); let fit = true; sizer.observe(field);
  let then = performance.now();
  const tick = now => {
    const dt = Math.min(0.1, Math.max(0, (now - then) / 1000)); then = now; ease(dt);
    // The combat panel is briefly detached when the simulator re-renders around it.
    if (!canvas.isConnected) { if ((lost += dt) > 1.5) stage.stop(); return; }
    lost = 0; if (fit || !W) { fit = false; resize(); } if (!W || hidden) return;
    gl.shadowMap.needsUpdate = !(turn++ & 1); // shadows move every other frame
    actors.forEach(a => { if (!a.pos) return; a.update(dt, ended ? 1 : speed); place(a); a.glowing(W, H); a.gilded(); });
    gl.render(scene, camera);
  };
  const stage = {
    keys: () => [...actors.values()].map(a => a.unit.key),
    moves: () => Object.fromEntries([...actors].map(([id, a]) => [id, a.state])), // who does what just now (tests/battle3d.js)
    frame(positions, events, sp) { const jump = last && ended; speed = Math.min(sp, 4); last = positions; apply(positions, events, jump); },
    end(positions) { ended = true; last = positions; apply(positions, [], true); party(); },
    // Units outside the fight: [{ id, side, star, key, load, x, z }]. Call again with the full list after every change.
    statics(list) {
      wanted = new Map(list.map(u => [u.id, u]));
      for (const [id, a] of actors) {
        const u = a.still && wanted.get(id); if (!a.still || (u && u.key === a.unit.key && u.side === a.unit.side)) continue;
        a.dispose(); scene.remove(a.group); actors.delete(id);
      }
      list.forEach(u => { const a = actors.get(u.id); if (!a) return add(u, true); a.unit = u; a.grow = u.grow || 1; ready(u, a); if (held.has(u.id)) return; a.lift = 0; a.walking = false; a.moveTo(u.x, u.z, true); a.want = a.home; if (a.state !== 'act') a.loop(); });
      held.forEach((p, id) => { const a = actors.get(id); a?.put({ ...p, run: a.walking }); }); // a redraw never sets anybody walking
    },
    put(id, p) { if (p) held.set(id, p); else held.delete(id); const a = actors.get(id); if (a && p) a.put(p); },
    size(id, k) { const a = actors.get(id); if (a) a.grow = k; }, // times its usual size
    tint(id, ms, colour) { const a = actors.get(id); if (a && !a.dancing) a.gild(ms, colour); },
    glow(id, ms) { actors.get(id)?.glow(ms); },
    // A five-cost champion became three stars: it turns gold and dances for so long. Waits for a model that is not open yet.
    star(id, ms) { stars.set(id, performance.now() + ms); const a = actors.get(id); if (a) shine(id, a); },
    // both hands on the picture, as x, y of the field
    hands(id) { const a = actors.get(id); if (!a?.group.visible) return null; a.palms ||= ['R_Hand', 'L_Hand'].map(n => a.model.getObjectByName(n)).filter(Boolean); return a.palms.length ? a.palms.map(b => { b.getWorldPosition(palm).project(camera); return { x: (palm.x + 1) / 2 * crop.w, y: (1 - palm.y) / 2 * crop.h }; }) : null; },
    act(id, name, o) { actors.get(id)?.act(name, o); },
    // a clip most fights never need, found by its name and fetched with the model's other rare clips
    async flair(id, part) { const a = actors.get(id), P = a?.proto; if (!P) return false; if (P.more) { const m = P.more; P.more = null; P.late = m(); } await P.late; const n = Object.keys(P.named).find(x => part.test(x)); if (n && !stopped) a.act(n); return !!n; },
    fail() { stage.stop(); onFail?.(); },
    stop() {
      if (stopped) return; stopped = true; if (active === stage) active = null;
      gl.setAnimationLoop(null); sizer.disconnect(); actors.forEach(a => a.dispose()); actors.clear();
      ground.geometry.dispose(); ground.material.dispose(); sun.dispose(); disc.dispose(); Object.values(discMat).forEach(m => m.dispose()); canvas.remove();
    },
  };
  active = stage; gl.clear(); gl.setAnimationLoop(tick);
  if (protos.size > CACHE_MAX) trimCache(new Set(units.map(u => u.key)));
  const ready = (u, a) => onReady?.(u.id, a.tall * starSize(u)); // height in hex widths
  function shine(id, a) {
    const left = (stars.get(id) || 0) - performance.now(); stars.delete(id); if (left < 300) return;
    a.gild(left); a.dancing = true; a.loop(); Promise.resolve(loadDance(a.proto)).then(() => { if (!stopped && a.dancing) a.loop(); });
  }
  async function add(u, still) {
    let proto; try { proto = await getProto(u.key, u.load, u.scale, u.height); } catch (e) { return; } // portrait stays
    if (stopped || (still && wanted.get(u.id) !== u) || actors.has(u.id)) return;
    const a = new Actor(proto, u); a.tall = proto.height * proto.fit; a.still = still; a.grow = a.grown = u.grow || 1;
    if (u.form && !still) getProto(u.form.key, u.form.load, u.form.scale, u.form.height).then(p => { if (!stopped && actors.get(u.id) === a) a.setForm(p); }, () => {});
    if (!still) { const ring = new THREE.Mesh(disc, discMat[u.side]); ring.position.y = 0.01; a.group.add(ring); }
    a.group.visible = !!still; actors.set(u.id, a); scene.add(a.group);
    if (still) { a.moveTo(u.x, u.z, true); if (held.has(u.id)) a.put(held.get(u.id)); } else { if (last) apply(last, [], true); if (ended) party(); }
    if (!still && !proto.warm) { proto.warm = []; idle().then(() => { if (stopped) return; const l = []; a.model.traverse(o => { if (o.isMesh) l.push([o, o.material]); }); l.forEach(([o, m]) => { const c = [].concat(m).map(x => melting(x, { value: 0 })); proto.warm.push(...c); o.material = Array.isArray(m) ? c : c[0]; }); gl.compile(a.model, camera, scene); l.forEach(([o, m]) => { o.material = m; }); }); } // the first death must not wait for its shader
    ready(u, a); if (stars.has(u.id)) shine(u.id, a);
    if (u.tactician && proto.more) { const m = proto.more; proto.more = null; idle().then(m); }
    if (!still && proto.clips.short && proto.more) { const m = proto.more; proto.more = null; idle().then(m); } // the rest of its ability
    if (!still && proto.dance) setTimeout(() => { if (!stopped) Promise.resolve(loadDance(proto)).then(() => { if (a.dancing) a.loop(); }); }, 1500);
  }
  units.forEach(u => add(u, false));
  return stage;
};
