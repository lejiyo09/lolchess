/* Makes the models of assets/models small and quick to open. Input: GLBs made with
     npx gltf-transform optimize in.glb out.glb --compress meshopt --texture-compress webp --texture-size 1024
   Run from a folder with  npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer :
     node <repo>/tools/pack_models.mjs <in folder> <out folder> [name …]      (folders hold champions/, monsters/, tacticians/)
   out/<kind>/<id>.glb       the figure with the clips the battle uses
   out/<kind>/<id>.dance.glb the victory dance, often longer than all of those together; the battle fetches it after the figures stand
   out/<kind>/<id>.more.glb  the other clips, for the viewer in the catalogue
   asset.extras.also of the first file names the other two that exist.
   What goes: tracks of bones that never move (most of them), keys that lie on the line between their neighbours, vertex data three.js does not read.
   All are gzipped GLBs; skn.js tells by the first two bytes. */
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const need = createRequire(path.join(process.cwd(), 'x.js')), use = n => import(pathToFileURL(need.resolve(n)).href);
const { NodeIO, PropertyType } = await use('@gltf-transform/core'), { ALL_EXTENSIONS, EXTMeshoptCompression } = await use('@gltf-transform/extensions'), { prune, dedup } = await use('@gltf-transform/functions'), { MeshoptDecoder, MeshoptEncoder } = await use('meshoptimizer');
const { pickClips } = await import('./model-viewer/clips.js');
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const [src, out, ...only] = process.argv.slice(2);
const TOL = { translation: 4e-4, rotation: 1.1e-3, scale: 1e-3 }; // metres, quaternion parts, factor (values are also rounded to 1/2048 and 1/8192, which packs better): far below a pixel on the board

const rows = a => { const out = [], n = a.getCount(); for (let i = 0; i < n; i++) out.push(a.getElement(i, [])); return out; };
const near = (a, b, t) => a.every((v, i) => Math.abs(v - b[i]) <= t);
const lerp = (a, b, k, quat) => { const s = quat && a.reduce((x, v, i) => x + v * b[i], 0) < 0 ? -1 : 1, r = a.map((v, i) => v + (s * b[i] - v) * k); if (!quat) return r; const l = Math.hypot(...r) || 1; return r.map(v => v / l); };
function thin(t, v, tol, quat) { // greedy: the longest stretch whose inner keys all lie on the line
  const T = [t[0]], V = [v[0]]; let from = 0;
  for (let i = 2; i <= t.length; i++) {
    let ok = i < t.length;
    for (let k = from + 1; ok && k < i; k++) { const p = lerp(v[from], v[i], (t[k] - t[from]) / (t[i] - t[from]), quat); const q = quat && p.reduce((x, y, n) => x + y * v[k][n], 0) < 0 ? p.map(x => -x) : p; ok = near(q, v[k], tol); }
    if (!ok) { from = i - 1; T.push(t[from]); V.push(v[from]); }
  }
  return [T, V];
}
async function pack(file) {
  const doc = await io.read(path.join(src, file)), root = doc.getRoot(), anims = root.listAnimations(), buffer = root.listBuffers()[0];
  const tracks = [];
  anims.forEach(a => a.listChannels().forEach(c => { const s = c.getSampler(), path = c.getTargetPath(), quat = path === 'rotation'; if (!c.getTargetNode() || s.getInterpolation() !== 'LINEAR') return;
    const t = [...s.getInput().getArray()], v = rows(s.getOutput()); if (v.length !== t.length) throw new Error('keys'); tracks.push({ a, c, s, path, node: c.getTargetNode(), quat, t, v, still: v.every(x => near(x, v[0], TOL[path] / 3)) }); }));
  const length = new Map(anims.map(a => [a, Math.max(...a.listSamplers().map(s => s.getInput().getMax([])[0]))]));
  const of = new Map(); tracks.forEach(k => { const id = k.path; if (!of.has(k.node)) of.set(k.node, {}); (of.get(k.node)[id] ||= []).push(k); });
  const get = { translation: 'getTranslation', rotation: 'getRotation', scale: 'getScale' }, set = { translation: 'setTranslation', rotation: 'setRotation', scale: 'setScale' };
  for (const [node, paths] of of) for (const [p, list] of Object.entries(paths)) { // the same still value in every clip becomes the bone's own
    if (list.length === anims.length && list.every(k => k.still && near(k.v[0], list[0].v[0], TOL[p] / 3))) { const v = list[0].v[0], l = Math.hypot(...v); node[set[p]](p === 'rotation' ? v.map(x => x / l) : v); }
  }
  const kept = new Map(anims.map(a => [a, 0])), last = new Map();
  for (const k of tracks) {
    const rest = k.node[get[k.path]](), flip = k.quat && rest.reduce((x, v, i) => x + v * k.v[0][i], 0) < 0 ? -1 : 1; last.set(k.a, k);
    if (k.still && near(k.v[0].map(x => x * flip), rest, TOL[k.path] / 3)) { k.c.dispose(); k.s.dispose(); continue; }
    kept.set(k.a, kept.get(k.a) + 1); if (k.still) { k.t = [k.t[0]]; k.v = [k.v[0]]; } else [k.t, k.v] = thin(k.t, k.v, TOL[k.path], k.quat);
    k.write = true;
  }
  const inputs = new Map(), acc = (arr, type) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer);
  for (const k of tracks) if (k.write) {
    const id = k.t.join(); if (!inputs.has(id)) inputs.set(id, acc(new Float32Array(k.t), 'SCALAR')); k.s.setInput(inputs.get(id));
    k.s.setOutput(k.quat ? acc(new Int16Array(k.v.flatMap(q => { const l = Math.hypot(...q); return q.map(x => Math.max(-32767, Math.min(32767, Math.round(x / l * 2048) * 16))); })), 'VEC4').setNormalized(true) : acc(new Float32Array(k.v.flat().map(x => k.path === 'translation' ? Math.round(x * 8192) / 8192 : x)), 'VEC3'));
  }
  for (const a of anims) { // a clip must keep its length
    const end = Math.max(0, ...a.listSamplers().map(s => s.getInput().getMax([])[0])), L = length.get(a); if (end >= L - 1e-4) continue; const busy = new Set(a.listChannels().filter(c => c.getTargetPath() === 'translation').map(c => c.getTargetNode())), n = tracks.map(k => k.node).find(n => !busy.has(n)), v = n.getTranslation();
    const s = doc.createAnimationSampler().setInput(acc(new Float32Array([0, L]), 'SCALAR')).setOutput(acc(new Float32Array([...v, ...v]), 'VEC3')).setInterpolation('LINEAR');
    a.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(n).setTargetPath('translation').setSampler(s));
  }
  root.listMeshes().forEach(m => m.listPrimitives().forEach(p => p.listSemantics().filter(s => /^(JOINTS|WEIGHTS|TEXCOORD)_[1-9]|^TANGENT/.test(s)).forEach(s => p.setAttribute(s, null))));
  const used = pickClips(anims.map(a => ({ name: a.getName(), a }))), names = l => new Set(l.filter(Boolean).map(c => c.a.getName())), main = names([used.idle, used.run, ...used.attack, used.cast, used.death]);
  const dance = names([used.dance]), group = n => main.has(n) ? '' : dance.has(n) ? '.dance' : '.more', also = [...new Set(anims.map(a => group(a.getName())))].filter(Boolean);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const whole = await io.writeBinary(doc), sizes = [], stem = file.replace(/\.glb$/, ''); // the files are cut from one, so they agree in every value
  for (const ext of ['', '.dance', '.more']) {
    const to = path.join(out, stem + ext + '.glb'); if (ext && !also.includes(ext)) { fs.rmSync(to, { force: true }); continue; }
    const d = await io.readBinary(whole), r = d.getRoot(); r.listAnimations().filter(a => group(a.getName()) !== ext).forEach(a => a.dispose());
    if (ext) { r.listMeshes().forEach(m => m.dispose()); r.listSkins().forEach(s => s.dispose()); r.listMaterials().forEach(m => m.dispose()); r.listTextures().forEach(m => m.dispose()); }
    await d.transform(prune({ keepLeaves: true, keepAttributes: true, keepExtras: false }), dedup({ propertyTypes: [PropertyType.ACCESSOR] })); if (!ext && also.length) r.getAsset().extras = { also };
    const glb = zlib.gzipSync(await io.writeBinary(d), { level: 9 }); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, glb); sizes.push(glb.length);
  }
  console.log(file, fs.statSync(path.join(src, file)).size, '→', sizes.join(' + '), 'tracks', tracks.length, '→', [...kept.values()].reduce((a, b) => a + b, 0));
}
const files = only.length ? only : ['champions', 'monsters', 'tacticians'].flatMap(k => fs.readdirSync(path.join(src, k)).filter(f => f.endsWith('.glb')).map(f => k + '/' + f));
for (const f of files) await pack(f);
