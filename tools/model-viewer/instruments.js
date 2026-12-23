/* The two instruments of Beach Pop, built here because the game's own models are not published: a festival drum on a wooden
   stand and a pair of floating maracas. Shapes, colours and sizes follow a Set 19 game video. One unit = one hex. */
import * as THREE from 'three';

const mat = (color, more) => new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0, ...more });
const mesh = (geo, m, [x, y, z] = [0, 0, 0], rot) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); if (rot) o.rotation.set(...rot); return o; };
const texture = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const wood = (a, b, w = 128, h = 256) => texture(w, h, g => { g.fillStyle = a; g.fillRect(0, 0, w, h); g.strokeStyle = b; for (let i = 0; i < 26; i++) { const x = (i * 53) % w; g.globalAlpha = 0.16 + (i % 5) * 0.09; g.lineWidth = 1 + i % 4; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 9, h * 0.3, x - 9, h * 0.6, x + 4, h); g.stroke(); } });
const spin = (name, times, eulers) => new THREE.QuaternionKeyframeTrack(name + '.quaternion', times, eulers.flatMap(e => new THREE.Quaternion().setFromEuler(new THREE.Euler(...e)).toArray()), THREE.InterpolateSmooth);
const move = (name, times, ats) => new THREE.VectorKeyframeTrack(name + '.position', times, ats.flat(), THREE.InterpolateSmooth);
const beats = (len, n, f) => { const t = Array.from({ length: n + 1 }, (_, i) => i / n * len); return [t, t.map((_, i) => f(i % n))]; };

function drum() {
  const root = new THREE.Group(), g = new THREE.Group(); g.name = 'Drum'; root.add(g);
  const brown = mat(0xffffff, { map: wood('#8a4a30', '#4b2115') }), dark = mat(0x7a3426), foot = mat(0x1e6a62), gold = mat(0xd9924a), teal = mat(0x1787a8, { side: THREE.DoubleSide }), Y = 0.55, R = 0.27;
  const barrel = [[R, -0.17], [R + 0.05, -0.1], [R + 0.07, 0], [R + 0.05, 0.1], [R, 0.17]].map(p => new THREE.Vector2(...p));
  g.add(mesh(new THREE.LatheGeometry(barrel, 36), brown, [0, Y, 0], [Math.PI / 2, 0, 0]));
  const skin = texture(256, 256, (c, w) => {
    const r = c.createRadialGradient(w / 2, w / 2, 30, w / 2, w / 2, w / 2); r.addColorStop(0, '#fdf4ff'); r.addColorStop(0.7, '#f3dcf7'); r.addColorStop(1, '#cfa4dc'); c.fillStyle = r; c.fillRect(0, 0, w, w);
    c.fillStyle = '#18b9f2'; c.beginPath(); c.moveTo(66, 158); c.bezierCurveTo(70, 96, 130, 70, 178, 104); c.bezierCurveTo(150, 100, 136, 122, 152, 140); c.bezierCurveTo(166, 154, 184, 150, 194, 142); c.lineTo(194, 168); c.lineTo(66, 168); c.fill(); c.fillRect(66, 176, 128, 9); });
  const face = mat(0xffffff, { map: skin, emissive: 0xffffff, emissiveMap: skin, emissiveIntensity: 0.22 });
  [1, -1].forEach(s => {
    g.add(mesh(new THREE.CircleGeometry(R, 36), face, [0, Y, s * 0.176], [0, s > 0 ? 0 : Math.PI, 0]));
    g.add(mesh(new THREE.TorusGeometry(R + 0.005, 0.026, 8, 36), gold, [0, Y, s * 0.165]));
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; g.add(mesh(new THREE.SphereGeometry(0.014, 8, 6), dark, [(R + 0.045) * Math.cos(a), Y + (R + 0.045) * Math.sin(a), s * 0.11])); }
    g.add(mesh(new THREE.BoxGeometry(0.07, 0.42, 0.09), brown, [s * 0.3, 0.27, 0], [0, 0, s * 0.12])); // stand
    g.add(mesh(new THREE.CapsuleGeometry(0.05, 0.3, 4, 10), foot, [s * 0.3, 0.05, 0], [Math.PI / 2, 0, 0]));
    [0.1, -0.1].forEach(z => g.add(mesh(new THREE.BoxGeometry(0.56, 0.06, 0.05), dark, [0, 0.12 + (z > 0 ? 0 : 0.02), z])));
    const bow = new THREE.Shape(); bow.moveTo(0, 0); bow.bezierCurveTo(0.12, 0.16, 0.26, 0.14, 0.24, 0.05); bow.bezierCurveTo(0.2, 0.0, 0.1, 0.02, 0, 0); // ribbons at both sides
    const b = mesh(new THREE.ShapeGeometry(bow, 10), teal, [s * 0.31, Y + 0.02, 0]); if (s < 0) b.rotation.y = Math.PI; g.add(b);
    const b2 = mesh(new THREE.ShapeGeometry(bow, 10), teal, [s * 0.31, Y - 0.02, 0], [Math.PI, s < 0 ? Math.PI : 0, 0]); b2.scale.setScalar(0.7); g.add(b2);
  });
  const sticks = [];
  [1, -1].forEach(z => [1, -1].forEach(s => { const p = new THREE.Group(), n = 'Stick' + (z > 0 ? 'F' : 'B') + (s > 0 ? 'R' : 'L'); p.name = n; p.position.set(s * 0.33, Y + 0.33, z * 0.3);
    p.add(mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.34, 8), dark, [-s * 0.11, -0.11, 0], [0, 0, -s * 0.785]), mesh(new THREE.SphereGeometry(0.028, 10, 8), gold, [-s * 0.235, -0.235, 0])); root.add(p); sticks.push([n, s, z]); }));
  const len = 2, tracks = sticks.map(([n, s, z]) => spin(n, ...beats(len, 16, i => { const on = s > 0 ? [0, 6, 8] : [3, 10, 14]; return on.includes(i) ? [z * 0.42, 0, 0] : on.includes((i + 1) % 16) ? [-z * 0.3, 0, s * 0.18] : [0, 0, 0]; })));
  tracks.push(new THREE.VectorKeyframeTrack('Drum.scale', ...(() => { const [t, v] = beats(len, 16, i => [0, 3, 6, 8, 10, 14].includes(i) ? [1.03, 0.975, 1.03] : [1, 1, 1]); return [t, v.flat()]; })()));
  return { root, tracks, len, size: { height: 0.9, width: 0.8, floor: 0, cx: 0, cz: 0 } };
}

function maracas() {
  const root = new THREE.Group(), stick = mat(0xffffff, { map: wood('#a0562c', '#5b2a12', 64, 256) }), blue = mat(0x3a63b4), len = 2.4, tracks = [];
  const shell = texture(256, 128, (c, w, h) => { [['#eef6ff', 0, 0.34], ['#2aa9c8', 0.34, 0.5], ['#e8f0fb', 0.5, 0.62], ['#3c7fc4', 0.62, 0.8], ['#c9b8e6', 0.8, 1]].forEach(([f, a, b]) => { c.fillStyle = f; c.fillRect(0, a * h, w, (b - a) * h + 1); }); c.fillStyle = '#ffffff'; for (let i = 0; i < 12; i++) { c.beginPath(); c.arc((i + 0.5) * w / 12, h * 0.42, 4, 0, 7); c.fill(); } });
  const head = mat(0xffffff, { map: shell, emissive: 0xffffff, emissiveMap: shell, emissiveIntensity: 0.15 });
  [[-0.26, 0.1, 0.06, 0], [0.24, -0.42, -0.04, 1]].forEach(([x, lean, z, k]) => {
    const p = new THREE.Group(), n = 'Maraca' + k, y = 0.62 - k * 0.04; p.name = n; p.position.set(x, y, z); p.rotation.set(0, 0, lean);
    p.add(mesh(new THREE.CylinderGeometry(0.05, 0.062, 0.66, 14), stick, [0, -0.12, 0]), mesh(new THREE.SphereGeometry(0.085, 18, 12), blue, [0, -0.46, 0]));
    const top = mesh(new THREE.SphereGeometry(0.135, 26, 18), head, [0, 0.29, 0]); top.scale.set(1, 1.22, 1); p.add(top, mesh(new THREE.TorusGeometry(0.066, 0.016, 8, 20), blue, [0, 0.15, 0], [Math.PI / 2, 0, 0])); root.add(p);
    const hit = i => ((i + k * 2) % 4) < 2 ? 1 : -1, big = i => (i % 16) < 10; // shakes, then rests
    tracks.push(spin(n, ...beats(len, 24, i => [big(i) ? hit(i) * 0.2 : 0, 0, lean + (big(i) ? hit(i) * 0.16 : 0)])), move(n, ...beats(len, 24, i => [x, y + 0.035 * Math.sin(i / 24 * 6.2832 + k * 2) + (big(i) ? hit(i) * 0.03 : 0), z])));
  });
  return { root, tracks, len, size: { height: 1.1, width: 0.95, floor: 0, cx: 0, cz: 0 } };
}

export const loadBuiltIn = name => { const { root, tracks, len, size } = name === 'maracas' ? maracas() : drum(); return { scene: root, animations: [new THREE.AnimationClip('Idle', len, tracks)], asset: {}, size }; };
