/* Source of js/vendor/model-viewer.min.js. Rebuild:
   npm i three@0.180.0 meshoptimizer@1.2.0 esbuild && npx esbuild tools/model-viewer/entry.js --bundle --minify --format=iife --outfile=js/vendor/model-viewer.min.js */
import './show.js';
import './battle-stage.js';
import * as THREE from 'three';
import { loadModel, loadClips } from './skn.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

// Mounts one model (see loadModel) in `el`. Resolves to { animations, play(name), dispose() }.
window.TFT_MODEL_VIEWER = async function mount(el, url) {
  const gltf = await loadModel(url);
  for (const more of await Promise.all((gltf.asset?.extras?.also || []).map(part => loadClips(url, part).catch(() => [])))) gltf.animations.push(...more);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(gltf.scene, new THREE.HemisphereLight(0xffffff, 0x8888aa, 2.5));
  const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 1000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;

  const mixer = new THREE.AnimationMixer(gltf.scene);
  let current = null;
  const play = name => {
    const clip = gltf.animations.find(a => a.name === name);
    if (!clip) return;
    if (current) current.stop();
    current = mixer.clipAction(clip); current.reset().play();
  };
  const first = gltf.animations.find(a => /idle/i.test(a.name)) || gltf.animations[0];
  if (first) play(first.name);
  mixer.update(0); gltf.scene.updateMatrixWorld(true);

  // Skinned bounds must come from the posed skeleton, not the bind pose.
  // Parts parked far from the main mesh (hidden bullets etc.) must not affect framing.
  const parts = [];
  gltf.scene.traverse(o => {
    o.frustumCulled = false;
    if (!o.isMesh) return;
    if (o.isSkinnedMesh) o.computeBoundingBox(); else o.geometry.computeBoundingBox();
    parts.push({ n: o.geometry.attributes.position.count, box: (o.isSkinnedMesh ? o.boundingBox : o.geometry.boundingBox).clone().applyMatrix4(o.matrixWorld) });
  });
  parts.sort((p, q) => q.n - p.n);
  if (gltf.size) { const { cx, cz, floor, height: h, width: w } = gltf.size, r = w * 0.6; parts.splice(0, parts.length, { n: 1, box: new THREE.Box3(new THREE.Vector3(cx - r, floor, cz - r), new THREE.Vector3(cx + r, floor + h * 1.12, cz + r)) }); }
  const box = parts.length ? parts[0].box.clone() : new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
  const main = box.clone(), reach = main.getSize(new THREE.Vector3()).length() * 1.5;
  for (const p of parts) if (main.distanceToPoint(p.box.getCenter(new THREE.Vector3())) < reach) box.union(p.box);
  const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(size.length() / 2, 1e-3);
  camera.near = radius / 100; camera.far = radius * 100;
  camera.position.copy(center).add(new THREE.Vector3(0.35, 0.25, 1).normalize().multiplyScalar(radius / Math.sin(THREE.MathUtils.degToRad(17.5))));
  controls.target.copy(center); controls.maxDistance = radius * 12; controls.update();

  const resize = () => {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize); observer.observe(el); resize();
  const clock = new THREE.Clock();
  const dispose = () => {
    renderer.setAnimationLoop(null); observer.disconnect(); controls.dispose();
    scene.traverse(o => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      for (const m of [].concat(o.material)) { for (const v of Object.values(m)) if (v && v.isTexture) v.dispose(); m.dispose(); }
    });
    renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
  };
  renderer.setAnimationLoop(() => {
    // The modal is hidden or its body replaced without a close event, so clean up from here.
    if (!el.isConnected || !el.getClientRects().length) return dispose();
    mixer.update(clock.getDelta()); controls.update(); renderer.render(scene, camera);
  });
  return { animations: gltf.animations.map(a => a.name), initial: first && first.name, play, dispose };
};
