/* The client's own skeletons (.skl) and motions (.anm), as published on CommunityDragon. Everything stays in the client's space (its units, x to the other side) */
import * as THREE from 'three';
import { tag } from './effects.js';

/* { joints: [{ name, key, parent, t, r, s, inverse }], influences } : a vertex names an influence, that names a joint */
export function readSkeleton(buf) {
  const v = new DataView(buf), f = o => v.getFloat32(o, true), i = o => v.getInt32(o, true), n = v.getUint16(14, true), many = i(16), J = i(20), L = i(28), text = o => { const b = []; for (let c; (c = v.getUint8(o)); o++) b.push(c); return new TextDecoder().decode(new Uint8Array(b)); };
  if (v.getUint32(4, true) !== 0x22fd4fc3) throw new Error('skl'); const joints = [], byId = new Map();
  for (let k = 0; k < n; k++) {
    const o = J + k * 100, V = p => new THREE.Vector3(f(p), f(p + 4), f(p + 8)), Q = p => new THREE.Quaternion(f(p), f(p + 4), f(p + 8), f(p + 12)), j = { name: text(o + 96 + i(o + 96)), parent: v.getInt16(o + 4, true), t: V(o + 16), s: V(o + 28), r: Q(o + 40), inverse: new THREE.Matrix4().compose(V(o + 56), Q(o + 80), V(o + 68)) };
    j.key = tag(j.name); j.old = v.getUint32(o + 8, true); joints.push(j); byId.set(v.getInt16(o + 2, true), k);
  }
  joints.forEach(j => { j.parent = j.parent < 0 ? -1 : byId.get(j.parent) ?? -1; }); return { joints, influences: Array.from({ length: many }, (_, k) => byId.get(v.getInt16(L + k * 2, true)) ?? 0) };
}

/* The number a motion knows a joint by (another one than everywhere else) */
const elf = s => { let h = 0; for (const c of new TextEncoder().encode(s.toLowerCase())) { h = ((h << 4) + c) >>> 0; const g = h & 0xf0000000; if (g) h ^= g >>> 24; h = (h & ~g) >>> 0; } return h; };
const R2 = Math.SQRT1_2, unpack = (a, b, c) => { // a turn in 48 bits: the greatest part is left out
  const top = c >> 13 & 3, p = [(c & 0x1fff) << 2 | b >> 14, (b & 0x3fff) << 1 | a >> 15, a & 0x7fff].map(x => x / 32767 * 2 * R2 - R2); p.splice(top, 0, Math.sqrt(Math.max(0, 1 - p[0] * p[0] - p[1] * p[1] - p[2] * p[2]))); return p;
};
/* { long, fps, tracks: Map(number of the joint → { t, r, s }) }, each { at: times, v: values, n: numbers each, soft: keys with a curve between them } */
export function readMotion(buf) {
  const v = new DataView(buf), magic = new TextDecoder().decode(new Uint8Array(buf, 0, 8)), ver = v.getUint32(8, true), u = o => v.getUint32(o, true), h = o => v.getUint16(o, true), f = o => v.getFloat32(o, true), tracks = new Map();
  if (magic === 'r3d2canm') {
    const joints = u(24), keys = u(28), long = f(36), fps = f(40), box = k => [f(68 + k * 4), f(72 + k * 4), f(76 + k * 4)], tMin = box(0), tMax = box(3), sMin = box(6), sMax = box(9), at = u(116) + 12, names = u(124) + 12, raw = Array.from({ length: joints }, () => [[], [], []]);
    for (let k = 0; k < keys; k++) { const o = at + k * 10, id = h(o + 2), a = h(o + 4), b = h(o + 6), c = h(o + 8), kind = id >> 14, j = raw[id & 0x3fff]; if (!j || kind > 2) continue; const lo = kind === 1 ? tMin : sMin, hi = kind === 1 ? tMax : sMax; j[kind].push([h(o) / 65535 * long, kind ? [a, b, c].map((x, i) => lo[i] + x / 65535 * (hi[i] - lo[i])) : unpack(a, b, c)]); }
    raw.forEach((j, i) => { const pack = (l, n) => { l.sort((a, b) => a[0] - b[0]); return { at: Float32Array.from(l, x => x[0]), v: Float32Array.from(l.flatMap(x => x[1])), n, soft: true }; }; tracks.set(u(names + i * 4), { r: pack(j[0], 4), t: pack(j[1], 3), s: pack(j[2], 3) }); }); return { long, fps, tracks };
  }
  if (magic !== 'r3d2anmd') throw new Error('anm'); if (ver === 3) { // the oldest: names in full
    const joints = u(16), frames = u(20), fps = u(24), at = Float32Array.from({ length: frames }, (_, k) => k / fps); let o = 28;
    for (let i = 0; i < joints; i++) { const name = new TextDecoder().decode(new Uint8Array(buf, o, 32)).split('\0')[0]; o += 36; const r = new Float32Array(frames * 4), t = new Float32Array(frames * 3); for (let k = 0; k < frames; k++, o += 28) { for (let x = 0; x < 4; x++) r[k * 4 + x] = f(o + x * 4); for (let x = 0; x < 3; x++) t[k * 3 + x] = f(o + 16 + x * 4); } tracks.set(elf(name), { r: { at, v: r, n: 4 }, t: { at, v: t, n: 3 }, s: { at: [], v: [], n: 3 } }); } return { long: (frames - 1) / fps, fps, tracks };
  }
  const joints = u(28), frames = u(32), step = f(36), names = u(40) + 12, vec = u(52) + 12, quat = u(56) + 12, grid = u(60) + 12, at = Float32Array.from({ length: frames }, (_, k) => k * step), full = ver === 4, wide = full ? 12 : 6;
  const vectors = k => [0, 4, 8].map(x => f(vec + k * 12 + x)), turns = k => full ? [0, 4, 8, 12].map(x => f(quat + k * 16 + x)) : unpack(h(quat + k * 6), h(quat + k * 6 + 2), h(quat + k * 6 + 4)), rows = Array.from({ length: joints }, () => ({ t: new Float32Array(frames * 3), s: new Float32Array(frames * 3), r: new Float32Array(frames * 4) }));
  for (let k = 0; k < frames; k++) for (let i = 0; i < joints; i++) { const o = grid + (k * joints + i) * wide + (full ? 4 : 0), j = rows[i]; if (full && !k) j.key = u(o - 4); j.t.set(vectors(h(o)), k * 3); j.s.set(vectors(h(o + 2)), k * 3); j.r.set(turns(h(o + 4)), k * 4); }
  rows.forEach((j, i) => tracks.set(j.key ?? u(names + i * 4), { t: { at, v: j.t, n: 3 }, s: { at, v: j.s, n: 3 }, r: { at, v: j.r, n: 4 } })); return { long: (frames - 1) * step, fps: 1 / step, tracks };
}

/* The value of a track at a moment; between the keys of a packed motion runs the client's curve */
const out = [0, 0, 0, 0];
function look(k, time) {
  const { at, v, n } = k, m = at.length; if (!m) return null; let i = k.i || 0; if (i >= m || at[i] > time) i = 0; while (i + 1 < m && at[i + 1] <= time) i++; k.i = i; const j = Math.min(m - 1, i + 1), d = at[j] - at[i], x = d > 0 ? Math.min(1, Math.max(0, (time - at[i]) / d)) : 0, p = (a, c) => v[a * n + c];
  if (!d || !x) { for (let c = 0; c < n; c++) out[c] = p(i, c); return out; }
  const side = (a, b) => { if (n < 4) return 1; let s = 0; for (let c = 0; c < 4; c++) s += p(a, c) * p(b, c); return s < 0 ? -1 : 1; }, sj = side(i, j);
  if (!k.soft) for (let c = 0; c < n; c++) out[c] = p(i, c) * (1 - x) + p(j, c) * sj * x;
  else { const a = Math.max(0, i - 1), b = Math.min(m - 1, j + 1), sa = side(i, a), sb = sj * side(j, b), wi = d / (at[j] - at[a]), wo = d / (at[b] - at[i]), x2 = x * x, x3 = x2 * x; for (let c = 0; c < n; c++) { const A = p(i, c), B = p(j, c) * sj, g = (B - p(a, c) * sa) * wi, h = (p(b, c) * sb - A) * wo; out[c] = (2 * x3 - 3 * x2 + 1) * A + (x3 - 2 * x2 + x) * g + (3 * x2 - 2 * x3) * B + (x3 - x2) * h; } }
  if (n === 4) { const l = Math.hypot(...out) || 1; for (let c = 0; c < 4; c++) out[c] /= l; } return out;
}

/* A skeleton that can take poses. node(name) → the joint as an Object3D */
export class Rig {
  constructor(skl) {
    this.skl = skl; this.root = new THREE.Group(); this.bones = skl.joints.map(j => { const b = new THREE.Bone(); b.name = j.name; return b; }); this.by = new Map(skl.joints.map((j, i) => [j.key, this.bones[i]])); this.old = new Map(skl.joints.map((j, i) => [j.old, this.bones[i]])); skl.joints.forEach((j, i) => (j.parent < 0 ? this.root : this.bones[j.parent]).add(this.bones[i])); this.rest();
    this.skeleton = new THREE.Skeleton(skl.influences.map(i => this.bones[i]), skl.influences.map(i => skl.joints[i].inverse));
  }
  rest() { this.skl.joints.forEach((j, i) => { const b = this.bones[i]; b.position.copy(j.t); b.quaternion.copy(j.r); b.scale.copy(j.s); }); }
  node(n) { return this.by.get(tag(String(n))) || null; }
  pose(motion, time) { this.rest(); for (const [k, j] of motion.tracks) { const b = this.old.get(k); if (!b) continue; let x = look(j.t, time); if (x) b.position.set(x[0], x[1], x[2]); x = look(j.r, time); if (x) b.quaternion.set(x[0], x[1], x[2], x[3]); x = look(j.s, time); if (x) b.scale.set(x[0], x[1], x[2]); } }
}
