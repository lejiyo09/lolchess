/* Source of js/vendor/model-viewer.min.js. Rebuild:
   npm i three@0.180.0 esbuild && npx esbuild tools/model-viewer/entry.js --bundle --minify --format=iife --outfile=js/vendor/model-viewer.min.js */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

// Mounts one GLB in `el`. Resolves to { animations, play(name), dispose() }.
window.TFT_MODEL_VIEWER = async function mount(el, url) {
  const gltf = await new GLTFLoader().loadAsync(url);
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
  const box = new THREE.Box3();
  gltf.scene.traverse(o => {
    o.frustumCulled = false;
    if (!o.isMesh) return;
    if (o.isSkinnedMesh) { o.computeBoundingBox(); box.union(o.boundingBox.clone().applyMatrix4(o.matrixWorld)); }
    else box.expandByObject(o);
  });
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
    if (!el.isConnected || !el.offsetParent) return dispose();
    mixer.update(clock.getDelta()); controls.update(); renderer.render(scene, camera);
  });
  return { animations: gltf.animations.map(a => a.name), initial: first && first.name, play, dispose };
};
