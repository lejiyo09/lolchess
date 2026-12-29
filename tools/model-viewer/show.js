/* The scene in which a mythic tactician finishes an opponent off, played from the client's own definitions (see effects.js) */
import * as THREE from 'three';
import { CD, FPS, url, tag, hash, once, got, json, open, shape, some, picture, forget, effects, need, N3, Effects, FLIP } from './effects.js';
import { readSkeleton, readMotion, Rig } from './rig.js';

/* The figure with every part it has, on its own bones */
async function figure(info) {
  const B = await effects(info.char, info.skin), P = B.skin.skinMeshProperties, file = u => got(CD + u.toLowerCase()).then(r => r.arrayBuffer()), [buf, skl] = await Promise.all([file(P.simpleSkin), file(P.skeleton)]), rig = new Rig(readSkeleton(skl)), s = open(buf), n = rig.skl.influences.length;
  const geo = new THREE.BufferGeometry(); for (let i = 0; i < s.bones.length; i++) if (s.bones[i] >= n) s.bones[i] = 0;
  geo.setAttribute('position', new THREE.BufferAttribute(s.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(s.nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(s.uv, 2)); geo.setAttribute('skinIndex', new THREE.BufferAttribute(s.bones, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(s.weights, 4)); geo.setIndex(new THREE.BufferAttribute(s.index, 1));
  const root = rig.root, skeleton = rig.skeleton, hidden0 = new Set((P.initialSubmeshToHide || '').split(/\s+/).filter(Boolean).map(tag)), rank = (P.submeshRenderOrder || '').split(/[\s,]+/).map(tag), over = new Map((P.materialOverride || []).map(o => [tag(o.submesh), o])), parts = new Map(), pics = [];
  const skinOf = n => { const o = over.get(tag(n)), M = o && (o.Material || o.material) && B.material(o.Material || o.material); return url(o?.texture || (M?.samplerValues || []).find(x => /diffuse|maintex/i.test(x.textureName || x.TextureName || ''))?.texturePath || P.texture); };
  for (const p of s.parts) {
    const name = tag(p.name), o = over.get(name), mat = o?.Material || o?.material || (!o && P.material), M = mat && B.material(mat), T = M && (M.samplerValues || []).find(x => /^(diffuse_?texture|_?maintex|diffuse|_layertex01)$/i.test(x.textureName || x.TextureName || '')), shader = M?.techniques?.[0]?.passes?.[0]?.shader || '', val = n => M?.paramValues?.find(x => x.name === n)?.value, tex = url(o?.texture || (/^\{/.test(T?.texturePath || '') ? null : T?.texturePath) || P.texture);
    if (/FakeShadow/i.test(shader)) { hidden0.add(name); }
    const pic = picture(tex); pics.push(pic.done); const face = /eye|mouth|brow|lip|blush|emot|tear/i.test(p.name) || (/face/i.test(p.name) && tex !== skinOf('body') && tex !== url(P.texture)), alpha = /Diffuse_Alpha/.test(shader) ? val('Alpha')?.[0] ?? 1 : 1, glass = alpha < 1 || /Glass/i.test(shader);
    const m = new THREE.MeshBasicMaterial({ map: pic.t, side: THREE.DoubleSide, transparent: true, opacity: alpha, alphaTest: .1, depthWrite: !glass }); if (face) { m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -1; }
    const n = new THREE.SkinnedMesh(some(geo, [p]), m); n.name = p.name; n.frustumCulled = false; n.renderOrder = face || glass ? -5 + Math.max(0, rank.indexOf(name)) * .01 : -10; n.bind(skeleton, new THREE.Matrix4()); root.add(n); parts.set(name, { n, p });
  }
  const seen = (only, always) => { for (const [name, x] of parts) if ((!only || only.includes(name)) && (x.n.visible || always.has(name))) return true; return false; };
  return { B, rig, root, node: n => rig.node(n), parts, ready: Promise.all(pics), shows: seen,
    dressUp(show, hide) { for (const [name, x] of parts) x.n.visible = show.has(name) || !(hidden0.has(name) || hide.has(name)); },
    wear(m, only, always) { const L = [...parts].filter(([name, x]) => only ? only.includes(name) || always.has(name) : x.n.visible).map(([, x]) => x.p); if (!L.length) return null; const n = new THREE.SkinnedMesh(some(geo, L), m); n.frustumCulled = false; n.bind(skeleton, new THREE.Matrix4()); root.add(n); return n; } };
}

const graph = (char, theme) => once(`graph:${char}/${theme}`, async () => { const d = await json(`${CD}data/characters/${char.toLowerCase()}/animations/${theme}.bin.json`), g = Object.values(d).find(v => v?.__type === 'AnimationGraphData'), M = new Map(Object.entries(g.mClipDataMap)); return { get: k => M.get(k) || M.get(hash(k)) || null, key: k => M.has(k) ? k : hash(k) }; });
/* What happens during a clip of the graph, on one clock: [{ file, from, to }], events with times in seconds. motions: file → motion */
const files = (G, name) => { const l = [], walk = k => { const c = G.get(k); if (!c) return; const f = c.mAnimationResourceData?.mAnimationFilePath; if (f) l.push([c, f.toLowerCase()]); follow(c).forEach(walk); }; walk(name); return l; };
const follow = c => c.mSelectorPairDataList ? [c.mSelectorPairDataList.slice().sort((a, b) => (b.mProbability || 0) - (a.mProbability || 0))[0].mClipName] : c.mClipNameList || [];
function plan(G, name, motions) {
  const run = [], events = [], walk = k => {
    const c = G.get(k); if (!c) return; const from = run.length ? run[run.length - 1].to : 0, file = c.mAnimationResourceData?.mAnimationFilePath?.toLowerCase(), m = motions.get(file); if (m) run.push({ m, file, from, to: from + (c.EndFrame > 0 ? Math.min(m.long, c.EndFrame / m.fps) : m.long) }); follow(c).forEach(walk);
    const to = run.length ? run[run.length - 1].to : from; Object.values(c.mEventDataMap || {}).forEach(e => { const a = from + (e.mStartFrame || 0) / FPS, z = e.mEndFrame > 0 ? Math.min(to, from + e.mEndFrame / FPS) : to; if (a < to + .001) events.push({ e, a, z }); }); }; // the row of clips has events of its own
  walk(name);
  return { run, events: events.sort((x, y) => x.a - y.a), long: run[run.length - 1]?.to || 0 };
}
/* The one it is played on: another figure, standing on the joint GameTarget of the scenes that have it */
async function visitor(info) {
  const [F, G] = await Promise.all([figure(info), graph(info.char, info.theme)]), [, file] = files(G, 'Idle1')[0] || files(G, 'Idle_Base')[0] || [], m = file && await got(CD + file).then(r => r.arrayBuffer()).then(readMotion).catch(() => null), seat = new THREE.Group(); seat.matrixAutoUpdate = false; seat.add(F.root); F.dressUp(new Set(), new Set()); await F.ready;
  // what the scene draws over it: on all of it, whatever its parts are called
  return { seat, F, pose: t => { if (m) F.rig.pose(m, t % (m.long || 1)); }, shows: () => seat.visible, wear: mat => { const n = F.wear(mat, null, new Set()); if (n) n.renderOrder = 1e4; return n; } };
}

/* Scenery the client has the definition of, but no event in its published motions says when: [system, from, to] in seconds.
   The definitions say where it stands, and there it fits the cameras */
const LOST = { 'petchibiyuumi/3': [['PetChibiYuumi_Skin3_Finisher_Env']], 'petchibiaatrox/3': [['PetChibiAatrox_Skin3_Finisher_Env_City', 4.2]], 'petchibigwen/4': [['PetChibiGwen_Skin4_Finisher_ENV', 0, 5.03]] };
/* Everything one of its scenes needs, opened and loaded. info: { char, skin, theme } */
async function prepare(info, name) {
  const G = await graph(info.char, info.theme), motions = new Map(), missing = [], n = { pics: [], meshes: [], props: [], gone: [], lost: 0, drawn: 0 }, seen = new Set(), get = (u, to, read) => got(u).then(r => r.arrayBuffer()).then(b => { to.set(u, read(b)); }).catch(() => missing.push(u));
  const [F] = await Promise.all([figure(info), ...[...new Set(files(G, name).map(x => x[1]))].map(f => got(CD + f).then(r => r.arrayBuffer()).then(b => { motions.set(f, readMotion(b)); }).catch(() => missing.push(f)))]), P = plan(G, name, motions), add = LOST[`${info.char}/${info.skin}`]; if (add && name === 'Finisher') { for (const [k, a = 0, z = P.long] of add) P.events.push({ a: a, z: z, e: { __type: 'ParticleEventData', mEffectKey: k } }); P.events.sort((x, y) => x.a - y.a); }
  P.events.forEach(x => { if (x.e.__type === 'ParticleEventData') { x.sys = F.B.get(x.e.mEffectKey); if (x.sys) need(F.B, x.sys, n, seen); else missing.push(x.e.mEffectKey); } });
  const curtains = ['intro', 'outro'].map(w => { const l = [...F.B.all.values()].filter(v => v?.__type === 'VfxSystemDefinitionData' && new RegExp(`fini?sher.*${w}`, 'i').test(v.particleName)).map(v => v.particleName), own = l.filter(x => !P.events.some(y => String(y.e.mEffectKey).toLowerCase() === x.toLowerCase())), k = own.find(x => new RegExp(w + '$', 'i').test(x)); return k ? F.B.get(k) : null; }); curtains.forEach(c => c && need(F.B, c, n, seen));
  const shapes = new Map(), rigs = new Map(), pics = n.pics.map(p => picture(...p).done); await Promise.all([F.ready, ...pics, ...[...new Set(n.meshes)].map(u => shape(u).then(g => shapes.set(u, g)).catch(() => missing.push(u))), ...[...new Set(n.props.flatMap(e => [e.bones, e.motion]))].map(u => get(u, rigs, /\.skl$/.test(u) ? readSkeleton : readMotion))]); return { F, P, shapes, rigs, curtains, uses: n.pics.map(x => x[0]), lost: n.lost, gone: n.gone, drawn: n.drawn, missing };
}

/* Its files only, so that they are at hand later: a finisher is some two hundred pictures and shapes */
async function fetchAll(info, alive = () => true) {
  const [B, G] = await Promise.all([effects(info.char, info.skin), graph(info.char, info.theme)]), P = B.skin.skinMeshProperties, n = { pics: [], meshes: [], props: [], gone: [], lost: 0, drawn: 0 }, seen = new Set(), l = [P.simpleSkin, P.skeleton].map(u => CD + u.toLowerCase()).concat(files(G, 'Finisher').map(x => CD + x[1])), walk = k => { const c = G.get(k); if (!c) return; Object.values(c.mEventDataMap || {}).forEach(e => { if (e.__type === 'ParticleEventData') { const y = B.get(e.mEffectKey); if (y) need(B, y, n, seen); } }); follow(c).forEach(walk); };
  walk('Finisher'); [...B.all.values()].filter(v => v?.__type === 'VfxSystemDefinitionData' && /fini?sher.*(intro|outro)$/i.test(v.particleName)).forEach(v => need(B, B.get(v.particleName), n, seen)); [P.texture, ...(P.materialOverride || []).map(o => o.texture)].forEach(u => u && l.push(url(u)));
  const all = [...new Set([...l, ...n.meshes, ...n.props.flatMap(e => [e.bones, e.motion]), ...n.pics.map(x => x[0])])]; const next = async () => { for (let u; alive() && (u = all.pop());) await fetch(u).then(r => r.blob()).catch(() => {}); }; await Promise.all([next(), next(), next()]); return alive();
}

/* The finishing scene on a canvas over the whole picture. o: { info, foe: info of the loser, lead: seconds from the first sign to the scene, light, ready: what prepare() gave }.
   What leads in is drawn over the field; from `lead` on the scene covers it (on.full), what leads out begins 0.3 s before its end (footage of Dragonmancer Ashe, 56.6-65 s) */
async function finisher(host, o) {
  const [R, V2] = await Promise.all([o.ready || prepare(o.info, 'Finisher'), o.foe ? visitor(o.foe).catch(() => null) : null]), { F, P } = R, spot = F.node('GameTarget'), lead = o.lead ?? 0; if (!P.long) throw new Error('no scene'); const canvas = document.createElement('canvas'); canvas.className = 'tac-show'; host.append(canvas); let r;
  try { r = new THREE.WebGLRenderer({ canvas, antialias: !o.light, alpha: true, stencil: true, powerPreference: 'high-performance' }); } catch (x) { canvas.remove(); throw x; } r.outputColorSpace = THREE.LinearSRGBColorSpace; r.setPixelRatio(Math.min(devicePixelRatio || 1, o.light ? 1 : 2)); r.setClearColor(0, 0); r.autoClear = false; r.sortObjects = true;
  const scene = new THREE.Scene(), world = new THREE.Group(), camera = new THREE.PerspectiveCamera(35, 16 / 9, 1, 40000); world.matrixAutoUpdate = false; world.matrix.copy(FLIP); scene.add(world); world.add(F.root); const fx = new Effects(world, F.B, F); fx.shapes = R.shapes; fx.rigs = R.rigs; if (V2 && spot) world.add(V2.seat);
  const size = () => { const w = host.clientWidth || 1280, h = host.clientHeight || 720; r.setSize(w, h, false); camera.aspect = w / h; }; size(); const watch = new ResizeObserver(size); watch.observe(host);
  const cams = []; for (let i = 1; i < 12; i++) { const c = [`camera_00${i}`, `finisher_camera_00${i}`].map(n => { let hit = null; F.root.traverse(o => { const m = (o.userData.name || o.name).toLowerCase(); if (!hit && (m === n || m.endsWith('_' + n)) && !/fov/.test(m)) hit = o; }); return hit; }).find(Boolean); if (c) cams[i - 1] = c; } const one = F.node('GameCamera'), M = new THREE.Matrix4(), W = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), z = new THREE.Vector3();
  const seat = n => () => { if (!n) return { M: N3, at: [0, 0, 0] }; W.multiplyMatrices(FLIP, n.matrixWorld).decompose(p, q, z); const e = M.makeRotationFromQuaternion(q).elements; return { M: [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]], at: p.toArray(), by: z.toArray() }; };
  const wide = o.info.char === 'petchibiyasuo' && +o.info.skin === 3 ? 2.5 : 1; // this one rig has them that much larger (807 for 322.7, 1343 for 537)
  let t = 0, raf = 0, dead = false; const running = new Map();
  function pose(time) {
    const i = Math.max(0, P.run.findIndex(x => time < x.to - 1e-6)), at = time >= P.long ? P.run.length - 1 : i, x = P.run[at]; F.rig.pose(x.m, Math.min(x.m.long, time - x.from));
    const show = new Set(), hide = new Set(), snaps = []; for (const { e, a, z } of P.events) if (time >= a - 1e-6 && time < z - 1e-6) { if (e.__type === 'SubmeshVisibilityEventData') { (e.mHideSubmeshList || []).forEach(n => { hide.add(tag(n)); show.delete(tag(n)); }); (e.mShowSubmeshList || []).forEach(n => { show.add(tag(n)); hide.delete(tag(n)); }); } else if (e.__type === 'JointSnapEventData') snaps.push(e); } F.dressUp(show, hide);
    world.updateMatrixWorld(true); snaps.forEach(e => { const a = F.node(e.mJointNameToOverride), b = F.node(e.mJointNameToSnapTo); if (a?.parent && b) { M.copy(a.parent.matrixWorld).invert().multiply(b.matrixWorld).decompose(a.position, a.quaternion, z); a.updateMatrixWorld(true); } });
    const c = cams[at] || one || cams[0]; if (c) { W.copy(c.matrixWorld).multiply(FLIP).decompose(camera.position, camera.quaternion, z); const f = c.children.find(n => /fov/i.test(n.userData.name || n.name)) || F.node('GameFov'); const d = f ? f.position.length() / wide : 0; if (d > .2) camera.fov = Math.min(150, d / 10); /* its distance: ten times the angle from top to bottom in degrees (229, 322.75, 441 … are 50, 35, 25 mm lenses) */ camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); }
    if (V2 && spot) { V2.seat.matrix.multiplyMatrices(FLIP, spot.matrixWorld); V2.seat.visible = Math.abs(V2.seat.matrix.determinant()) > 1e-9; V2.pose(time); V2.F.root.visible = !fx.live.some(s => s.body && s.em.some(m => m.e.worn3 && m.e.rim && m.list.length)); /* seen through: only the coat the scene gives it */ }
  }
  function advance(dt) {
    const to = Math.min(P.long, t + dt); pose(to);
    for (const x of P.events) { if (!x.sys) continue; const on = running.get(x); if (!on && to >= x.a - 1e-6 && t <= x.z && !x.did) { x.did = true; const L = x.e.mParticleEventDataPairList?.length ? x.e.mParticleEventDataPairList : [{}]; running.set(x, L.map(b => { const n = b.mBoneName ? F.node(b.mBoneName) : null, s = fx.play(x.sys, seat(n)); if (s && n && n === spot && V2) s.body = V2; return s; }).filter(Boolean)); } if (on && to >= x.z - 1e-6) { on.filter(s => !s.body).forEach(s => fx.end(s, x.z >= P.long - .001 ? false : true)); running.delete(x); } }
    fx.step(to - t); t = to;
  }
  const veils = R.curtains.map(c => c && curtain(r, F.B, c, R)), end = lead + P.long, last = veils[1] ? end + 2.6 : end; let T = 0;
  const paintNow = () => { r.setClearColor(0, T >= lead && T < end ? 1 : 0); r.clear(); if (T >= lead && T < end) { scene.updateMatrixWorld(true); fx.draw(camera); r.render(scene, camera); } if (T < lead + 1.5) veils[0]?.draw(camera.aspect); if (T > end - .3) veils[1]?.draw(camera.aspect); };
  const go = dt => { T += dt; if (T < lead + 1.5) veils[0]?.step(dt); if (T >= lead && t < P.long) advance(Math.min(dt, T - lead)); if (T > end - .3) veils[1]?.step(dt); };
  const stop = () => { if (dead) return; dead = true; cancelAnimationFrame(raf); watch.disconnect(); fx.clear(); veils.forEach(v => v?.stop()); F.parts.forEach(x => { x.n.geometry.dispose(); x.n.material.dispose(); }); r.dispose(); r.forceContextLoss(); canvas.remove(); };
  advance(0); r.compile(scene, camera); return { r, R, long: P.long, end, last, lost: R.lost, gone: R.gone, drawn: R.drawn, missing: R.missing, stop, fx, F, P,
    at(s) { while (T < s + lead - 1e-6) go(Math.min(1 / 30, s + lead - T)); paintNow(); return { t, camera }; },
    /* on.full(true | false): the field cannot be seen, can be seen again; on.end */
    start(on = {}) { let was = performance.now(), full = false; const tick = now => { if (dead) return; if (!canvas.isConnected) return stop(); let dt = Math.min(.25, (now - was) / 1000); was = now; while (dt > 0) { const d = Math.min(1 / 30, dt); go(d); dt -= d; } paintNow(); const f = T >= lead && T < end; if (f !== full) { full = f; on.full?.(f); } if (T >= last) { stop(); return on.end?.(); } raf = requestAnimationFrame(tick); }; raf = requestAnimationFrame(tick); } };
}
/* What leads into the scene and out of it is drawn on a layer of its own, seen straight from above (drawingLayer 1) */
function curtain(r, B, sys, R) {
  const scene = new THREE.Scene(), world = new THREE.Group(), camera = new THREE.PerspectiveCamera(CURTAIN.fov, 16 / 9, 1, 40000), fx = new Effects(world, B, null); world.matrixAutoUpdate = false; world.matrix.copy(FLIP); scene.add(world); fx.shapes = R.shapes; fx.rigs = R.rigs; fx.play(sys, () => ({ M: N3, at: [0, 0, 0] }));
  camera.up.set(0, 0, 1); camera.position.set(0, CURTAIN.high, 0); camera.lookAt(0, 0, 0); return { fx, step: dt => fx.step(dt), draw(aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); scene.updateMatrixWorld(true); fx.draw(camera); r.clearDepth(); r.render(scene, camera); }, stop: () => fx.clear() };
}
const CURTAIN = { fov: 40, high: 228 }; // measured on the same footage: the dragons at the edges and the arrow lie as there
window.TFT_SHOW = { finisher, prepare: info => prepare(info, 'Finisher'), fetch: fetchAll, forget: R => forget(R.uses) };
