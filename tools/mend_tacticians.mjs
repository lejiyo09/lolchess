/* Some of the exported tacticians came without the picture of a part (Riven's body, Kayle's armour, Jinx's guns …): the export knows ordinary materials only, and it left the
   picture's coordinates out as well. The client's own mesh (.skn on CommunityDragon) has them. The part is taken from there; where it stands and which bones move it come from the
   export, vertex by vertex. Run before pack_models.mjs, from a folder with the same packages and `sharp`:
     node <repo>/tools/mend_tacticians.mjs <in folder> <out folder> <cache folder> [id …] */
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const need = createRequire(path.join(process.cwd(), 'x.js')), use = n => import(pathToFileURL(need.resolve(n)).href);
const { NodeIO } = await use('@gltf-transform/core'), { ALL_EXTENSIONS } = await use('@gltf-transform/extensions'), { dequantize } = await use('@gltf-transform/functions'), { MeshoptDecoder, MeshoptEncoder } = await use('meshoptimizer'), sharp = (await use('sharp')).default;
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder }), CD = 'https://raw.communitydragon.org/16.24/game/assets/characters/';
/* id: { skn, parts: { submesh of the client: [material of the export, picture | null, 'BLEND'?] }, drop: [[material, number of indices]] } */
const MEND = {
  113003: { skn: 'petchibiriven/themes/prestigevaliantsword', parts: { Body: ['Body', 'body'] } },
  115002: { skn: 'petchibikayle/themes/aetherwing', parts: { Metal: ['Metal', 'body'] } },
  118003: { skn: 'petchibibriar/themes/bloodmoon', parts: { BodyRed: ['BodyRed', 'body'] } },
  118004: { skn: 'petchibibriar/themes/ionicspark', parts: { Mouth_Base: ['Mouth_Base', 'face', 'BLEND'], Eye_Base: ['Eye_Base', 'face', 'BLEND'] } },
  35004: { skn: 'petchibijinx/themes/soulfighter', parts: { Weapon03: ['Weapon03', 'weapon'], Weapon01: ['Weapon03', 'weapon'] } },
  48004: { skn: 'petchibiashe/themes/cosmicqueen', parts: { Backornament: ['Backornament', ''] } },
  140002: { skn: 'petchibisyndra/themes/starguardian', parts: { Hair: ['Hair', 'hair', 'OPAQUE'] } }, // the export took the star pattern that the client lays over her hair for the hair itself
  76002: { skn: 'petchibisona/themes/guqin', parts: { Mouth_Base: ['Brow_Base', 'guqin1_face', 'BLEND'], Eye_Base: ['Brow_Base', 'guqin1_face', 'BLEND'], Blush_Base: ['Brow_Base', 'guqin1_face', 'BLEND'] } },
  91002: { skn: 'petchibiorianna/themes/t1', parts: { Open: ['Open', 'open', 'BLEND'] }, drop: [['Face_Brow_Base', 366]] }, // the blush is switched off while nothing happens
  108002: { skn: 'petchibijanna/themes/forecast', parts: {}, drop: [['Glasses1', 228]] }, // the panes multiply what is behind them by white
  79002: { parts: {}, drop: [['Glow2', 87], ['Glow2', 84]] }, // an empty picture: only effects use them
};
const [from, to, cache, ...only] = process.argv.slice(2); fs.mkdirSync(cache, { recursive: true }); fs.mkdirSync(to, { recursive: true });
const got = u => { const f = path.join(cache, u.replace(/\//g, '~')); if (!fs.existsSync(f)) execFileSync('curl', ['-sf', '--compressed', '-m', '60', '-o', f, CD + u]); return fs.readFileSync(f); };
function skn(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.length); let o = 8; const u = () => { o += 4; return v.getUint32(o - 4, true); }, major = v.getUint16(4, true), parts = new Map();
  for (let n = u(); n--;) { const name = b.toString('latin1', o, o + 64).split('\0')[0]; o += 64; const first = u(); u(); parts.set(name, { first, start: u(), count: u() }); }
  const own = major === 4 && (u() & 2), ni = u(); u(); let stride = 52; if (major === 4) { stride = u(); o += 44; } const at = o, vs = o + ni * 2;
  return name => { const p = parts.get(name); if (!p) throw new Error('no part ' + name); return Array.from({ length: p.count }, (_, i) => { const k = v.getUint16(at + (p.start + i) * 2, true) + (own ? p.first : 0), f = j => v.getFloat32(vs + k * stride + j, true); return { k, p: [f(0), f(4), f(8)], uv: [f(44), f(48)] }; }); };
}
const box = l => [0, 1, 2].map(i => { let a = 1e9, b = -1e9; for (const p of l) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); } return [a, b]; });
for (const id of only.length ? only : Object.keys(MEND)) {
  const M = MEND[id], doc = await io.read(path.join(from, id + '.glb')); await doc.transform(dequantize()); const root = doc.getRoot(), buffer = root.listBuffers()[0], read = M.skn && skn(got(`${M.skn}/tier1/${M.skn.replace('/themes/', '_')}_tier1.skn`)), said = [];
  const prims = root.listNodes().filter(n => n.getMesh()).flatMap(n => n.getMesh().listPrimitives().map(p => ({ n, p, mat: p.getMaterial(), count: p.getIndices().getCount() }))), acc = (a, t) => doc.createAccessor().setType(t).setArray(a).setBuffer(buffer), pics = new Map();
  for (const [mat, count] of M.drop || []) { const x = prims.find(x => x.mat.getName() === mat && x.count === count); if (!x) throw new Error(`${id}: nothing to drop ${mat} ${count}`); x.n.getMesh().removePrimitive(x.p); x.p.dispose(); if (!x.n.getMesh().listPrimitives().length) x.n.dispose(); said.push('- ' + mat); }
  for (const [part, [mat, pic, mode]] of Object.entries(M.parts)) {
    const c = read(part), cb = box(c.map(x => x.p)); let best = null;
    for (const x of prims.filter(x => x.mat.getName() === mat && x.count <= c.length && x.count > c.length * .7)) {
      const at = Array.from({ length: x.p.getAttribute('POSITION').getCount() }, (_, i) => x.p.getAttribute('POSITION').getElement(i, [])), b = box(at);
      for (const [axes, sign] of [[[2, 1, 0], [1, 1, 1]], [[0, 1, 2], [-1, 1, 1]]]) { // the two ways the exports turn the client's space
        const k = axes.map((a, i) => (b[i][1] - b[i][0]) / ((cb[a][1] - cb[a][0]) || 1)), s = (k[0] + k[1] + k[2]) / 3, put = p => axes.map((a, i) => { const q = p[a]; return sign[i] > 0 ? b[i][0] + (q - cb[a][0]) * k[i] : b[i][0] + (cb[a][1] - q) * k[i]; });
        const cell = s * 2, grid = new Map(), key = p => p.map(v => Math.floor(v / cell)).join(); at.forEach((p, i) => { const g = key(p); (grid.get(g) || grid.set(g, []).get(g)).push(i); });
        const near = p => { let d = 1e9, w = -1; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let l = -1; l < 2; l++) for (const n of grid.get([p[0], p[1], p[2]].map((v, a) => Math.floor(v / cell) + [i, j, l][a]).join()) || []) { const e = Math.hypot(...at[n].map((v, a) => v - p[a])); if (e < d) { d = e; w = n; } } return [d / s, w]; };
        const m = new Map(); let off = 0, sum = 0; for (const v of c) if (!m.has(v.k)) { const r = near(put(v.p)); m.set(v.k, r[1]); off = Math.max(off, r[0]); sum += Math.min(9, r[0]); } if (!best || sum < best.sum) best = { x, m, off, sum, mean: sum / m.size };
      }
    }
    if (!best || best.mean > .2) throw new Error(`${id} ${part}: does not fit (${best?.mean})`);
    const { x, m } = best, order = new Map(), idx = [], uv = []; for (let i = 0; i < c.length; i += 3) { const t = [c[i], c[i + 1], c[i + 2]].map(v => [m.get(v.k), v]); if (t.some(([n]) => n < 0) || new Set(t.map(([n]) => n)).size < 3) continue; if (best.flip === undefined) best.flip = 0; t.forEach(([n, v]) => { if (!order.has(v.k)) { order.set(v.k, [order.size, n]); uv.push(...v.uv); } idx.push(order.get(v.k)[0]); }); }
    // the same way round as the export's own triangles
    const old = x.p.getIndices(), P = x.p.getAttribute('POSITION'), N = x.p.getAttribute('NORMAL'), way = (a, b, c) => { const [p, q, r] = [a, b, c].map(i => P.getElement(i, [])), u = q.map((v, i) => v - p[i]), w = r.map((v, i) => v - p[i]); return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; };
    const faces = new Map(); for (let i = 0; i < old.getCount(); i += 3) { const t = [0, 1, 2].map(j => old.getScalar(i + j)); faces.set(t.map(n => P.getElement(n, []).map(v => v.toFixed(4)).join()).sort().join('|'), way(...t)); }
    const src = [...order.values()].map(([, n]) => n); let same = 0; for (let i = 0; i < idx.length; i += 3) { const t = idx.slice(i, i + 3).map(j => src[j]), f = faces.get(t.map(n => P.getElement(n, []).map(v => v.toFixed(4)).join()).sort().join('|')); if (f) same += Math.sign(way(...t).reduce((a, v, j) => a + v * f[j], 0)); } if (same < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    for (const s of x.p.listSemantics()) { const a = x.p.getAttribute(s), out = new (a.getArray().constructor)(src.length * a.getElementSize()); src.forEach((n, i) => { for (let j = 0; j < a.getElementSize(); j++) out[i * a.getElementSize() + j] = a.getArray()[n * a.getElementSize() + j]; }); x.p.setAttribute(s, acc(out, a.getType()).setNormalized(a.getNormalized())); }
    x.p.setAttribute('TEXCOORD_0', acc(new Float32Array(uv), 'VEC2')).setIndices(acc(new Uint16Array(idx), 'SCALAR'));
    const u = `${M.skn}/${M.skn.replace('/themes/', '_')}${pic ? '_' + pic : ''}_tx_cm.png`; if (!pics.has(u)) { const im = sharp(got(u)), h = await im.metadata(); pics.set(u, doc.createTexture(pic || 'main').setMimeType('image/webp').setImage(await im.resize({ width: Math.min(1024, h.width), withoutEnlargement: true }).webp({ quality: 88 }).toBuffer())); }
    x.mat.setBaseColorTexture(pics.get(u)).setBaseColorFactor([1, 1, 1, 1]); if (mode) x.mat.setAlphaMode(mode); said.push(`${part}: off ${best.off.toFixed(3)} mean ${best.mean.toFixed(4)}, ${idx.length}/${c.length} indices, facing ${same}`); void N;
  }
  await io.write(path.join(to, id + '.glb'), doc); console.log(id, said.join(' | '));
}
