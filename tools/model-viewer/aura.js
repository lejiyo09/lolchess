/* What a tactician always wears: T1 Orianna's ball, Blitzcrank's lightning, … (assets/tacfx/<id>.json, baked by tools/bake_idle.py from the client's definitions), played on the bones of the packed model */
import * as THREE from 'three';
import { CD, tag, once, got, open, shape, some, picture, hold, define, need, Effects, FLIP } from './effects.js';
import { readSkeleton, readMotion } from './rig.js';
import { loadActs, Acts } from './acts.js';

const load = id => once('aura:' + id, async () => {
  if (!window.TL?.TACFX?.has(String(id))) return null; const r = await fetch(`assets/tacfx/${id}.json`); if (!r.ok) return null; const d = await r.json(), B = define(d.systems), n = { pics: [], meshes: [], props: [], gone: [], lost: 0, drawn: 0 }, seen = new Set(), list = d.idle.map(([k, bone]) => ({ sys: B.get(k), bone })).filter(x => x.sys);
  list.forEach(x => need(B, x.sys, n, seen)); const shapes = new Map(), rigs = new Map(), file = u => got(u).then(r => r.arrayBuffer()), worn = [...seen].some(s => s.list.some(e => e.worn3)); hold(n.pics.map(p => p[0])); let coat = null;
  await Promise.all([...n.pics.map(p => picture(...p).done), ...[...new Set(n.meshes)].map(u => shape(u).then(g => shapes.set(u, g)).catch(() => {})), ...[...new Set(n.props.flatMap(e => [e.bones, e.motion]))].map(u => file(u).then(b => { rigs.set(u, (/\.skl$/.test(u) ? readSkeleton : readMotion)(b)); }).catch(() => {})),
    worn && Promise.all([file(CD + d.skn), file(CD + d.skl)]).then(([skn, skl]) => { coat = { s: open(skn), skl: readSkeleton(skl) }; }).catch(() => {})]);
  const solid = s => s.list.some(e => e.kind === 'mesh' || e.kids.some(k => { const c = B.get(k); return c && c !== s && c.list.some(x => x.kind === 'mesh'); })); list.forEach(x => { x.solid = solid(x.sys); }); return { B, k: d.k, list, shapes, rigs, coat, d: d.acts && d };
});

/* The figure's own mesh once more, part by part, for effects that lie on it. It hangs on the bones of the packed model; k: the client's units in those of the model, x to the other side */
function coatOf(D, model) {
  const { s, skl } = D.coat, K = new THREE.Matrix4().makeScale(-.01 * D.k, .01 * D.k, .01 * D.k), geo = new THREE.BufferGeometry(), n = skl.influences.length; let root = null; model.traverse(o => { root ||= o.isBone ? o : null; });
  const bones = skl.influences.map(j => { for (let x = skl.joints[j]; x; x = skl.joints[x.parent]) { const b = model.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(x.name)); if (b) return b; } return root; }), inverses = skl.influences.map(j => new THREE.Matrix4().multiplyMatrices(K, skl.joints[j].inverse)); if (bones.some(b => !b)) return null;
  const at = Uint16Array.from(s.bones, x => (x >= n ? 0 : x)); [['position', s.pos, 3], ['normal', s.nor, 3], ['uv', s.uv, 2], ['skinWeight', s.weights, 4]].forEach(([k, a, w]) => geo.setAttribute(k, new THREE.BufferAttribute(a, w))); geo.setAttribute('skinIndex', new THREE.BufferAttribute(at, 4)); geo.setIndex(new THREE.BufferAttribute(s.index, 1));
  return { geo, skeleton: new THREE.Skeleton(bones, inverses), names: s.parts.map(p => ({ p, name: tag(p.name) })) };
}

export class Aura {
  /* body: what holds the model and is turned and sized with it */
  static async on(id, model, body, less) { const D = await load(id); return D && (D.list.length || D.d) ? new Aura(D, model, body, less) : null; }
  /* What its motions set off, as soon as that is loaded */
  async more(id, scene, shady) { const d = this.D.d; if (!d) return; const D = await loadActs(id, d); if (!this.gone) this.acts = new Acts(D, this.model, this.world.parent, this.world, scene, shady); }
  constructor(D, model, body, less) {
    this.D = D; this.model = model; this.world = new THREE.Group(); this.world.matrixAutoUpdate = false; this.world.matrix.copy(FLIP).scale(new THREE.Vector3(1, 1, 1).multiplyScalar(.01 * D.k)).setPosition(model.position); body.add(this.world); let coat = null;
    this.fx = new Effects(this.world, D.B, { shows: () => true, wear: (m, only, always) => { coat ||= D.coat && coatOf(D, model); if (!coat) return null; const have = coat.names.filter(x => only && (only.includes(x.name) || always.has(x.name))), L = have.map(x => x.p); if (!L.length) return null; m.side = THREE.BackSide; /* the packed model is the other way round */ const n = new THREE.SkinnedMesh(some(coat.geo, L), m); n.position.copy(model.position); n.bind(coat.skeleton, new THREE.Matrix4()); body.add(n); n.userData.parts = have.map(x => x.name); (this.worn ||= []).push(n); return n; } });
    this.fx.shapes = D.shapes; this.fx.rigs = D.rigs; this.on = []; this.sort(less);
  }
  sort(less) { if (this.less === less) return; this.less = less; this.on.forEach(S => this.fx.end(S, true)); this.on = this.D.list.filter(x => !less || x.solid).map(x => this.fx.play(x.sys, this.seat(x.bone))).filter(Boolean); }
  seat(name) {
    if (name === '') return () => ({ M: [1, 0, 0, 0, 1, 0, 0, 0, 1], at: [0, 0, 0], by: [1, 1, 1] }); // flat on the ground she stands on, whatever way the packed model's bones are turned (68006)
    const b = name && this.model.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name)) || this.model.getObjectByName('Root'), M = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), z = new THREE.Vector3();
    return () => { if (!b) return null; M.copy(this.world.matrixWorld).invert().multiply(b.matrixWorld).multiply(FLIP).decompose(p, q, z); const e = M.makeRotationFromQuaternion(q).elements; return { M: [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]], at: p.toArray(), by: [1, 1, 1] }; };
  }
  /* After the bones have moved, before the picture is drawn */
  step(dt, camera, action) { this.world.updateMatrixWorld(true); this.acts?.step(dt, camera, action, this.less); if (this.only) return; /* no more than what its motions set off */ this.world.visible = !this.acts?.bare; this.fx.step(dt); this.fx.draw(camera); this.world.updateMatrixWorld(true); this.worn?.forEach(n => { if (!this.world.visible || this.acts?.now && !n.userData.parts.some(x => this.acts.now.has(x))) n.visible = false; n.updateMatrixWorld(true); }); }
  /* Out of sight while it is something else */
  hush(on) { this.world.visible = !on; if (this.acts) this.acts.field.visible = !on; this.worn?.forEach(n => { n.visible = !on; }); }
  stop() { this.gone = true; this.acts?.stop(); this.fx.clear(); this.world.removeFromParent(); this.worn?.forEach(n => n.removeFromParent()); }
}
