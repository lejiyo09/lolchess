/* The skeletons and movements of the mythic tacticians, for js/tactician-show.js: their emotes and the scene in which they finish an opponent off.
   The figure itself with all its parts (also those only seen in that scene: dragons, meadows, moons), its textures and the definitions of its effects are read from CommunityDragon;
   only what is not published there, bones and clips, comes from the exported GLBs. Needs the packages of pack_models.mjs. Run
     node <repo>/tools/pack_rigs.mjs <list.json> <out folder> [id …]
   list.json: { id: { glb, skn, graph: files on this disk } }.  Writes out/<id>.fin.glb (the finishing scene) and out/<id>.fx.glb (the other clips), both without a mesh. asset.extras:
     k: figure units per unit of the .skn, way: which axes changed (WAYS), joints: bone of each number in the .skn, ibm: their inverse bind matrices (4 columns of 3), clips: { name in the animation graph: name here } */
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
import { rows, near, thin } from './thin.mjs';
const need = createRequire(path.join(process.cwd(), 'x.js')), use = n => import(pathToFileURL(need.resolve(n)).href);
const { NodeIO, PropertyType } = await use('@gltf-transform/core'), { ALL_EXTENSIONS, EXTMeshoptCompression } = await use('@gltf-transform/extensions'), { prune, dedup } = await use('@gltf-transform/functions'), { MeshoptDecoder, MeshoptEncoder } = await use('meshoptimizer');
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const [listFile, out, ...only] = process.argv.slice(2), LIST = JSON.parse(fs.readFileSync(listFile)), TOL = { translation: 4e-4, rotation: 8e-4, scale: 1e-3 };
const hash = s => { let h = 0x811c9dc5; for (const c of Buffer.from(s.toLowerCase())) h = Math.imul(h ^ c, 0x01000193) >>> 0; return `{${h.toString(16).padStart(8, '0')}}`; };

function skn(file) {
  const b = fs.readFileSync(file), major = b.readUInt16LE(4); let o = 8; const u = () => (o += 4, b.readUInt32LE(o - 4)), parts = [];
  for (let n = u(); n--;) { const name = b.toString('latin1', o, o + 64).split('\0')[0]; o += 64; parts.push({ name, first: u(), count: u(), start: u(), indices: u() }); }
  if (major === 4) u(); const ni = u(), nv = u(); let stride = 52; if (major === 4) { stride = u(); o += 44; } o += ni * 2;
  const v = []; for (let i = 0; i < nv; i++, o += stride) v.push({ p: [b.readFloatLE(o), b.readFloatLE(o + 4), b.readFloatLE(o + 8)], b: [0, 1, 2, 3].map(k => b[o + 12 + k]), w: [0, 1, 2, 3].map(k => b.readFloatLE(o + 16 + k * 4)) });
  return { parts, v };
}
/* Which bone each joint number of the .skn means. The parts both files have tell it for their own bones, vertex by vertex; numbers and bones run in the same order, so what lies between is found by
   how near the vertices are to a bone */
const WAYS = { x: p => [-p[0], p[1], p[2]], xz: p => [p[2], p[1], p[0]] }; // two exporters: x turned round, or x and z exchanged
function match(root, S, way = 'x') {
  const turn = WAYS[way], votes = new Map(), skin = root.listSkins().sort((a, b) => b.listJoints().length - a.listJoints().length)[0], skinOf = new Map(root.listNodes().filter(n => n.getMesh()).map(n => [n.getMesh(), n.getSkin()])), joints = skin.listJoints(), ibm = rows(skin.getInverseBindMatrices()); let k = 0;
  const at = ibm.map(m => { const [a, b, c, , d, e, f, , g, h, i, , x, y, z] = m, D = a * (e * i - f * h) - d * (b * i - c * h) + g * (b * f - c * e); // the place of a bone: where its matrix gives zero
    const sol = [[a, d, g, -x], [b, e, h, -y], [c, f, i, -z]]; const det = (m0, m1, m2) => m0[0] * (m1[1] * m2[2] - m1[2] * m2[1]) - m0[1] * (m1[0] * m2[2] - m1[2] * m2[0]) + m0[2] * (m1[0] * m2[1] - m1[1] * m2[0]); return [0, 1, 2].map(n => { const M = sol.map(r => r.slice(0, 3)); M.forEach((r, q) => { r[n] = sol[q][3]; }); return det(...M) / (D || 1); }); });
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) {
    const part = S.parts.find(x => x.name.toLowerCase() === p.getMaterial()?.getName().toLowerCase()); if (!part) continue;
    const own = skinOf.get(mesh)?.listJoints().map(n => joints.indexOf(n)); if (!own) continue; const P = rows(p.getAttribute('POSITION')), J = rows(p.getAttribute('JOINTS_0')), W = rows(p.getAttribute('WEIGHTS_0')), v = S.v.slice(part.first, part.first + part.count), span = l => Math.max(...l) - Math.min(...l), f = span(P.map(q => q[1])) / span(v.map(q => q.p[1])); if (!(f > 0)) continue; k ||= f; if (Math.abs(f / k - 1) > .01) continue;
    const grid = new Map(), cell = q => q.map(x => Math.round(x * 50)).join(); v.forEach(q => { q.s = turn(q.p).map(x => x * k); const c = cell(q.s); grid.has(c) ? grid.get(c).push(q) : grid.set(c, [q]); });
    P.forEach((q, i) => { let best = null, d = .003; const c = q.map(x => Math.round(x * 50)); for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const n of grid.get([c[0] + x, c[1] + y, c[2] + z].join()) || []) { const e = Math.max(...n.s.map((a, m) => Math.abs(a - q[m]))); if (e < d) { d = e; best = n; } }
      if (best) best.w.forEach((w, g) => { if (w < .05) return; const c = W[i].map((x, m) => Math.abs(x - w) < .004 ? m : -1).filter(m => m >= 0); if (c.length === 1) { const t = votes.get(best.b[g]) || votes.set(best.b[g], new Map()).get(best.b[g]), a = own[J[i][c[0]]]; if (a >= 0) t.set(a, (t.get(a) || 0) + 1); } }); });
  }
  const sure = new Map(); let ok = 0, all = 0; votes.forEach((t, b) => { const [a, n] = [...t].sort((x, y) => y[1] - x[1])[0]; sure.set(b, a); ok += n; t.forEach(x => { all += x; }); });
  const N = 1 + Math.max(...S.v.flatMap(q => q.b.filter((_, i) => q.w[i] > 0))), mid = Array.from({ length: N }, () => [0, 0, 0, 0]); S.v.forEach(q => q.w.forEach((w, i) => { if (w > 0) { const m = mid[q.b[i]], z = w * w; m[3] += z; turn(q.p).forEach((x, n) => { m[n] += x * k * z; }); } }));
  const M = joints.length, INF = 1e9, cost = (b, a) => sure.has(b) ? (sure.get(b) === a ? 0 : 1e5) : !mid[b][3] ? 0 : Math.min(3, Math.hypot(...at[a].map((x, n) => x - mid[b][n] / mid[b][3]))) + (/vfx|buffbone|cam(era)?|fov|_loc$|target/i.test(joints[a].getName()) ? 1 : 0), best = Array.from({ length: N }, () => new Float64Array(M).fill(INF)), from = Array.from({ length: N }, () => new Int32Array(M).fill(-1));
  for (let b = 0; b < N; b++) { let low = b ? INF : 0, i = -1; for (let a = b; a < M; a++) { if (b && best[b - 1][a - 1] < low) { low = best[b - 1][a - 1]; i = a - 1; } if (low < INF) { best[b][a] = low + cost(b, a); from[b][a] = i; } } }
  const list = []; let a = best[N - 1].indexOf(Math.min(...best[N - 1])); for (let b = N - 1; b >= 0; b--) { list[b] = a; a = from[b][a]; }
  let broken = [...sure].filter(([b, x]) => list[b] !== x).length, guess = 0; // an export with its bones in another order: every number on its own
  if (broken > 1) { const taken = new Set(sure.values()); broken = -broken; for (let b = 0; b < N; b++) { if (sure.has(b)) { list[b] = sure.get(b); continue; } if (!mid[b][3]) { list[b] = 0; continue; } let low = INF; for (let a = 0; a < M; a++) if (!taken.has(a) && cost(b, a) < low) { low = cost(b, a); list[b] = a; } taken.add(list[b]); guess++; } }
  return { k, way, joints: list.map(i => joints[i]), ibm: list.map(i => ibm[i]), ok, all, N, broken, guess };
}

async function pack(id) {
  const L = LIST[id], doc = await io.read(L.glb), root = doc.getRoot(), graph = Object.values(JSON.parse(fs.readFileSync(L.graph))).find(v => v?.__type === 'AnimationGraphData'), map = graph.mClipDataMap, tries = Object.keys(WAYS).map(w => match(root, skn(L.skn), w)), R = tries.sort((a, b) => b.ok - a.ok)[0];
  const anims = new Map(root.listAnimations().map(a => [a.getName(), a])), byHash = new Map([...anims.keys()].map(n => [hash(n), n])), low = new Map([...anims.keys()].map(n => [n.toLowerCase(), n])), bare = n => String(n).toLowerCase().replace(/^as_/, '').replace(/[^a-z0-9]/g, '').replace(/damagehurt$/, 'hurt').replace(/daeth$/, 'death'), plainly = new Map([...anims.keys()].map(n => [bare(n), n]));
  const file = c => c.mAnimationResourceData?.mAnimationFilePath?.split('/').pop().replace(/\.anm$/i, '').toLowerCase(), clips = {}; for (const [key, c] of Object.entries(map)) { const n = anims.has(key) ? key : byHash.get(key.toLowerCase()) || low.get(key.toLowerCase()) || low.get(file(c)) || (file(c) && plainly.get(bare(file(c)))); if (n && file(c)) clips[key] = n; }
  const order = n => +(n.match(/(?:fin\w*?|_c|shot)0*(\d+)(?:_new)?$/i)?.[1] || 0), loose = new Map([...anims.keys()].filter(n => /finisher/i.test(n) && order(n)).map(n => [order(n), n])); // an export that calls its clips after their files
  const top = map.Finisher || map[hash('Finisher')]; (top?.mClipNameList || []).forEach((k, i) => { if (!map[k] && !map[hash(k)]) return; if (!clips[k] && loose.has(i + 1)) clips[k] = loose.get(i + 1); });
  const find = n => map[n] ? n : Object.keys(map).find(k => k === hash(String(n))), scene = new Set(), walk = (k, seen = new Set()) => { k = find(k); if (!k || seen.has(k)) return; seen.add(k); if (clips[k]) scene.add(clips[k]); const c = map[k]; (c.mClipNameList || []).forEach(x => walk(x, seen)); (c.mSelectorPairDataList || []).forEach(x => walk(x.mClipName, seen)); }; walk('Finisher');
  const rest = new Set(Object.entries(clips).filter(([k, n]) => !scene.has(n) && !/finisher|recall|classroom|homeguard|respawn/i.test(k + n)).map(([, n]) => n)), names = new Map(); root.listNodes().forEach(n => { let s = n.getName() || 'x', i = 1; const own = s; while (names.has(s.toLowerCase())) s = own + '~' + ++i; n.setName(s); names.set(s.toLowerCase(), n); });
  const events = new Set(); JSON.stringify(graph, (key, v) => { if (/boneName$|JointName/i.test(key) && typeof v === 'string') events.add(v.toLowerCase()); return v; }); for (const x of JSON.stringify(Object.values(JSON.parse(fs.readFileSync(L.skin))).find(v => v?.idleParticlesEffects)?.idleParticlesEffects || []).matchAll(/"boneName": ?"([^"]+)"/g)) events.add(x[1].toLowerCase());
  const keep = new Set(), up = n => { for (let x = n; x; x = x.getParentNode()) keep.add(x); }; R.joints.forEach(up); names.forEach((n, s) => { if (/cam(era|0|_|$)|fov/i.test(s) || events.has(s) || events.has(hash(s))) up(n); });
  root.listMeshes().forEach(m => m.dispose()); root.listSkins().forEach(s => s.dispose()); root.listMaterials().forEach(m => m.dispose()); root.listTextures().forEach(t => t.dispose());
  root.listAnimations().forEach(a => { const use = scene.has(a.getName()) || rest.has(a.getName()); a.listChannels().forEach(c => { if (!use || !keep.has(c.getTargetNode())) { c.getSampler()?.dispose(); c.dispose(); } }); if (!use) a.dispose(); }); root.listNodes().forEach(n => { n.setExtras({}); if (!keep.has(n)) n.dispose(); });
  const buffer = root.listBuffers()[0], inputs = new Map(), acc = (arr, type) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer), get = { translation: 'getTranslation', rotation: 'getRotation', scale: 'getScale' }, long = new Map();
  for (const a of root.listAnimations()) { long.set(a.getName(), +Math.max(...a.listSamplers().map(s => s.getInput().getMax([])[0])).toFixed(4)); for (const c of a.listChannels()) {
    const s = c.getSampler(), p = c.getTargetPath(), quat = p === 'rotation', n = c.getTargetNode(); let t = [...s.getInput().getArray()], v = rows(s.getOutput()); const still = v.every(x => near(x, v[0], TOL[p] / 3)), rest0 = n[get[p]](), flip = quat && rest0.reduce((x, q, i) => x + q * v[0][i], 0) < 0 ? -1 : 1;
    if (still && near(v[0].map(x => x * flip), rest0, TOL[p] / 3)) { c.dispose(); s.dispose(); continue; } if (still) { t = [t[0]]; v = [v[0]]; } else [t, v] = thin(t, v, TOL[p], quat);
    const key = t.join(); if (!inputs.has(key)) inputs.set(key, acc(new Float32Array(t), 'SCALAR')); s.setInput(inputs.get(key)); s.setOutput(quat ? acc(new Int16Array(v.flatMap(q => { const l = Math.hypot(...q); return q.map(x => Math.max(-32767, Math.min(32767, Math.round(x / l * 4096) * 8))); })), 'VEC4').setNormalized(true) : acc(new Float32Array(v.flat().map(x => p === 'translation' ? Math.round(x * 8192) / 8192 : x)), 'VEC3'));
  } }
  root.getAsset().extras = { k: +R.k.toPrecision(7), way: R.way, joints: R.joints.map(n => n.getName()), ibm: R.ibm.flatMap(m => m.filter((_, i) => i % 4 < 3).map(x => +x.toPrecision(7))), clips, long: Object.fromEntries(long) };
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER }); const whole = await io.writeBinary(doc), sizes = [];
  for (const [ext, mine] of [['.fin', scene], ['.fx', rest]]) { if (!mine.size) continue; const d = await io.readBinary(whole); d.getRoot().listAnimations().filter(a => !mine.has(a.getName())).forEach(a => a.dispose()); await d.transform(prune({ keepLeaves: true, keepAttributes: true }), dedup({ propertyTypes: [PropertyType.ACCESSOR] })); const glb = zlib.gzipSync(await io.writeBinary(d), { level: 9 }); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, id + ext + '.glb'), glb); sizes.push(ext + ' ' + glb.length); }
  console.log(id, 'bones', R.N, `sure ${R.ok}/${R.all}`, R.broken ? `BROKEN ${R.broken} guessed ${R.guess}` : '', 'scene', [...scene].join(' '), '|', sizes.join(' '));
}
for (const id of only.length ? only : Object.keys(LIST)) await pack(id).catch(e => console.log(id, 'FAIL', e.message, e.stack.split('\n')[1]));
