/* 3D layer over the battle board. World units are board pixels, so a unit's feet land exactly on its DOM hex. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

const PITCH = THREE.MathUtils.degToRad(48), SIN = Math.sin(PITCH), COS = Math.cos(PITCH);
const MOVE = 0.45; // same as the CSS transition of .ar-u, so health bars stay attached
const HEAD = 0.15; // extra canvas above the board (share of its height; matches .ar-3d) for back-row heads
const CACHE_MAX = 24;
const protos = new Map(); // key → Promise<proto>, oldest first
let renderer = null, active = null;

const choose = (clips, want, not) => clips.filter(c => want.test(c.name) && !(not && not.test(c.name)));
function pickClips(clips) {
  const TO = /to_?(idle|run)|into|recall/i;
  const idle = choose(clips, /idle/i, /to_?idle|into|idle_?\d*_?in\d*$|spell|aggro/i)[0] || choose(clips, /idle/i)[0] || clips[0];
  const run = choose(clips, /run|walk|gallop/i, /spell|to_?run|idle|windup|recall/i)[0];
  let attack = choose(clips, /attack|auto/i, /to_?idle|into|end$|mid$|hit$|passive|tumble|ult|frenzy|spell|toidle/i);
  if (!attack.length) attack = choose(clips, /attack|crit/i, TO);
  const cast = choose(clips, /spell|cast/i, /idle|run|loop|recall|out$|winddown|back|end$|windup|dash/i)[0] || choose(clips, /spell|channel/i, TO)[0];
  const death = choose(clips, /death/i)[0];
  const dance = choose(clips, /dance_?loop/i)[0] || choose(clips, /dance/i, /_?in$|intro|start/i)[0] || choose(clips, /celebrat/i)[0];
  return { idle, run, attack: attack.slice(0, 2), cast, death, dance };
}
async function loadProto(url) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const root = gltf.scene, clips = pickClips(gltf.animations), meshes = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    o.frustumCulled = false; meshes.push(o);
    for (const n of Object.keys(o.geometry.attributes)) if (/^(tangent|uv[1-9]|texcoord_|joints_|weights_)/i.test(n)) o.geometry.deleteAttribute(n);
  });
  if (clips.idle) { const m = new THREE.AnimationMixer(root); m.clipAction(clips.idle).play(); m.update(0); }
  root.updateMatrixWorld(true);
  // Size from the main mesh in its idle pose; held weapons and hidden parts would shrink the body.
  meshes.sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count);
  const box = new THREE.Box3();
  if (meshes[0]) {
    const o = meshes[0];
    if (o.isSkinnedMesh) { o.computeBoundingBox(); box.copy(o.boundingBox); } else { o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox); }
    box.applyMatrix4(o.matrixWorld);
  }
  const size = box.isEmpty() ? new THREE.Vector3(1, 1, 1) : box.getSize(new THREE.Vector3());
  // Keep the exports' own size differences, but compressed: a 2 m champion is 0.82 hexes tall, Teemo less, Baron over twice that.
  const tall = THREE.MathUtils.clamp(0.82 * Math.sqrt(size.y / 2), 0.55, 1.9);
  return { root, clips, height: size.y, fit: Math.min(tall / size.y, 1.35 * tall / Math.max(size.x, size.z)), floor: box.isEmpty() ? 0 : box.min.y };
}
function getProto(key, load) {
  let p = protos.get(key);
  if (p) protos.delete(key);
  else {
    p = (async () => { const { url, release } = await load(); try { return await loadProto(url); } finally { release?.(); } })();
    p.catch(() => protos.delete(key));
  }
  protos.set(key, p);
  return p;
}
function trimCache(used) {
  for (const [key, p] of [...protos]) {
    if (protos.size <= CACHE_MAX) return;
    if (used.has(key)) continue;
    protos.delete(key);
    p.then(({ root }) => root.traverse(o => {
      if (!o.isMesh) return;
      o.geometry.dispose(); o.skeleton?.dispose();
      for (const m of [].concat(o.material)) { m.map?.dispose(); m.dispose(); }
    }), () => {});
  }
}

class Actor {
  constructor(proto, unit) {
    this.unit = unit; this.clips = proto.clips; this.fit = proto.fit;
    this.group = new THREE.Group();
    this.model = cloneSkinned(proto.root); this.model.position.y = -proto.floor;
    this.body = new THREE.Group(); this.body.add(this.model); this.group.add(this.body);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.mixer.addEventListener('finished', () => { if (this.state !== 'death') this.loop(); });
    this.home = unit.side === 'P' ? Math.PI : 0; // toward the opposing half
    this.angle = this.want = this.home; this.body.rotation.y = this.angle;
    this.pos = null; this.alive = true; this.swing = 0; this.busy = 0; this.moving = 0; this.gone = 0; this.dancing = false;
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
    const state = this.dancing && this.clips.dance ? 'dance' : this.moving > 0 && this.clips.run ? 'run' : 'idle';
    if (this.state !== state) this.play(state, this.clips[state], true);
  }
  attack() {
    if (!this.alive || this.busy > 0 || !this.clips.attack.length) return;
    const clip = this.clips.attack[this.swing++ % this.clips.attack.length];
    this.play('attack', clip, false, Math.max(1, clip.duration / 1.1)); // long clips include a slow wind-down
  }
  cast() { if (this.alive && this.clips.cast) { this.play('cast', this.clips.cast, false, Math.max(1, this.clips.cast.duration / 1.4)); this.busy = 0.5; } }
  setAlive(alive) {
    if (alive === this.alive) return;
    this.alive = alive; this.gone = 0; this.busy = 0;
    if (alive) { this.state = null; this.group.visible = true; this.loop(); }
    else if (this.clips.death) this.play('death', this.clips.death, false, Math.max(1, this.clips.death.duration / 1.5));
  }
  moveTo(x, y, instant) {
    if (this.pos && this.to.x === x && this.to.y === y) return;
    if (!this.pos || instant) { this.pos = { x, y }; this.to = { x, y }; this.from = { x, y }; this.moving = 0; return; }
    this.from = { ...this.pos }; this.to = { x, y }; this.moving = MOVE; this.face(x, y, this.pos);
    if (this.state === 'idle') this.loop();
  }
  face(x, y, from = this.to) { const dx = x - from.x, dz = (y - from.y) / SIN * 0.8533; if (dx || dz) this.want = Math.atan2(dx, dz); } // board rows are squashed on screen
  update(dt, speed) {
    this.busy -= dt * speed;
    if (this.moving > 0) {
      this.moving = Math.max(0, this.moving - dt); const k = 1 - this.moving / MOVE;
      this.pos.x = this.from.x + (this.to.x - this.from.x) * k; this.pos.y = this.from.y + (this.to.y - this.from.y) * k;
      if (!this.moving && this.state === 'run') this.loop();
    }
    let d = (this.want - this.angle) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
    this.angle += d * Math.min(1, dt * 12); this.body.rotation.y = this.angle;
    if (!this.alive && (this.gone += dt * speed) > (this.clips.death ? 1.8 : 0.2)) this.group.visible = false;
    this.mixer.update(dt * speed);
  }
  dispose() { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.model); this.model.traverse(o => o.skeleton?.dispose()); }
}

/* units: [{ id, side, star, key, load() → { url, release } }]; onReady(id, height) fires when a model replaces its portrait.
   frame(positions, events, speed): positions = [[id, x, y, alive]] with x/y as 0..1 of the board (the unit's feet). */
window.TFT_BATTLE_STAGE = function mount(field, units, { onReady, onFail } = {}) {
  active?.stop();
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.domElement.className = 'ar-3d';
    renderer.domElement.addEventListener('webglcontextlost', () => { const a = active; renderer = null; protos.clear(); a?.fail(); });
  }
  const gl = renderer, canvas = gl.domElement; field.appendChild(canvas);
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xffffff, 0x8888aa, 2.5));
  const camera = new THREE.OrthographicCamera();
  const actors = new Map(); let W = 0, H = 0, last = null, speed = 1, stopped = false, ended = false, lost = 0;
  const disc = new THREE.CircleGeometry(0.34, 28).rotateX(-Math.PI / 2);
  const discMat = { P: 0x4fd18a, E: 0xe5555f }; for (const k in discMat) discMat[k] = new THREE.MeshBasicMaterial({ color: discMat[k], transparent: true, opacity: 0.32, depthWrite: false });

  const resize = () => {
    const w = field.clientWidth, h = field.clientHeight; if (!w || !h || (w === W && h === H)) return;
    W = w; H = h; gl.setSize(W, H * (1 + HEAD), false);
    Object.assign(camera, { left: -W / 2, right: W / 2, top: H * (0.5 + HEAD), bottom: -H / 2, near: 1, far: W * 8 });
    const t = new THREE.Vector3(W / 2, 0, H / 2 / SIN);
    camera.position.set(t.x, SIN * W * 4, t.z + COS * W * 4); camera.lookAt(t); camera.updateProjectionMatrix();
  };
  const place = a => { a.group.position.set(a.pos.x * W, 0, a.pos.y * H / SIN); a.group.scale.setScalar(W / 7.5); a.body.scale.setScalar(a.fit * (1 + 0.1 * ((a.unit.star || 1) - 1))); };
  const apply = (positions, events, instant) => {
    const at = new Map(positions.map(p => [p[0], p]));
    for (const [id, a] of actors) {
      const p = at.get(id); a.group.visible = !!p && (a.alive || a.gone < 1.8);
      if (!p) continue;
      if (instant && !p[3]) { a.alive = false; a.gone = 9; a.group.visible = false; a.moveTo(p[1], p[2], true); continue; }
      a.setAlive(!!p[3]); a.moveTo(p[1], p[2], instant);
    }
    for (const [type, id, target] of events) {
      const a = actors.get(id); if (!a || (type !== 'a' && type !== 'c')) continue;
      const t = target && at.get(target); if (t) a.face(t[1], t[2]);
      if (type === 'a') a.attack(); else a.cast();
    }
  };
  const party = () => actors.forEach(a => { if (a.alive && !a.dancing) { a.dancing = true; a.moving = 0; a.busy = 0; a.want = a.home; if (a.state !== 'attack' && a.state !== 'cast') a.loop(); } });
  let then = performance.now();
  const tick = now => {
    const dt = Math.min(0.1, Math.max(0, (now - then) / 1000)); then = now;
    // The combat panel is briefly detached when the simulator re-renders around it.
    if (!canvas.isConnected) { if ((lost += dt) > 1.5) stage.stop(); return; }
    lost = 0; resize(); if (!W) return;
    actors.forEach(a => { if (!a.pos) return; a.update(dt, ended ? 1 : speed); place(a); });
    gl.render(scene, camera);
  };
  const stage = {
    frame(positions, events, sp) { const jump = last && ended; speed = Math.min(sp, 4); last = positions; apply(positions, events, jump); },
    end(positions) { ended = true; last = positions; apply(positions, [], true); party(); },
    fail() { stage.stop(); onFail?.(); },
    stop() {
      if (stopped) return; stopped = true; if (active === stage) active = null;
      gl.setAnimationLoop(null); actors.forEach(a => a.dispose()); actors.clear();
      disc.dispose(); Object.values(discMat).forEach(m => m.dispose()); canvas.remove();
    },
  };
  active = stage; gl.clear(); gl.setAnimationLoop(tick);
  trimCache(new Set(units.map(u => u.key)));
  units.forEach(async u => {
    let proto; try { proto = await getProto(u.key, u.load); } catch (e) { return; } // portrait stays
    if (stopped) return;
    const a = new Actor(proto, u); const ring = new THREE.Mesh(disc, discMat[u.side]); ring.position.y = 0.01; a.group.add(ring);
    a.group.visible = false; actors.set(u.id, a); scene.add(a.group);
    if (last) apply(last, [], true); if (ended) party();
    onReady?.(u.id, proto.height * proto.fit * (1 + 0.1 * ((u.star || 1) - 1)) * COS); // on-screen height in hex widths
  });
  return stage;
};
