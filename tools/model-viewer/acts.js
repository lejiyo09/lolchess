/* What a tactician's motions set off in the client: effects from its joints, parts that come and go (Jhin's violin and piano, Gwen as her doll, faces). From assets/tacfx/<id>.json: acts, skin (tools/bake_idle.py) */
import * as THREE from 'three';
import { CD, FPS, tag, once, got, open, shape, some, picture, url, define, need, Effects, FLIP } from './effects.js';
import { readSkeleton, readMotion, Rig } from './rig.js';

const file = u => got(u).then(r => r.arrayBuffer()), all = l => Promise.all(l.map(p => p.catch(() => {})));
/* Everything its acts need, once for all figures of that kind */
export const loadActs = (id, d) => once('acts:' + id, async () => {
  const B = define(d.systems), n = { pics: [], meshes: [], props: [], gone: [], lost: 0, drawn: 0 }, seen = new Set(), shapes = new Map(), rigs = new Map(), motions = new Map(), A = d.acts; let s, skl;
  for (const a of Object.values(A)) for (const [, , k] of [...(a.fx || []), ...(a.row || [])]) need(B, B.get(k), n, seen);
  await Promise.all([file(CD + d.skn).then(b => { s = open(b); }), file(CD + d.skl).then(b => { skl = readSkeleton(b); })]);
  await all([...n.pics.map(p => picture(...p).done), ...[...new Set(n.meshes)].map(u => shape(u).then(g => shapes.set(u, g))), ...[...new Set(n.props.flatMap(e => [e.bones, e.motion]))].map(u => file(u).then(b => rigs.set(u, (/\.skl$/.test(u) ? readSkeleton : readMotion)(b)))), ...[...new Set(Object.values(A).map(a => a.anm).filter(Boolean))].map(u => file(CD + u).then(b => motions.set(u, readMotion(b))))]);
  // the figure's mesh: x is mirrored on the packed bones, and once more by the field it hangs in
  const geo = new THREE.BufferGeometry(), most = skl.influences.length;
  [['position', s.pos, 3], ['normal', s.nor, 3], ['uv', s.uv, 2], ['skinWeight', s.weights, 4]].forEach(([k, a, w]) => geo.setAttribute(k, new THREE.BufferAttribute(a, w))); geo.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(s.bones, x => (x >= most ? 0 : x)), 4)); geo.setIndex(new THREE.BufferAttribute(s.index, 1));
  const parts = s.parts.map(p => ({ p, name: tag(p.name), face: /eye|mouth|brow|blush|tear/i.test(p.name) })), hide = new Set(d.skin.hide), look = (a, t) => { const on = new Set(parts.map(x => x.name).filter(x => !hide.has(x))); for (const [from, to, show, off] of a?.sub || []) if (t >= from && (!to || t < to)) { show.forEach(x => on.add(x)); off.forEach(x => on.delete(x)); } return on; }, key = S => [...S].filter(x => parts.some(p => p.name === x)).sort().join(), usual = key(look(A.Idle_Base, 1));
  Object.values(A).forEach(a => { (a.sub ||= []).sort((x, y) => x[0] - y[0]); a.fx ||= []; }); for (const k in A) A[k].dressed = k !== 'Death' && !/^(Idle|Run)/.test(k) && [0, ...A[k].sub.flatMap(x => [x[0], x[1]])].some(t => key(look(A[k], t + .01)) !== usual);
  return { B, A, k: d.k, halt: d.halt, skl, shapes, rigs, motions, geo, parts, look, own: d.skin.own, tex: d.skin.tex, other: d.other, pics: new Map() };
});

/* The bones of a packed model have the axes of the client's joints, mirrored (K). Not so in a model that came out of another tool (68006): there it is worked out for every bone what lies between the two while
   nothing is moved. Where the joints sit is the same in both, so the way from one space to the other follows from that */
const turned = (skl, packed, model, K) => {
  const bind = new Map(), all = [], out = new Map(), M = () => new THREE.Matrix4(); model.traverse(o => { if (o.isSkinnedMesh) o.skeleton.bones.forEach((b, i) => { if (!bind.has(b)) bind.set(b, o.skeleton.boneInverses[i]); }); });
  skl.joints.forEach((j, i) => { const inv = bind.get(packed[i]); if (inv) all.push({ i, inv, own: inv.clone().invert(), rest: j.inverse.clone().invert() }); }); if (all.length < 8) return out;
  const ways = all.map(a => M().copy(a.own).multiply(K).multiply(skl.joints[a.i].inverse).elements), like = (a, b) => a.every((x, n) => Math.abs(x - b[n]) < (n > 11 ? .05 : .0005)); if (ways.some(w => ways.filter(x => like(w, x)).length > all.length / 2)) return out;
  // least squares: G, with G · (where the client has a joint) = where the packed model has it
  const N = M().set(...Array(16).fill(0)), n = N.elements, R = [0, 1, 2].map(() => [0, 0, 0, 0]); for (const a of all) { const p = [...a.rest.elements.slice(12, 15), 1], q = a.own.elements; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) n[c * 4 + r] += p[r] * p[c]; for (let k = 0; k < 3; k++) for (let r = 0; r < 4; r++) R[k][r] += q[12 + k] * p[r]; }
  N.invert(); const G = M().set(...R.flatMap(v => new THREE.Vector4(...v).applyMatrix4(N).toArray()), 0, 0, 0, 1);
  for (const a of all) out.set(a.i, M().copy(a.inv).multiply(G).multiply(a.rest));
  skl.joints.forEach((j, i) => { if (!packed[i] || out.has(i)) return; const kid = all.find(a => packed[a.i].parent === packed[i]); if (!kid) return; const b = packed[kid.i], own = M().compose(b.position, b.quaternion, b.scale); out.set(i, own.multiply(kid.inv).multiply(G).multiply(j.inverse.clone().invert())); }); // carries nothing itself
  return out;
};

export class Acts {
  /* world: the client's space on the figure (aura.js); scene: what is set off stays behind when it walks on */
  constructor(D, model, body, world, scene, shady) {
    Object.assign(this, { D, model, body, world, shady }); const w = this.field = new THREE.Group(); w.matrixAutoUpdate = false; scene.add(w); this.K = new THREE.Matrix4().makeScale(-.01 * D.k, .01 * D.k, .01 * D.k);
    this.rig = new Rig(D.skl); this.rig.bones.forEach(b => { b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; }); this.packed = D.skl.joints.map(j => model.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(j.name)) || null); this.turns = turned(D.skl, this.packed, model, this.K); this.order = D.skl.joints.map((_, i) => i); const deep = i => { let n = 0; for (let x = i; (x = D.skl.joints[x].parent) >= 0;) n++; return n; }; this.order.sort((a, b) => deep(a) - deep(b));
    this.fx = new Effects(w, D.B, { shows: () => true, wear: (m, only, always) => { const on = this.now || D.look(this.act, 1), L = D.parts.filter(x => only ? only.includes(x.name) || always.has(x.name) : on.has(x.name)).map(x => x.p); return L.length ? this.skin(some(D.geo, L), m) : null; } }); this.fx.heirs = true; /* Jhin's whirl is a fifth of its own size, as in the recording */ this.fx.shapes = D.shapes; this.fx.rigs = D.rigs; this.on = []; this.worn = [];
  }
  skin(g, m) { const n = new THREE.SkinnedMesh(g, m); n.frustumCulled = false; n.bind(this.rig.skeleton, new THREE.Matrix4()); this.field.add(n); return n; }
  /* The client's joints: where the packed model has the bone, there; the others (props, places for effects) as the client's motion moves them */
  pose(motion, t) {
    const { rig, packed, D, K } = this; if (motion) rig.pose(motion, Math.min(motion.long, t)); else rig.rest();
    for (const i of this.order) { const b = rig.bones[i], from = packed[i]; if (from) b.matrixWorld.multiplyMatrices(from.matrixWorld, this.turns.get(i) || K); else { b.updateMatrix(); const p = D.skl.joints[i].parent; b.matrixWorld.multiplyMatrices(p < 0 ? this.world.matrixWorld : rig.bones[p].matrixWorld, b.matrix); } }
  }
  seat(name) {
    const b = name && this.rig.node(name), M = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), z = new THREE.Vector3();
    return () => { M.copy(this.field.matrixWorld).invert().multiply((b || this.world).matrixWorld).decompose(p, q, z); const e = M.makeRotationFromQuaternion(q).elements; return { M: [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]], at: p.toArray(), by: z.toArray() }; };
  }
  /* The figure with the parts of the moment in place of the packed one */
  dress(on) {
    if (!on) { if (this.body3) { this.body3.forEach(x => { x.n.visible = false; }); this.plain?.forEach(o => { o.visible = true; }); this.plain = null; } return; }
    const D = this.D; if (!this.body3) {
      let like = null; this.model.traverse(o => { if (o.isMesh) { const m = [].concat(o.material)[0]; if (!like || like.transparent && !m.transparent) like = m; } }); this.body3 = D.parts.map(x => {
        const u = url(D.own[x.name] || D.tex); let t = D.pics.get(u); if (!t) { const p = picture(u); t = new THREE.Texture(); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; p.done.then(() => { if (!p.ok) return; t.image = p.t.image; t.needsUpdate = true; }); D.pics.set(u, t); }
        const m = like.clone(); m.map = t; m.alphaTest = .3; m.transparent = false; m.depthWrite = true; if (x.face) { m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -1; } const n = this.skin(some(D.geo, [x.p]), m); n.castShadow = true; this.shady?.(n); return { n, name: x.name }; });
    }
    this.body3.forEach(x => { x.n.visible = on.has(x.name); }); if (!this.plain) { this.plain = []; this.model.traverse(o => { if (o.isMesh && o.visible) { this.plain.push(o); o.visible = false; } }); }
  }
  /* The two light sticks of the little Gwen in the crowd. The client's own are not published; their colours are those of its picture of them (t_petchibigwen_ionicspark_props) */
  wave(on) {
    if (!on) { this.wands?.forEach(w => { w.visible = false; }); return; }
    this.wands ||= [0x19e6ff, 0xff4df0].map(c => { const g = new THREE.Group(), glow = new THREE.Mesh(new THREE.CapsuleGeometry(6.2, 22, 4, 12), new THREE.MeshBasicMaterial({ color: c, toneMapped: false })), grip = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 9, 12), new THREE.MeshBasicMaterial({ color: 0xc9d3e6 })); glow.position.y = 22; grip.position.y = 4; glow.castShadow = true; g.add(glow, grip); this.field.add(g); return g; });
    ['R', 'L'].forEach((s, i) => { const [hand, arm] = ['Hand', 'Elbow'].map(n => this.seat(`Doll_${s}_${n}`)().at), w = this.wands[i]; w.visible = true; w.position.fromArray(hand); w.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...hand.map((x, k) => x - arm[k])).normalize()); });
  }
  fire(l) { const S = this.fx.play(this.D.B.get(l[2]), this.seat(l[3])); return S; }
  /* action: the motion it is in. less: a slow machine goes without what every step and breath sets off */
  step(dt, camera, action, less) {
    const w = this.world.matrixWorld.elements, s = Math.hypot(w[4], w[5], w[6]); this.field.matrix.copy(FLIP).scale(new THREE.Vector3(s, s, s)); this.field.updateMatrixWorld(true);
    const clip = (action?.getClip().name || '').replace(/'$/, '') /* battle-stage.js twin(): the same motion blended into itself */, D = this.D, t = action ? action.time : 0, f = t * FPS; let a = D.A[clip]; if (less && a && !a.dressed && /^(Idle|Run)/.test(clip)) a = null;
    if (action !== this.action || clip !== this.clip) {
      this.on.forEach(o => o.S && this.fx.end(o.S)); this.on = (a?.fx || []).map(l => ({ l })); const next = this.row && this.row.first === this.clip && !this.row.then; if (next) this.row.then = clip; else if (this.row && this.row.then !== clip) { this.row.on.forEach(o => o.S && this.fx.end(o.S)); this.row = null; }
      if (a?.row) { this.row?.on.forEach(o => o.S && this.fx.end(o.S)); this.row = { first: clip, t: 0, on: a.row.map(l => ({ l })) }; } this.action = action; this.clip = clip; this.last = -1; this.act = a;
    } else if (t < this.last - .05) this.on.forEach(o => { if (!o.l[4] || (o.n = (o.n || 0) + 1) % (o.l[5] || 1)) return; if (o.S) this.fx.end(o.S); o.S = null; o.did = false; }); // once more from the beginning; [5]: only every so many rounds
    this.last = t; this.pose(a && D.motions.get(a.anm), t); this.now = a?.dressed ? D.look(a, f) : null; this.dress(this.now); this.wave(a?.sticks); this.bare = !!a?.bare?.some(([x, y]) => f >= x && (!y || f < y));
    const run = (L, at) => L.forEach(o => { const [from, to] = o.l; if (!o.did && at >= from) { o.did = true; o.S = this.fire(o.l); } if (o.S && to > from && at >= to) { this.fx.end(o.S); o.S = null; } }); run(this.on, f); if (this.row) { this.row.t += dt; run(this.row.on, this.row.t * FPS); }
    this.fx.step(dt); this.fx.draw(camera); this.field.traverse(n => { if (n.material?.transparent && n.renderOrder < 0) n.material.transparent = false; }); /* what lies on the ground is drawn before the figures */ this.field.updateMatrixWorld(true);
  }
  stop() { this.fx.clear(); this.dress(null); this.body3?.forEach(x => { x.n.geometry.dispose(); x.n.material.dispose(); }); this.rig.skeleton.dispose(); this.wands?.forEach(w => w.children.forEach(x => { x.geometry.dispose(); x.material.dispose(); })); this.field.removeFromParent(); }
}
