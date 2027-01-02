/* The prestige tacticians' own booms (assets/boomfx/<id>.json, baked by tools/bake_booms.py from the client's timelines and effects), played in the field of the fight:
   under the figures what lies on the ground, over them what flies. The client's space: its units, origin in the middle of the board, z to the opponent's side. */
import * as THREE from 'three';
import { CD, got, once, shape, picture, forget, define, need, Effects } from './effects.js';
import { readSkeleton, readMotion } from './rig.js';

const U = 212, none = { shows: () => false, wear: () => null };
/* Any other boom of the client, 'b<id>:<level>': when what happens is in assets/booms.json (tools/bake_cuts.py), what it looks like is read from CommunityDragon as it is played */
const book = () => once('booms', () => got('assets/booms.json').then(r => r.json())), LOOK = CD + 'loadouts/tftdamageskins/';
async function generic(id) {
  const [, n, lv, big] = id.match(/^b(\d+)(?::(\d))?(\+?)$/), x = (await book()).list.find(b => b.id === +n), t = x.tiers.find(t => t.n === +lv) || x.tiers.at(-1), files = [`${x.f}.vfxdefinition`, t.in && `${x.f}_tier${(t.item % 1000 - 1) % 3 + 1}.resourcebin`].filter(Boolean);
  const d = Object.assign({}, ...await Promise.all(files.map(f => got(LOOK + f + '.bin.json').then(r => r.json())))), cut = big && t.cut7 || t.cut, name = new Map(Object.keys(d).map(k => [k.split('/').pop().toLowerCase(), k])), sys = e => ({ from: [0, 0, 0], to: [0, 0, 0], ...e, sys: name.get(e.sys) || e.sys, hit: name.get(e.hit) || e.hit });
  for (const v of Object.values(d)) for (const p of ['complexEmitterDefinitionData', 'simpleEmitterDefinitionData']) if (v?.[p]) v[p] = v[p].filter(e => e && !e.disabled);
  if (x.as) d['as:' + n] = { __type: 'ResourceResolver', resourceMap: Object.fromEntries(Object.entries(x.as).map(([a, b]) => [a, name.get(b) || b])) };
  return { systems: d, cut: cut.map(sys), post: t.post, unit: t.unit && { ...sys(t.unit), mis: name.get(t.unit.sys), tar: name.get(t.unit.hit), speed: t.unit.speed || 1400 }, hit: t.hit };
}
/* A portal of the client, 'z<file>': lying on the ground, one effect for where someone comes out ('arrive'), one for where they leave ('depart') */
async function gate(id) {
  const [, f, way] = id.match(/^z([\w-]+)(?::(arrive|depart))?$/), at = CD + 'loadouts/tftzoomskins/' + f, [d, r] = await Promise.all(['vfxdefinition', 'resourcebin'].map(x => got(`${at}.${x}.bin.json`).then(r => r.json())));
  for (const v of Object.values(d)) for (const p of ['complexEmitterDefinitionData', 'simpleEmitterDefinitionData']) if (v?.[p]) v[p] = v[p].filter(e => e && !e.disabled);
  const map = Object.assign({}, ...Object.values(r).map(v => v?.resourceMap || {})); return { systems: { ...d, ...r }, cut: [['arrive', '{b3bc14c9}', 4], ['depart', '{2fef97b0}', 11.9]].map(([n, k, d]) => ({ k: 'fx', n, t: 0, d, at: 'S', sys: map[k] })).filter(e => !way || e.n === way), hit: 1 };
}
const load = id => once('boom:' + id, async () => {
  const d = await (id[0] === 'z' ? gate(id) : /^b\d/.test(id) ? generic(id) : got(`assets/boomfx/${id}.json`).then(r => r.json())), B = define(d.systems), n = { pics: [], meshes: [], props: [], gone: [], lost: 0, drawn: 0 }, seen = new Set(), shapes = new Map(), rigs = new Map(), file = u => got(u).then(r => r.arrayBuffer());
  [...d.cut, d.unit && { sys: d.unit.mis, hit: d.unit.tar }].forEach(e => { if (e) [e.sys, e.hit].forEach(k => k && need(B, B.get(k), n, seen)); });
  await Promise.all([...[...new Set(n.meshes)].map(u => shape(u).then(g => shapes.set(u, g)).catch(() => {})), ...[...new Set(n.props.flatMap(e => [e.bones, e.motion]))].map(u => file(u).then(b => { rigs.set(u, (/\.skl$/.test(u) ? readSkeleton : readMotion)(b)); }).catch(() => {}))]);
  return { id, B, cut: d.cut, post: d.post, unit: d.unit, hit: d.hit, pics: n.pics, shapes, rigs };
});
/* All of a boom, pictures too. Asked for when the fight begins */
export const readyBoom = id => load(id).then(async D => { const P = D.pics.map(p => picture(...p)); await Promise.all(P.map(p => p.done)); if (P.filter(p => p.bad).length > P.length / 4) { forget(D.pics.map(p => p[0])); throw new Error('pictures'); } D.drop = () => forget(D.pics.map(p => p[0])); return D; });
window.TFT_BOOM = readyBoom;

const sub = (a, b) => a.map((x, i) => x - b[i]), add = (a, b) => a.map((x, i) => x + b[i]), far = v => Math.hypot(...v), mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
/* Turned towards a point: columns right, up, forward */
const facing = (a, b, flat) => { let f = sub(b, a); if (flat) f[1] = 0; const l = far(f); if (l < 1) return [1, 0, 0, 0, 1, 0, 0, 0, 1]; f = f.map(x => x / l); const g = Math.hypot(f[0], f[2]) || 1, r = [f[2] / g, 0, -f[0] / g], u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]]; return [...r, ...u, ...f]; };
const on = (M, v) => [0, 1, 2].map(i => M[i] * v[0] + M[3 + i] * v[1] + M[6 + i] * v[2]);

export class Boom {
  /* o: { from, to: () => [x, z] of the field (hexes, z towards the viewer), shots: [{ at, t, fly }] of the units that still stand, hit(): the blow that counts, hurt(): one before it } */
  constructor(D, scene, o) {
    Object.assign(this, { D, o, t: 0, i: 0, fly: [], stops: [], done: false }); const w = this.world = new THREE.Group(); w.matrixAutoUpdate = false; w.matrix.makeScale(1 / U, 1 / U, -1 / U); scene.add(w); w.updateMatrixWorld(true);
    this.fx = new Effects(w, D.B, none); this.fx.shapes = D.shapes; this.fx.rigs = D.rigs; this.S = this.spot(o.from); this.T = this.spot(o.to()); // who is hit is shoved away afterwards: the effects stay where the blow fell
    this.shots = (D.unit ? o.shots || [] : []).map(s => ({ ...s, at: this.spot(s.at, 70) }));
  }
  spot([x, z], y = 0) { return [x * U, y, -z * U]; }
  play(k, where) { const s = k && this.D.B.get(k); return s ? this.fx.play(s, where) : null; }
  missile(e) {
    const src = e.back || e.one === 'T' ? this.T : this.S, dst = e.back || e.one === 'S' ? this.S : this.T, M = facing(src, e.one ? (e.one === 'S' ? this.T : this.S) : dst, true), a = add(src, e.flat ? e.from : on(M, e.from)), b = add(dst, e.back || e.one ? on(facing(dst, src, true), e.to) : e.flat ? e.to : on(facing(dst, src, true), e.to)), m = { e, a, b, at: a, M: facing(a, b), q: 0, t: 0, gone: 0, v: e.go ? e.go[0] : 0, L: far(sub(b, a)) || 1 };
    if (e.high) m.side = [0, e.high, 0]; if (e.way) { const F = facing(a, b); m.way = q => { const w = e.way; let i = 0; while (i < w.length - 2 && q > w[i + 1][0]) i++; const A = w[i], B = w[i + 1], T = B[0] - A[0] || 1, s = (q - A[0]) / T, s2 = s * s, s3 = s2 * s, h = [2 * s3 - 3 * s2 + 1, (s3 - 2 * s2 + s) * T, 3 * s2 - 2 * s3, (s3 - s2) * T], [x, y, z] = [0, 1, 2].map(k => h[0] * A[1][k] + h[1] * A[3][k] + h[2] * B[1][k] + h[3] * B[2][k]); return add(a, on(F, [y * m.L, z * m.L, x * m.L])); }; } // the client's curve: x ahead, y to the right, z up, in flights
    if (e.arc) m.side = on(facing(a, b, true), [e.arc * m.L * .28, 90, 0]); m.S = this.play(e.sys, () => ({ M: m.M, at: m.at })); this.fly.push(m);
  }
  move(m, dt) {
    const e = m.e; m.t += dt; if (e.stay) { if (m.t > e.stay) { if (m.S) this.fx.end(m.S); if (e.last) this.blow(); return true; } return false; }
    if (e.time) m.q = m.t / e.time; else { if (e.go) m.v = Math.min(e.go[3], Math.max(e.go[2], m.v + e.go[1] * dt)); else m.v = e.speed; m.gone += m.v * dt; m.q = m.gone / m.L; }
    const q = Math.min(1, m.q), was = m.at, h = 4 * q * (1 - q); m.at = m.way ? m.way(q) : mix(m.a, m.b, q); if (m.side) m.at = m.at.map((x, i) => x + m.side[i] * h); if (e.hop) m.at[1] += 60 * h; if (far(sub(m.at, was)) > 1) m.M = facing(was, m.at);
    if (q < 1) return false; if (m.S) e.linger ? this.stops.push({ t: this.t + e.linger, f: () => this.fx.end(m.S) }) : this.fx.end(m.S); const M = facing(m.a, m.b, true); if (e.hit) this.play(e.hit, () => ({ M, at: m.b })); if (e.last) this.blow(); return true;
  }
  blow() { this.stops.push({ t: this.t + (this.D.post || 0), f: () => this.o.hit?.() }); } // Morgana's victim flinches half a second after her chains have struck
  start(e) {
    if (e.k === 'mis') return this.missile(e); if (e.k === 'cam') { const s = this.play(e.sys, () => ({ M: [1, 0, 0, 0, 1, 0, 0, 0, 1], at: mix(this.S, this.T, .5) })); if (s) this.stops.push({ t: e.t + e.d, f: () => this.fx.end(s) }); return; }
    if (e.k === 'hurt') return e.last ? this.blow() : this.o.hurt?.();
    const at = e.at === 'T' ? this.T : this.S, to = e.at === 'T' ? this.S : this.T; let M = facing(at, to, true), p = add(at, on(M, e.off || [0, 0, 0])), by;
    if (e.k === 'beam') { const A = e.a === 'T' ? this.T : this.S, Z = e.b === 'S' ? this.S : this.T, a = add(A, on(facing(A, A === this.S ? this.T : this.S, true), e.from)), b = add(Z, on(facing(Z, Z === this.S ? this.T : this.S, true), e.to)); M = facing(a, b); p = a; by = [1, 1, far(sub(b, a))]; }
    const s = this.play(e.sys, () => ({ M, at: p, by })); if (s) this.stops.push({ t: e.t + e.d, f: () => this.fx.end(s) });
  }
  step(dt, camera) {
    if (this.done) return; const w = this.world; this.D.t = this.t += dt; const C = this.D.cut; while (this.i < C.length && C[this.i].t <= this.t) this.start(C[this.i++]);
    this.shots = this.shots.filter(s => { if (s.t > this.t) return true; const m = { e: { time: s.fly, hit: this.D.unit.tar, high: this.D.unit.high }, side: this.D.unit.high && [0, this.D.unit.high, 0], a: s.at, b: add(this.T, [0, 100, 0]), at: s.at, q: 0, t: this.t - s.t, L: 1 }; m.M = facing(m.a, m.b); m.S = this.play(this.D.unit.mis, () => ({ M: m.M, at: m.at })); this.fly.push(m); return false; });
    this.fly = this.fly.filter(m => !this.move(m, dt)); this.stops = this.stops.filter(s => { if (s.t > this.t) return true; s.f(); return false; });
    this.fx.step(dt); this.fx.draw(camera); w.traverse(n => { if (n.material?.transparent && n.renderOrder < 0) n.material.transparent = false; }); /* what lies on the ground (the darkened arena too) is drawn before the figures; it is still blended */ this.world.updateMatrixWorld(true);
    if (this.t > 14 || this.i >= C.length && !this.fly.length && !this.stops.length && !this.shots.length && !this.fx.live.length) this.stop();
  }
  /* A portal (a boom with one thing in it) stays open so many seconds more */
  keep(s) { this.stops.forEach(x => { x.t = Math.max(this.t, this.t + s); }); }
  stop() { if (this.done) return; this.done = true; this.fx.clear(); this.world.removeFromParent(); }
}
