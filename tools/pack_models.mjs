/* Makes the models of assets/models small and quick to open. Input: GLBs made with
     npx gltf-transform optimize in.glb out.glb --compress meshopt --texture-compress webp --texture-size 1024
   Run from a folder with  npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer :
     node <repo>/tools/pack_models.mjs <in folder> <out folder> [name …]      (folders hold champions/, monsters/, tacticians/)
   out/<kind>/<id>.glb       the figure with the clips the battle uses
   out/<kind>/<id>.dance.glb the victory dance, often longer than all of those together; the battle fetches it after the figures stand
   out/<kind>/<id>.more.glb  the other clips, for the viewer in the catalogue
   asset.extras.also of the first file names the other two that exist.
   What goes: separate skeletons and meshes for every part (see join), tracks of bones that never move (most of them), keys that lie on the line between their neighbours, vertex data three.js does not read.
   All are gzipped GLBs; skn.js tells by the first two bytes. */
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const need = createRequire(path.join(process.cwd(), 'x.js')), use = n => import(pathToFileURL(need.resolve(n)).href);
const { NodeIO, PropertyType } = await use('@gltf-transform/core'), { ALL_EXTENSIONS, EXTMeshoptCompression } = await use('@gltf-transform/extensions'), { prune, dedup } = await use('@gltf-transform/functions'), { MeshoptDecoder, MeshoptEncoder } = await use('meshoptimizer');
const { pickClips, clipsOf } = await import('./model-viewer/clips.js');
const { rows, near, lerp, thin } = await import('./thin.mjs');
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const [src, out, ...only] = process.argv.slice(2);
const TOL = { translation: 4e-4, rotation: 1.1e-3, scale: 1e-3 }; // metres, quaternion parts, factor (values are also rounded to 1/2048 and 1/8192, which packs better): far below a pixel on the board

const mul = (a, b) => Array.from({ length: 16 }, (_, i) => { const c = i >> 2, r = i & 3; return a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; });
const inv = m => { // Gauss-Jordan, column-major
  const a = [0, 1, 2, 3].map(r => [0, 1, 2, 3, 4, 5, 6, 7].map(c => c < 4 ? m[c * 4 + r] : +(c - 4 === r)));
  for (let i = 0; i < 4; i++) { let p = i; for (let r = i; r < 4; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r; [a[i], a[p]] = [a[p], a[i]]; if (Math.abs(a[i][i]) < 1e-12) return null; const d = a[i][i]; a[i] = a[i].map(x => x / d); for (let r = 0; r < 4; r++) if (r !== i) { const f = a[r][i]; a[r] = a[r].map((x, c) => x - f * a[i][c]); } }
  return Array.from({ length: 16 }, (_, i) => a[i & 3][4 + (i >> 2)]);
};
/* One skeleton for the whole figure and one mesh per kind of material, where the file has a mesh and a skeleton for every part: the browser then works out
   and draws each figure once or twice instead of up to nine times. Bones that move nothing go. Quantized parts each have a space of their own, hidden in their
   inverse bind matrices; a bone two parts share tells how the spaces relate. */
const EXTRA = { 'champions/rell': { bones: /^H_(Spine[123]|Pelvis|Rump_Helper|Tail[1-6]|[LR]_(Hip|Back_KneeLower|Back_Foot|Back_Toe|Clavicle|Shoulder|Elbow|Front_KneeLower|Front_Foot|Front_Toe)|Neck[12]?|Head|Chest|Saddle|UnderSaddle)$/, clips: /RnB(Idle|AutoAttack1|Gallop|Dance1|Mounted\w+|Spell1|Spell2\w+)$/, apart: { Armor: /^Armor_/, Horse: /^Horse/ } },
  'tacticians/68006': { bones: /^(Doll_|C_VFX|VFX_|Scissors_|[LR]_Buffbone)/, bind: true }, // Ionic Spark Gwen: the client moves her as a doll (a part the export left out) and sets off effects from these
  'champions/dr-mundo-pumped': { drop: /^(Phone|Weapon)$/ }, // Pumped Up: the shirt and the golden case; the trousers (Body) belong to both. The upper half of the suit is not in that file, so the suit is packed from another one
  'champions/kayn-assassin': { drop: /_Base|_Fx$|^Flipbook/ }, // the file holds the ordinary Kayn as well, and the blur of a blow
  'champions/teemo': { apart: { Mushroom: /^Mushroom$/ } }, // lies at his feet while he casts, then flies
  'champions/k-sante': { apart: { Blades: /Weapon/ } },
  'champions/k-sante-allout': { apart: { Ball: /^Ball$/, Blades: /Weapon/ }, drop: /^[LR]WeaponHandle$/, only: /AllOut|Spell2_Dash|Bias_Selection|Death|Dance_Loop|PrismaticCar|Trait_Activation/ }, // All Out: long blades on the other pair of grips; the basketball belongs to the clip Bias_Selection
  'champions/sett': { apart: { Shirt: /^Shirt$/ }, drop: /^Tear$/, solid: true } }; // the shirt is taken off when he becomes the Bias; Tear: the shreds of that moment. solid: the file calls everything see-through, which would draw the collar over his face
/* Numbers of indices of the parts of a face in the client's order (submeshRenderOrder): eyes and mouth are drawn over the blush. The exports had the blush last, over the eyes */
const FACE = { 58002: [882, 588, 48], 76002: [840, 330, 570, 39], 79001: [288, 267, 42], 79002: [576, 966, 48], 83001: [996, 885, 42], 83003: [996, 894, 42], 85001: [1044, 774, 72, 108] };
const apart = (id, m) => Object.entries(EXTRA[id]?.apart || {}).find(([, r]) => r.test(m?.getName()))?.[0] || ''; // parts the app shows and hides on their own → a mesh of its own, <name>_all
function join(doc, id) {
  if (EXTRA[id]?.solid) doc.getRoot().listMaterials().forEach(m => m.setAlphaMode('MASK').setAlphaCutoff(.3));
  const root = doc.getRoot(), buffer = root.listBuffers()[0], scene = root.listScenes()[0], parts = [];
  for (const n of root.listNodes()) { const mesh = n.getMesh(), skin = n.getSkin(); if (!mesh || EXTRA[id]?.drop?.test(mesh.listPrimitives()[0].getMaterial()?.getName())) continue; if (!skin) throw new Error('mesh without skin');
    const ibm = rows(skin.getInverseBindMatrices()), joints = skin.listJoints(); for (const p of mesh.listPrimitives()) { if (p.getMode() !== 4 || p.listTargets().length) throw new Error('kind of mesh'); parts.push({ n, p, mesh, ibm: new Map(joints.map((j, i) => [j, ibm[i]])), joints }); } }
  const bodies = []; let left = parts.slice();
  while (left.length) {
    const body = { ibm: new Map(left[0].ibm), parts: [] }; bodies.push(body); left[0].to = null; body.parts.push(left.shift());
    for (let again = true; again;) { again = false; for (const x of left.slice()) {
      const shared = [...x.ibm.keys()].filter(j => body.ibm.has(j)); let to = null, off = Infinity;
      if (shared.length) { const i = inv(body.ibm.get(shared[0])); to = i && mul(i, x.ibm.get(shared[0])); if (to) { const size = Math.hypot(...to.slice(0, 3)); off = 0; for (const j of shared) mul(body.ibm.get(j), to).forEach((v, k) => { off = Math.max(off, Math.abs(v - x.ibm.get(j)[k]) / size); }); } }
      if (off > 2e-3) continue; const back = inv(to); if (!back) continue; x.to = to; x.ibm.forEach((m, j) => { if (!body.ibm.has(j)) body.ibm.set(j, mul(m, back)); }); body.parts.push(x); left.splice(left.indexOf(x), 1); again = true;
    } }
  }
  const acc = (arr, type) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer), needed = new Set();
  bodies.forEach(body => {
    const used = new Map(), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const x of body.parts) {
      const get = s => x.p.getAttribute(s) && rows(x.p.getAttribute(s)), t = x.to; x.pos = get('POSITION').map(v => t ? [0, 1, 2].map(r => t[r] * v[0] + t[4 + r] * v[1] + t[8 + r] * v[2] + t[12 + r]) : v); x.uv = get('TEXCOORD_0'); x.w = get('WEIGHTS_0');
      x.j = get('JOINTS_0').map((v, i) => v.map((a, k) => { if (!(x.w[i][k] > 0)) return 0; const j = x.joints[a]; if (!used.has(j)) used.set(j, used.size); return used.get(j); })); x.pos.forEach(v => v.forEach((c, k) => { lo[k] = Math.min(lo[k], c); hi[k] = Math.max(hi[k], c); }));
    }
    if (EXTRA[id]?.bind) body.ibm.forEach((_, j) => { if (EXTRA[id].bones.test(j.getName()) && !used.has(j)) used.set(j, used.size); }); // how they stand at rest: acts.js needs it to lay the client's own parts on them
    const mid = lo.map((v, k) => (v + hi[k]) / 2), half = Math.max(...lo.map((v, k) => (hi[k] - v) / 2)) || 1, D = [half, 0, 0, 0, 0, half, 0, 0, 0, 0, half, 0, ...mid, 1];
    const skin = doc.createSkin().setInverseBindMatrices(acc(new Float32Array([...used.keys()].flatMap(j => mul(body.ibm.get(j), D))), 'MAT4')); used.forEach((_, j) => { skin.addJoint(j); for (let x = j; x; x = x.getParentNode()) needed.add(x); });
    const kinds = new Map(); body.parts.forEach(x => { const m = x.p.getMaterial(), k = apart(id, m) + (!m || /^(Body|Eyes)$/.test(m.getName()) && !m.getBaseColorTexture() ? parts.indexOf(x) : JSON.stringify([root.listTextures().indexOf(m.getBaseColorTexture()), m.getAlphaMode(), m.getAlphaCutoff(), m.getDoubleSided(), m.getBaseColorFactor(), m.listExtensions().map(e => e.extensionName), !!x.uv])); if (!kinds.has(k)) kinds.set(k, []); kinds.get(k).push(x); });
    const face = FACE[path.basename(id)], rank = x => face.indexOf(x.p.getIndices().getCount()); if (face) for (const list of kinds.values()) if (list.some(x => rank(x) >= 0)) list.sort((a, b) => rank(a) - rank(b));
    for (const list of kinds.values()) {
      const idx = [], pos = [], uv = [], j = [], w = []; for (const x of list) { const at = pos.length; [...x.p.getIndices()?.getArray() || x.pos.keys()].forEach(i => idx.push(i + at)); for (const [a, b] of [[pos, x.pos], [uv, x.uv || []], [j, x.j], [w, x.w]]) b.forEach(v => a.push(v)); }
      const flat = uv.flat(), prim = doc.createPrimitive().setMaterial(list[0].p.getMaterial()).setIndices(acc(pos.length > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 'SCALAR'));
      prim.setAttribute('POSITION', acc(new Int16Array(pos.flatMap(v => v.map((c, k) => Math.round((c - mid[k]) / half * 32767)))), 'VEC3').setNormalized(true));
      if (uv.length) prim.setAttribute('TEXCOORD_0', flat.every(v => v >= 0 && v <= 1) ? acc(new Uint16Array(flat.map(v => Math.round(v * 65535))), 'VEC2').setNormalized(true) : acc(new Float32Array(flat), 'VEC2'));
      prim.setAttribute('JOINTS_0', acc(used.size > 255 ? new Uint16Array(j.flat()) : new Uint8Array(j.flat()), 'VEC4')); prim.setAttribute('WEIGHTS_0', acc(new Uint8Array(w.flatMap(v => { const s = v.reduce((a, b) => a + b, 0) || 1, q = v.map(x => Math.round(x / s * 255)); q[q.indexOf(Math.max(...q))] += 255 - q.reduce((a, b) => a + b, 0); return q; })), 'VEC4').setNormalized(true));
      scene.addChild(doc.createNode((apart(id, list[0].p.getMaterial()) || list[0].n.getName()) + '_all').setMesh(doc.createMesh(list[0].mesh.getName()).addPrimitive(prim)).setSkin(skin)); prim.fresh = true;
    }
  });
  const fresh = new Set(root.listNodes().filter(n => n.getMesh()?.listPrimitives()[0].fresh)); parts.forEach(x => { x.n.setMesh(null).setSkin(null); });
  // Bones that carry something the file has no mesh for (Rell's horse, drawn from the client: js/cdragon-models.js). They stay, and move only in the clips that show it
  const own = EXTRA[id], idle = new Set(); if (own?.bones) root.listNodes().filter(n => own.bones.test(n.getName())).forEach(n => { for (let x = n; x; x = x.getParentNode()) { if (!needed.has(x)) idle.add(x); needed.add(x); } });
  // … and those a tactician's effects sit on (assets/tacfx, tools/model-viewer/aura.js)
  const worn = id.startsWith('tacticians/') && fs.existsSync(new URL('../assets/tacfx/' + path.basename(id) + '.json', import.meta.url)) ? new Set(JSON.parse(fs.readFileSync(new URL('../assets/tacfx/' + path.basename(id) + '.json', import.meta.url))).idle.map(x => x[1])) : null;
  if (worn) root.listNodes().filter(n => worn.has(n.getName())).forEach(n => { for (let x = n; x; x = x.getParentNode()) needed.add(x); });
  if (own?.clips) root.listAnimations().filter(a => !own.clips.test(a.getName())).forEach(a => a.listChannels().forEach(c => { if (idle.has(c.getTargetNode())) { c.getSampler()?.dispose(); c.dispose(); } }));
  root.listAnimations().forEach(a => a.listChannels().forEach(c => { const n = c.getTargetNode(); if (!n || !needed.has(n)) { c.getSampler()?.dispose(); c.dispose(); } }));
  root.listNodes().forEach(n => { if (!needed.has(n) && !fresh.has(n)) n.dispose(); });
}
const SIZES = JSON.parse(fs.readFileSync(new URL('./model-sizes.json', import.meta.url))); // height, width, ground, middle of each figure in its idle pose, measured by battle-stage.js on the unpacked file
async function pack(file) {
  const doc = await io.read(path.join(src, file)), root = doc.getRoot();
  const only = EXTRA[file.replace(/\.glb$/, '')]?.only; if (only) root.listAnimations().filter(a => !only.test(a.getName())).forEach(a => { a.listChannels().forEach(c => c.dispose()); a.listSamplers().forEach(s => s.dispose()); a.dispose(); });
  if (file.startsWith('tacticians/')) root.listAnimations().filter(a => /recall|finisher|classroom|homeguard/i.test(a.getName())).forEach(a => { a.listChannels().forEach(c => c.dispose()); a.listSamplers().forEach(s => s.dispose()); a.dispose(); }); // never played here
  const anims = root.listAnimations(), buffer = root.listBuffers()[0], length = new Map(anims.map(a => [a, Math.max(...a.listSamplers().map(s => s.getInput().getMax([])[0]))])); join(doc, file.replace(/\.glb$/, ''));
  const tracks = [];
  anims.forEach(a => a.listChannels().forEach(c => { const s = c.getSampler(), path = c.getTargetPath(), quat = path === 'rotation'; if (!c.getTargetNode() || s.getInterpolation() !== 'LINEAR') return;
    const t = [...s.getInput().getArray()], v = rows(s.getOutput()); if (v.length !== t.length) throw new Error('keys'); tracks.push({ a, c, s, path, node: c.getTargetNode(), quat, t, v, still: v.every(x => near(x, v[0], TOL[path] / 3)) }); }));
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
  const used = pickClips(anims.map(a => ({ name: a.getName(), a })), path.basename(file, '.glb')), names = l => new Set(l.filter(Boolean).map(c => c.a.getName())), main = names(clipsOf(used));
  const dance = names([used.dance]), group = n => main.has(n) ? '' : dance.has(n) ? '.dance' : '.more', also = [...new Set(anims.map(a => group(a.getName())))].filter(Boolean);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const whole = await io.writeBinary(doc), sizes = [], stem = file.replace(/\.glb$/, ''); // the files are cut from one, so they agree in every value
  for (const ext of ['', '.dance', '.more']) {
    const to = path.join(out, stem + ext + '.glb'); if (ext && !also.includes(ext)) { fs.rmSync(to, { force: true }); continue; }
    const d = await io.readBinary(whole), r = d.getRoot(); r.listAnimations().filter(a => group(a.getName()) !== ext).forEach(a => a.dispose());
    if (ext) { r.listMeshes().forEach(m => m.dispose()); r.listSkins().forEach(s => s.dispose()); r.listMaterials().forEach(m => m.dispose()); r.listTextures().forEach(m => m.dispose()); }
    await d.transform(prune({ keepLeaves: true, keepAttributes: true, keepExtras: false }), dedup({ propertyTypes: [PropertyType.ACCESSOR] })); if (!ext) r.getAsset().extras = { also, size: SIZES[stem] };
    const glb = zlib.gzipSync(await io.writeBinary(d), { level: 9 }); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, glb); sizes.push(glb.length);
  }
  console.log(file, fs.statSync(path.join(src, file)).size, '→', sizes.join(' + '), 'tracks', tracks.length, '→', [...kept.values()].reduce((a, b) => a + b, 0));
}
const files = only.length ? only : ['champions', 'monsters', 'tacticians'].flatMap(k => fs.readdirSync(path.join(src, k)).filter(f => f.endsWith('.glb')).map(f => k + '/' + f));
for (const f of files) await pack(f);
