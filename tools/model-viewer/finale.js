/* Heavenly power: the finale of Gu Feng's Scroll of The Beast at level 11. The fight only says who takes part and where (js/battle.js, 'finale'); here every figure's place is a function of the time of the
   fight, so that a picture that comes late, or somebody who looks in halfway, sees the same. Times: the client's chronicles; places and looks: the owner's video of the live game (13:34–13:47 of it). */
import * as THREE from 'three';
const clamp = v => Math.min(1, Math.max(0, v)), out = v => 1 - (1 - v) ** 3, mix = (a, b, k) => a + (b - a) * k;
export const KICK = i => 6.45 + i * .07 + .1; // the same as in js/battle.js
const LAST = 9.73, CINE = [8.63, 11.9, 12.55]; // the last blow; the close-up: cut in, held, back to the player's camera
export function finale({ spec, actors, side, beast, scene, clone, size, field, canvas, camera, cam, crop, view }) {
  const dir = side === 'P' ? 1 : -1, by = id => actors.get(id), heroes = { x: by(spec.u), w: by(spec.w), l: by(spec.l), j: by(spec.j) }, foes = spec.ring.map(by), last = foes.length - 1, from = new Map(), copies = [], fired = new Set(), maw = new THREE.Vector3(), v3 = new THREE.Vector3();
  let t = 0, bars = null, fresh = true; const lx = dir * .59, seat = { x: [-lx, dir * .55], w: [lx, -dir * .5], l: [-lx, -dir * .5], j: [lx, dir * .55] };
  const start = a => { if (!from.has(a)) from.set(a, { x: a.pos?.x || 0, y: a.pos?.y || 0 }); return from.get(a); };
  const act = (a, name, o = {}) => { const n = a && Object.keys(a.named).find(k => k.toLowerCase().endsWith(name.toLowerCase())); if (!n) return false; a.play('act', a.named[n], !!o.loop, o.rate || 1); if (o.from) a.action.time = o.from; a.then = o.then && a.named[Object.keys(a.named).find(k => k.toLowerCase().endsWith(o.then.toLowerCase()))] || null; return true; };
  // once, when its moment comes; what is long past (somebody looks in later) is left out unless something still shows of it
  const cue = (id, at, f, keep = 1.5) => { if (t < at || fired.has(id)) return; fired.add(id); if (t < at + keep) f(t - at); };
  const copy = (a, gold) => { const model = clone(a.proto.root), g = new THREE.Group(), mixer = new THREE.AnimationMixer(model), mats = []; model.position.set(-a.proto.cx, -a.proto.floor, -a.proto.cz);
    model.traverse(o => { if (!o.isMesh) return; const m = [].concat(o.material).map(m => { m = m.clone(); m.transparent = true; if (gold) { m.onBeforeCompile = c => { c.fragmentShader = c.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.35, .55, .1))) * vec3(1.5, 1.25, .8) + vec3(.2, .14, .05), .42);'); }; m.customProgramCacheKey = () => 'finale-gold'; } mats.push(m); return m; }); o.material = Array.isArray(o.material) ? m : m[0]; });
    g.add(model); g.scale.setScalar(size(a)); g.visible = false; scene.add(g); const c = { g, mixer, mats, a, now: null, play(name, loop, rate = 1) { const k = Object.keys(a.named).find(n => n.toLowerCase().endsWith(name.toLowerCase())); if (!k || c.now === k) return; c.now = k; mixer.stopAllAction(); const x = mixer.clipAction(a.named[k]); x.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce); x.clampWhenFinished = true; x.timeScale = rate; x.reset().play(); } }; copies.push(c); return c; };
  const monkeys = heroes.w ? foes.map(() => copy(heroes.w, false)) : [], shades = heroes.l ? foes.slice(0, last).map(() => copy(heroes.l, true)) : [];
  const jaw = b => { if (!b) return maw.set(-dir * 3.2, 2.9, dir * 1.4); b.jaw ||= b.model.getObjectByName('Jaw') || b.model.getObjectByName('C_Jaw') || b.model.getObjectByName('Head') || b.model; return b.jaw.getWorldPosition(maw); };
  const cine = () => {
    const q = clamp((t - CINE[0]) / 1), away = out(clamp((t - CINE[1]) / (CINE[2] - CINE[1]))), on = t >= CINE[0] && t < CINE[2]; if (!on) { if (bars) { bars.remove(); bars = null; field.closest('.ig')?.classList.remove('cine'); field.style.transform = canvas.style.transform = ''; camera.setViewOffset(cam.w, cam.h, crop.x, crop.y, crop.w, crop.h); } return; }
    const root = field.closest('.ig'); if (!bars && root) { bars = document.createElement('div'); bars.className = 'ig-bars'; bars.innerHTML = '<i></i><i></i>'; root.append(bars); } root?.classList.add('cine'); bars?.style.setProperty('--h', (8.4 * clamp((t - CINE[0]) / .7) * (1 - away)).toFixed(2) + '%');
    // the player's own camera goes close to the two of them: 3.2 times as near at the cut, 4.4 times when the blow falls
    const p = spec.pts[last], z = mix(mix(3.2, 4.4, q * q * (3 - 2 * q)), 1, away), k = mix(.35, .62, q), a = v3.set(p[0] + dir * k, .75, p[1]).project(camera), full = { x: (a.x + 1) / 2, y: (1 - a.y) / 2 };
    camera.setViewOffset(cam.w, cam.h, crop.x, crop.y, crop.w, crop.h); a.set(p[0] + dir * k, .75, p[1]).project(camera); full.x = (a.x + 1) / 2; full.y = (1 - a.y) / 2; // place on the field, 0…1
    const w = 1 / z, x = mix(Math.max(-.2, Math.min(1.2 - w, full.x - w * .5)), 0, away), y = mix(Math.max(-.1, Math.min(1.1 - w, full.y - w * .5)), 0, away);
    field.style.transformOrigin = canvas.style.transformOrigin = '0 0'; field.style.transform = `scale(${z.toFixed(4)}) translate(${(-x * 100).toFixed(3)}%,${(-y * 100).toFixed(3)}%)`;
    canvas.style.transform = `translate(${(x * 100).toFixed(3)}%,${(y * 100).toFixed(3)}%) scale(${w.toFixed(5)})`; camera.setViewOffset(cam.w, cam.h, crop.x + x * crop.w, crop.y + y * crop.h, crop.w * w, crop.h * w); // the figures are drawn anew as large as they are seen
  };
  return {
    get t() { return t; }, involved: a => foes.includes(a) || Object.values(heroes).includes(a),
    sync(to) { if (Math.abs(to - t) > .25) t = to; },
    step(dt) {
      t += dt; const { x, w, l, j } = heroes, b = beast();
      if (fresh) { fresh = false; [x, w, l, j, ...foes].forEach(a => { if (!a) return; start(a); a.script = true; a.queue = []; a.due = []; a.way = []; a.moving = 0; }); }
      if (b) {
        cue('stomp', .1, late => act(b, 'SummonSpawn', { from: .444 + late * .57, rate: .75 }), .6); cue('open', 1.5, () => { act(b, 'Finisher_OpenMawIn', { then: 'Finisher_OpenMawLoop' }); }, 9); if (t > 1.5) b.grow = t < 12.4 ? mix(1, 1.3, clamp((t - 1.5) / .7)) : mix(1.3, 1, clamp((t - 12.4) / .9)); if (t > 1.5 && t < 13.4) b.grown = b.grow;
        cue('shut', 12.4, () => act(b, 'OpenMawtoIdle1', { then: 'SummonDanceLoop' }), 9);
      }
      jaw(b);
      const fly = clamp((t - .6) / .636), up = Math.sin(Math.PI * fly);
      for (const k in heroes) { const a = heroes[k]; if (!a) continue; const s = start(a); a.pos.x = mix(s.x, seat[k][0], out(fly)); a.pos.y = mix(s.y, seat[k][1], out(fly)); a.lift = up * .55; }
      cue('w', 1.9, () => act(w, 'spell2') || act(w, 'spell1')); cue('ji', 1.24, () => act(j, 'GuFengIdleIn', { then: 'GuFengIdle' }), 1.3); cue('j', 2.6, () => act(j, 'GuFengCast', { then: 'GuFengIdle' }), 9);
      cue('x', 3.8, () => act(x, 'GuFengFinaleCast', { then: 'GuFengFinaleIdle' }), 8); cue('l', 5.4, () => act(l, 'HomeguardIn')); cue('laugh', 6.78, () => act(l, 'Laugh', { loop: true })); cue('kick', CINE[0], late => act(l, 'GuFengFinaleAuto', { from: late }), 3.4);
      if (l && last >= 0) { const p = spec.pts[last], q = out(clamp((t - 6.22) / .53)); l.pos.x = mix(l.pos.x, p[0] + dir * 1.05, q); l.pos.y = mix(l.pos.y, p[1], q); if (t > 6.2) l.want = t < 6.7 ? dir * Math.PI / 2 : -dir * Math.PI / 2; else l.want = dir * Math.PI / 2; }
      foes.forEach((a, i) => { if (!a) return; const s = start(a), p = spec.pts[i], kick = i === last ? LAST : KICK(i), h = .47 * out(clamp((t - 2.4) / .28)) + (t > 2.7 ? .04 * Math.sin(t * 2.6 + i) : 0), hit = 4.7 + [0, .04, .07, .11, .14, .17, .2, .23][i % 8], u = t - hit, f = clamp((t - kick) / (i === last ? .75 : .61));
        a.pos.x = mix(s.x, p[0], fly); a.pos.y = mix(s.y, p[1], fly); a.lift = up * 1.1 + h; if (t > .6) a.want = Math.atan2(-p[0], -p[1]); if (t > .6 && t < kick && a.state !== 'idle') { a.busy = 0; a.play('idle', a.clips.idle, true); } if (a.action) a.action.paused = t > .6 && t < 12.6;
        // the feather goes through: thrown back, then hanging there
        a.body.rotation.x = u > 0 && f <= 0 ? -.95 * out(clamp(u / .12)) * (1 - .82 * clamp((u - .5) / .9)) : -f * 5; a.small = 1;
        if (f > 0) { const g = f * f * (3 - 2 * f); a.pos.x = mix(a.pos.x, maw.x, g); a.pos.y = mix(a.pos.y, maw.z, g); a.lift = mix(a.lift, maw.y, g) + Math.sin(Math.PI * f) * .5; a.small = mix(1, .1, f); }
        a.gone = f >= 1 ? 9 : 0; a.group.visible = f < 1; });
      monkeys.forEach((c, i) => { const p = spec.pts[i], q = clamp((t - 1.93) / .43), on = t > 1.93 && t < 3.05 && w; c.g.visible = on; if (!on) return; c.play(q < 1 ? 'run' : 'spell1', true); const L = Math.hypot(...p) || 1, r = 1; c.g.position.set(mix(w.pos.x, p[0] * r, q), .12, mix(w.pos.y, p[1] * r, q)); c.g.rotation.y = Math.atan2(p[0] / L, p[1] / L); const o = clamp((3.05 - t) / .4); c.mats.forEach(m => { m.opacity = o; }); c.mixer.update(dt); });
      shades.forEach((c, i) => { const p = spec.pts[i], go = 5.65 + i * .07, q = out(clamp((t - go) / .39)), on = t > go && t < 9.6 && l; c.g.visible = on; if (!on) return; const vx = p[0] + dir * 4, vy = p[1] - dir * 1.4, L = Math.hypot(vx, vy) || 1, ex = p[0] + vx / L * .8, ey = p[1] + vy / L * .8; c.play(q < .98 ? 'Spell2' : 'GuFengAuto' + (i % 4 + 1), false); c.g.position.set(mix(seat.l[0], ex, q), .2 * clamp((9 - t) * 3), mix(seat.l[1], ey, q)); c.g.rotation.y = q < .98 ? Math.atan2(ex - seat.l[0], ey - seat.l[1]) : Math.atan2(-vx, -vy); const o = clamp((9.6 - t) / .5); c.mats.forEach(m => { m.opacity = o; }); c.mixer.update(dt); });
      cine();
    },
    stop() { t = 99; cine(); copies.forEach(c => { c.mixer.stopAllAction(); c.g.removeFromParent(); c.mats.forEach(m => m.dispose()); c.g.traverse(o => o.skeleton?.dispose()); }); copies.length = 0; },
  };
}
/* Two fights lost in a row: the Beast eats the player (the client's cd_chogath19_executecinematic; no footage of it was found, so the framing is the published camera path alone: places, turns, angles of view). b, tac: figures; seconds from the wipe on */
export function devour({ b, tac, camera, crop }) {
  const K = 1 / 212, eye = new THREE.PerspectiveCamera(36, crop.w / crop.h, .05, 60), p = new THREE.Vector3(), q = new THREE.Vector3(), base = new THREE.Matrix4(), m = new THREE.Matrix4(), r = new THREE.Quaternion(), wide = h => 2 * Math.atan(Math.tan(h * Math.PI / 360) * 9 / 16) * 180 / Math.PI; let t = 0, shot = 0;
  // [start, length, angle of view across, pace, places (with their tangents), turns, parameter by length]: straight from the chronicle's two spline cameras
  const V = (...a) => new THREE.Vector3(...a), Q = (...a) => new THREE.Quaternion(...a), CAMS = [
    { at: .64, long: 4.16, fov: 60, pace: [[0, 0], [.125, .0288], [.3966, .1315], [.6813, .4102], [1, 1]], pos: [[V(569.5, 0, 628.9), V(-169.4, 0, 8.8)], [V(579.3, 0, 547.1), V(99.7, 0, -62.9)], [V(630.2, 0, 604.1), V(59.8, 0, 75.6)]], rot: [Q(0, .04485, 0, .99899), Q(0, .01773, 0, .99984), Q(0, -.18083, 0, .98352)], by: [[0, 0], [25, .2], [43.1, .4], [65.7, .6], [92.3, .8], [117.8, 1], [135, 1.2], [148.6, 1.4], [166.6, 1.6], [187.2, 1.8], [207.3, 2]] },
    { at: 4.8, long: 2.33, fov: 22.88, pace: [[0, .0486], [.0886, .4942], [.1394, .7036], [.2121, .8517], [.3146, .928], [.4338, .9743], [.6087, .9934], [.9446, 1]], pos: [[V(21, -11.4, 1351.3), V(9.3, 45.3, -21.2)], [V(5.4, -4.8, 1126.8), V(-19.8, -2.1, -36.9)]], rot: [Q(0, 0, 0, 1), Q(.07681, -.68413, 0, .7253)], by: [[0, 0], [8.8, .1], [26.3, .2], [50.8, .3], [80.1, .4], [111.9, .5], [143.9, .6], [173.7, .7], [199, .8], [217.4, .9], [226.8, 1]] }];
  const along = (list, x) => { let i = 0; while (i < list.length - 2 && x > list[i + 1][0]) i++; const [a, b] = [list[i], list[i + 1]]; return mix(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0]))); };
  const act = n => { const k = Object.keys(b.named).find(x => x.toLowerCase().endsWith(n.toLowerCase())); if (k) { b.play('act', b.named[k], n.endsWith('3')); b.then = null; } };
  return { camera: eye, get t() { return t; }, step(dt) {
    t += dt; if (t > .64 && shot < 1) { shot = 1; act('Execute_Shot1'); } if (t > 4.8 && shot < 2) { shot = 2; act('Execute_Shot2'); } if (t > 7.13 && shot < 3) { shot = 3; act('Execute_Shot3'); }
    const a = b.angle + .78 /* in these clips it turns this far to its left, to the camera */, sx = Math.sin(a), cx = Math.cos(a), c = CAMS[shot < 2 ? 0 : 1], u = along(c.pace, clamp((t - c.at) / c.long)), w = along(c.by, u * c.by[c.by.length - 1][0]), i = Math.min(c.pos.length - 2, Math.floor(w)), k = w - i, [A, Ta] = c.pos[i], [B, Tb] = c.pos[i + 1];
    // ahead, to the right, up: the client's axes
    const world = (v, to) => to.set(v.x * sx - v.y * cx, v.z, v.x * cx + v.y * sx);
    p.set(0, 0, 0).addScaledVector(A, 2 * k ** 3 - 3 * k * k + 1).addScaledVector(Ta, k ** 3 - 2 * k * k + k).addScaledVector(B, 3 * k * k - 2 * k ** 3).addScaledVector(Tb, k ** 3 - k * k);
    if (t > 1.6 && t < 2.77) p.z += Math.sin(t * 47) * 2.5;
    world(p, eye.position).multiplyScalar(K); eye.position.x += b.pos.x; eye.position.z += b.pos.y;
    r.copy(c.rot[i]).slerp(c.rot[i + 1], k); const back = world(q.set(1, 0, 0).applyQuaternion(r), V()), up = world(q.set(0, 0, 1).applyQuaternion(r), V()); // it looks back along its own axis, at the Beast
    m.makeBasis(V().crossVectors(up, back), up, back); eye.quaternion.setFromRotationMatrix(m); const f = wide(c.fov); if (eye.fov !== f) { eye.fov = f; eye.updateProjectionMatrix(); }
    b.seat ||= b.model.getObjectByName('Jaw') || b.model;
    if (tac) { b.seat.localToWorld(q.set(-.04, 0, .2)); /* the model has lost the client's own seat for it: between the teeth */ tac.pos.x = q.x; tac.pos.y = q.z; tac.lift = q.y - .34 * (tac.small || 1); tac.group.visible = t < 5.243; const n = clamp((t - 4.856) / .387); tac.small = mix(1, .35, n); }
  } };
}
