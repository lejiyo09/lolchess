/* League .skn mesh (as CommunityDragon serves it) → a three.js group shaped like GLTFLoader's result.
   CommunityDragon has no skeletons or clips, so the whole figure moves as one piece (CLIPS below). */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadBuiltIn } from './instruments.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

async function bytes(url) { const r = await fetch(url); if (!r.ok) throw new Error('skn ' + r.status); return r.arrayBuffer(); }
/* A mesh comes in its binding pose. limbs: [joint numbers, [from, to] of the limb there, [from, to] where it belongs], in the file's own units:
   each limb is turned the shortest way and carried to its new place, vertices between two limbs follow both by their weights. */
function limbs(list) {
  const move = new Map(), V = p => new THREE.Vector3(...p);
  for (const [joints, [a, b], [c, d]] of list) {
    const q = new THREE.Quaternion().setFromUnitVectors(V(b).sub(V(a)).normalize(), V(d).sub(V(c)).normalize());
    const m = new THREE.Matrix4().makeRotationFromQuaternion(q), at = V(a).applyMatrix4(m); m.setPosition(V(c).sub(at)); joints.forEach(j => move.set(j, m));
  }
  const p = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3(), sp = new THREE.Vector3(), sn = new THREE.Vector3();
  return (v, o) => {
    const f = k => v.getFloat32(o + k, true); p.set(f(0), f(4), f(8)); n.set(f(32), f(36), f(40)); sp.set(0, 0, 0); sn.set(0, 0, 0);
    for (let k = 0; k < 4; k++) { const w = f(16 + k * 4), m = move.get(v.getUint8(o + 12 + k)); if (!w) continue; t.copy(p); if (m) t.applyMatrix4(m); sp.addScaledVector(t, w); t.copy(n); if (m) t.transformDirection(m); sn.addScaledVector(t, w); }
    return [sp.x, sp.y, sp.z, sn.x, sn.y, sn.z];
  };
}
function parse(buf, pose, rigged) {
  const v = new DataView(buf); let o = 8; const u32 = () => { const n = v.getUint32(o, true); o += 4; return n; };
  if (v.getUint32(0, true) !== 0x112233) throw new Error('skn magic');
  const major = v.getUint16(4, true), parts = [];
  for (let n = u32(); n > 0; n--) {
    const raw = new Uint8Array(buf, o, 64), end = raw.indexOf(0); o += 64;
    const name = new TextDecoder().decode(raw.subarray(0, end < 0 ? 64 : end));
    const first = u32(); u32(); parts.push({ name, first, start: u32(), count: u32() });
  }
  const relative = major === 4 && (u32() & 2); // newer files count indices from the start of each part
  const ni = u32(), nv = u32(); let stride = 52;
  if (major === 4) { stride = u32(); o += 44; }
  const index = new Uint16Array(buf.slice(o, o + ni * 2)); o += ni * 2;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  const bend = pose && limbs(pose), bones = rigged && new Uint8Array(nv * 4), weights = rigged && new Float32Array(nv * 4);
  for (let i = 0; i < nv; i++, o += stride) {
    const f = k => v.getFloat32(o + k, true), [x, y, z, nx, ny, nz] = bend ? bend(v, o) : [f(0), f(4), f(8), f(32), f(36), f(40)];
    if (rigged) { pos.set([z / 100, y / 100, x / 100], i * 3); nor.set([nz, ny, nx], i * 3); for (let k = 0; k < 4; k++) { bones[i * 4 + k] = v.getUint8(o + 12 + k); weights[i * 4 + k] = f(16 + k * 4); } } // the space the packed models' skeletons are bound in
    else { pos.set([-x / 100, y / 100, z / 100], i * 3); nor.set([-nx, ny, nz], i * 3); } uv.set([f(44), f(48)], i * 2);
  }
  for (let i = 0; i < ni; i += 3) { const t = index[i + 1]; index[i + 1] = index[i + 2]; index[i + 2] = t; } // x is mirrored
  return { parts, index, pos, nor, uv, relative, bones, weights };
}

// Moves of the 'Pose' node: [name, seconds, [[time 0..1, up, tilt forward, turn, lean sideways], …]]
const CLIPS = [
  ['Idle', 3.2, [[0, 0, 0, -.05, 0], [.5, .06, .02, .05, 0], [1, 0, 0, -.05, 0]]],
  ['Run', .8, [[0, .04, .16, 0, -.03], [.5, .1, .2, 0, .03], [1, .04, .16, 0, -.03]]],
  ['Attack', .6, [[0, 0, 0, 0, 0], [.25, .05, -.12, 0, 0], [.5, 0, .2, 0, 0], [1, 0, 0, 0, 0]]],
  ['Spell', 1.2, [[0, 0, 0, 0, 0], [.2, -.03, .08, 0, 0], [.5, .35, -.12, 3.14, 0], [.8, .1, 0, 6.28, 0], [1, 0, 0, 6.28, 0]]],
  ['Death', 1.3, [[0, 0, 0, 0, 0], [.3, .05, .1, 0, .05], [1, .1, -1.45, .2, .1]]],
  ['Dance', 1.6, [[0, 0, 0, -.3, -.06], [.25, .12, 0, 0, 0], [.5, 0, 0, .3, .06], [.75, .12, 0, 0, 0], [1, 0, 0, -.3, -.06]]],
];
// On four legs: a stretched leap instead of the spin, and no upright swaying
const CAT = [
  ['Idle', 3.2, [[0, 0, 0, 0, 0], [.5, -.02, .01, .03, 0], [1, 0, 0, 0, 0]]],
  ['Run', .5, [[0, 0, -.05, 0, 0], [.5, .1, .06, 0, 0], [1, 0, -.05, 0, 0]]],
  ['Attack', .6, [[0, 0, 0, 0, 0], [.3, .12, -.3, 0, 0], [.55, .02, .14, 0, 0], [1, 0, 0, 0, 0]]],
  ['Spell', .5, [[0, 0, 0, 0, 0], [.2, -.06, .06, 0, 0], [.5, .5, -.3, 0, 0], [.85, .02, .28, 0, 0], [1, 0, 0, 0, 0]]],
  ['Death', 1.1, [[0, 0, 0, 0, 0], [1, .1, 0, .2, 1.45]]],
  ['Dance', 1.2, [[0, 0, 0, -.2, 0], [.5, .1, -.1, .2, 0], [1, 0, 0, -.2, 0]]],
];
/* A four-legged mesh without a skeleton: the legs swing from the body line down, front and hind pairs in turn, and the tail sways.
   gait.t: running time, gait.k: how far (0 standing) */
function walkOn(mat, gait) {
  mat.onBeforeCompile = s => {
    s.uniforms.gaitT = gait.t; s.uniforms.gaitK = gait.k;
    s.vertexShader = 'uniform float gaitT, gaitK;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float low = clamp((.8 - position.y) / .8, 0., 1.) * step(-1., position.z), hind = step(position.z, 0.), ph = gaitT * 12. + hind * 2.6 + step(0., position.x) * .7;
      transformed.z += sin(ph) * .42 * low * gaitK; transformed.y += max(0., cos(ph)) * .2 * low * gaitK;
      transformed.x += sin(gaitT * 2. + position.z * 1.6) * .16 * clamp(-position.z - 1., 0., 1.5);`);
  };
  mat.customProgramCacheKey = () => 'gait';
}
const clips = (list = CLIPS) => list.map(([name, sec, keys]) => new THREE.AnimationClip(name, sec, [
  new THREE.VectorKeyframeTrack('Pose.position', keys.map(k => k[0] * sec), keys.flatMap(k => [0, k[1], 0]), THREE.InterpolateSmooth),
  new THREE.QuaternionKeyframeTrack('Pose.quaternion', keys.map(k => k[0] * sec), keys.flatMap(k => new THREE.Quaternion().setFromEuler(new THREE.Euler(k[2], k[3], k[4], 'YXZ')).toArray())),
]));
const posed = (inner, list) => { const scene = new THREE.Group(), pose = new THREE.Group(); pose.name = 'Pose'; pose.add(inner); scene.add(pose); return { scene, animations: clips(list) }; };

/* A standing picture that always faces the camera, for a figure nobody publishes a mesh of. desc: { picture: url, height } */
async function loadPicture(desc) {
  const map = await new THREE.TextureLoader().loadAsync(desc.picture); map.colorSpace = THREE.SRGBColorSpace;
  const w = desc.height * map.image.width / map.image.height;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, alphaTest: .3 })); s.center.set(.5, 0); s.scale.set(w, desc.height, 1);
  return { ...posed(s), size: { height: desc.height, width: w, floor: 0, cx: 0, cz: 0 } };
}

/* src: GLB url, or a description of a CommunityDragon mesh / picture (js/cdragon-models.js) */
export const loadModel = src => typeof src === 'string' ? (src.startsWith('builtin:') ? Promise.resolve(loadBuiltIn(src.slice(8))) : loadGlb(src)) : src.picture ? loadPicture(src) : loadSkn(src);

/* Bytes of a GLB, unpacked if it is one of the packed files (tools/pack_models.mjs: gzip). The app keeps its own files in the browser (js/preload.js). */
async function glbBytes(url) {
  const get = window.TL?.models?.bytes, buf = get && !/^(blob|data):/.test(url) ? await get(url) : await bytes(url), head = new Uint8Array(buf, 0, 2);
  return head[0] === 0x1f && head[1] === 0x8b ? new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : buf;
}
// Parts only shown at their time (battle-stage.js): Rell's horse, Teemo's mushroom, Sett without his shirt
try { if (location.protocol !== 'file:') MeshoptDecoder.useWorkers(2); } catch (e) { /* on the page itself */ } // models are unpacked beside the page's own thread
/* On a small graphics chip pictures wider than 512 are opened at half their width: a figure is at most about 200 dots tall there, for which the chip picks the smaller copy anyway,
   and they take a quarter of the memory and of the time to send. The browser shrinks them while it unpacks them, beside the page's own thread */
const wide = b => { const s = String.fromCharCode(...b.subarray(12, 16)), v = new DataView(b.buffer, b.byteOffset); if (String.fromCharCode(...b.subarray(8, 12)) !== 'WEBP') return null;
  if (s === 'VP8X') return [1 + (v.getUint32(24, true) & 0xffffff), 1 + (v.getUint32(27, true) & 0xffffff)]; if (s === 'VP8 ') return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff]; if (s === 'VP8L') { const n = v.getUint32(21, true); return [1 + (n & 0x3fff), 1 + (n >>> 14 & 0x3fff)]; } return null; };
const halves = parser => ({ name: 'HALVES', beforeRoot: () => Promise.all((parser.json.images || []).map(async (im, i) => {
  if (im.bufferView === undefined) return; const b = new Uint8Array(await parser.getDependency('bufferView', im.bufferView)), size = b.length > 40 && wide(b); if (!size || Math.max(...size) <= 512) return;
  const k = 512 / Math.max(...size), at = size.map(x => Math.max(1, Math.round(x * k)));
  parser.sourceCache[i] = createImageBitmap(new Blob([b], { type: im.mimeType || 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: at[0], resizeHeight: at[1], resizeQuality: 'high' }).then(img => { const t = new THREE.Texture(img); t.userData.mimeType = im.mimeType; t.needsUpdate = true; return t; });
  parser.sourceCache[i].catch(() => { delete parser.sourceCache[i]; });
})) });
const SPARE = ['Horse_all', 'Mushroom_all', 'Ball_all'], parseGlb = async buf => { const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), small = !!window.TL?.pace?.light; if (small) loader.register(halves); const g = await loader.parseAsync(buf, ''); g.small = small; const of = n => g.scene.getObjectByName(n); SPARE.map(of).concat(of('Shirt_all') && of('Recall_Body_all')).forEach(o => { if (o) o.visible = false; }); return g; };
// Clips in the files beside a packed model ('.dance', '.more'); they move the bones by name
export const loadClips = async (url, part) => (await parseGlb(await glbBytes(url.replace(/\.glb(?=\?|$)/, part + '.glb')))).animations;

// A see-through part whose texture and colour are missing from the file would show as a white sheet (Lulu's "Hair"): dropped
/* Bodies whose picture has something else in its alpha channel: the export marks them see-through. They were drawn twice, without a shadow and without a front and a back:
   Ashe's cloak lay over her chest, Zeri showed her back. Measured: how much of each part is really clear (Syndra's, Ashe's and Malzahar's compared by eye) */
const SOLID = { annie: 'Body_all', ashe: 'Body_all', 'infernal-idol': 'Body_all', katarina: 'Body_all', malzahar: 'Body_all', syndra: 'Main_all', ekko: 'Body_all', vi: 'Main_all', zeri: 'Hair_all', rell: 'Body_all Armor_all',
  'sona-heartsteel': 'Genre3_Glasses_all', yasuo: 'Keyboard_all ShoulderUnder_all ShoulderUpper_all',
  /* tacticians */ 108001: 'Meshes_all', 108002: 'Meshes_all_5', 115001: 'Meshes_all', 128001: 'Meshes_all_1 Meshes_all_3', 128002: 'Meshes_all_3', 128003: 'Meshes_all_3 Meshes_all_1', 167002: 'Staff_all', 45003: 'Meshes_all', 45005: 'Meshes_all_1', 48002: 'Meshes_all_2', 49001: 'Meshes_all', 49004: 'Meshes_all_2 Meshes_all_3', 50001: 'Meshes_all_1', 50002: 'Meshes_all', 54001: 'Meshes_all_1', 56003: 'Meshes_all', 64003: 'Meshes_all Meshes_all_1 Meshes_all_2', 70003: 'Meshes_all Meshes_all_1 Meshes_all_2', 70004: 'Meshes_all_1', 80001: 'Meshes_all', 80002: 'Meshes_all', 94002: 'Meshes_all Meshes_all_1', 96003: 'Meshes_all_1' };
async function loadGlb(url) {
  const gltf = await parseGlb(await glbBytes(url)), all = []; gltf.size = gltf.asset?.extras?.size;
  gltf.scene.traverse(o => { if (o.isMesh) all.push(o); });
  const blank = o => { const m = o.material; return m.transparent && !m.map && !m.vertexColors && m.opacity === 1 && m.color?.getHex() === 0xffffff; };
  // The River Sprite's body is a drop of water drawn by a shader of the game, which the export leaves out: clear in the middle, a bright rim
  all.filter(o => o.material.name === 'Body' && !o.material.map && all.some(e => e.material.name === 'Eyes')).forEach(o => {
    const m = new THREE.MeshLambertMaterial({ color: 0x000000, transparent: true }); m.name = 'Body'; m.alphaTest = 0.01;
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      vec3 vn = normalize(normal); float rim = pow(1. - abs(dot(vn, normalize(vViewPosition))), 1.5), top = vn.y * .5 + .5;
      gl_FragColor = vec4(mix(mix(vec3(.10, .40, .45), vec3(.24, .66, .68), top), vec3(.36, .97, .95), smoothstep(.25, .75, rim)), mix(.8, 1., rim));`); };
    if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals(); o.material = m;
  });
  // Glass (the dome over the cat in Space Groove Blitzcrank, Pengu Tristana's muzzle, the frames of K/DA Kai'Sa's wings): the export makes it a solid grey or black. Colours and edge are the client's (materials with the shader "Glass", and her Prestige_Kaisa_Glass_Surface)
  all.filter(o => o.material.name === 'GlassCoverVFX' || o.material.name === 'Glass' && !o.material.map).forEach(o => {
    const kda = o.material.name === 'Glass', m = new THREE.MeshLambertMaterial({ color: 0x000000, transparent: true, depthWrite: false }); m.name = o.material.name; if (kda) m.blending = THREE.AdditiveBlending;
    m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      float rim = pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), ${kda ? '1.' : '2.04'});
      gl_FragColor = ${kda ? 'vec4(vec3(.15, .26, .54) * rim, .28)' : 'vec4(mix(vec3(.61, .66, .71), vec3(.91, .89, .89), rim), .15 + .85 * rim)'};`); }; m.customProgramCacheKey = () => 'glass' + kda;
    if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals(); o.material = m;
  });
  const whole = SOLID[String(url).match(/([\w-]+)\.glb/)?.[1]]; if (whole) all.forEach(o => { if (whole.split(' ').includes(o.name) && o.material.transparent) { o.material.transparent = false; o.material.depthWrite = true; } });
  if (all.some(o => o.material.map)) all.filter(blank).forEach(o => { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); });
  return gltf;
}

/* desc: { base, skn, map: default texture, parts: { submesh: texture | { map, add, opacity } | null }, back }. Submesh names in lower case; null hides a part;
   pose: see limbs();
   textures are relative to base; back: the mesh was modelled facing away. */
async function loadSkn(desc) {
  const { parts, index, pos, nor, uv, relative } = parse(await bytes(desc.base + desc.skn), desc.pose);
  const loader = new THREE.TextureLoader(), cache = new Map();
  const texture = file => {
    if (!cache.has(file)) cache.set(file, loader.loadAsync(desc.base + file).then(t => {
      t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
    }));
    return cache.get(file);
  };
  const scene = new THREE.Group(), gait = desc.cat ? { t: { value: 0 }, k: { value: 0 } } : null;
  await Promise.all(parts.map(async p => {
    let m = desc.parts?.[p.name.toLowerCase()]; if (m === null) return;
    if (m === undefined || typeof m === 'string') m = { map: m || desc.map };
    // Every part owns its vertices, so bounds are per part like in a GLB.
    const ids = new Map(), idx = new Uint16Array(p.count);
    for (let i = 0; i < p.count; i++) { const k = index[p.start + i] + (relative ? p.first : 0); if (!ids.has(k)) ids.set(k, ids.size); idx[i] = ids.get(k); }
    const g = new THREE.BufferGeometry(), pick = (src, n) => { const out = new Float32Array(ids.size * n); ids.forEach((to, from) => out.set(src.subarray(from * n, from * n + n), to * n)); return new THREE.BufferAttribute(out, n); };
    g.setAttribute('position', pick(pos, 3)); g.setAttribute('normal', pick(nor, 3)); g.setAttribute('uv', pick(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const glow = !!(m.add || m.opacity);
    const mat = new THREE.MeshBasicMaterial({ map: m.map ? await texture(m.map) : null, color: m.color ?? 0xffffff, side: THREE.DoubleSide,
      transparent: glow, opacity: m.opacity || 1, depthWrite: !glow, blending: m.add ? THREE.AdditiveBlending : THREE.NormalBlending, alphaTest: glow ? 0 : 0.5 });
    mat.name = p.name; if (gait) walkOn(mat, gait);
    const mesh = new THREE.Mesh(g, mat); mesh.name = p.name; scene.add(mesh);
  }));
  if (desc.back) scene.rotation.y = Math.PI;
  return desc.still ? { scene, animations: [] } : { ...posed(scene, desc.cat ? CAT : CLIPS), gait };
}

/* Parts of a client mesh for a packed figure whose file keeps the bones but not the mesh (Rell's horse). desc: { base, skn, map, color, parts: names, bones: { joint number: [bone, its inverse bind matrix without the last row, column by column] } } */
export async function loadRig(desc) {
  const m = parse(await bytes(desc.base + desc.skn), null, true), take = m.parts.filter(p => desc.parts.test(p.name)), ids = new Map(), idx = [], names = Object.keys(desc.bones).map(Number), slot = new Map(names.map((j, i) => [j, i]));
  for (const p of take) for (let i = 0; i < p.count; i++) { const k = m.index[p.start + i] + (m.relative ? p.first : 0); if (!ids.has(k)) ids.set(k, ids.size); idx.push(ids.get(k)); }
  const n = ids.size, g = new THREE.BufferGeometry(), pick = (src, w) => { const out = new Float32Array(n * w); ids.forEach((to, from) => out.set(src.subarray(from * w, from * w + w), to * w)); return new THREE.BufferAttribute(out, w); }, joints = new Uint8Array(n * 4);
  ids.forEach((to, from) => { for (let k = 0; k < 4; k++) joints[to * 4 + k] = slot.get(m.bones[from * 4 + k]) ?? 0; });
  g.setAttribute('position', pick(m.pos, 3)); g.setAttribute('normal', pick(m.nor, 3)); g.setAttribute('uv', pick(m.uv, 2)); g.setAttribute('skinWeight', pick(m.weights, 4)); g.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4)); g.setIndex(idx);
  const map = await new THREE.TextureLoader().loadAsync(desc.base + desc.map); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const material = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }); if (desc.color) material.color.setRGB(...desc.color); material.name = 'Horse';
  const inverses = names.map(j => { const [, a, b, c, d, e, f, h, i, k, x, y, z] = desc.bones[j]; return new THREE.Matrix4().set(a, d, h, x, b, e, i, y, c, f, k, z, 0, 0, 0, 1); });
  return { geometry: g, material, bones: names.map(j => desc.bones[j][0]), inverses };
}
