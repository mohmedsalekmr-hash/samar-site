// عارض الهودي ثلاثي الأبعاد: قماش فليس + تطريز بارز يلتقط الضوء، دوران وتقريب حتى الخيط.
// الاستخدام: const v = await createHoodieViewer(div, {base:'m3d/', design:'shsaal', color:'black'})
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {DecalGeometry} from 'three/addons/geometries/DecalGeometry.js';

// أبعاد الطباعة بوحدات النموذج (ارتفاع الهودي = 1). الأمام نحو +x والظهر نحو -x.
const BACK = {top: 0.125, width: 0.30};
const LOGO = {y: 0.115, z: -0.165, width: 0.085};
const ASPECT = {shsaal: 1.499, shsal: 1.6392};
const FABRIC = {black: '#0d0d0d', white: '#e9e3d6'};
const VIEWS = {
  front: {pos: [2.15, 0.10, 0.0], target: [0, -0.02, 0]},
  side:  {pos: [1.25, 0.15, 1.75], target: [0, -0.02, 0]},
  back:  {pos: [-2.15, 0.10, 0.0], target: [0, -0.02, 0]},
  detail:{pos: [-0.62, 0.02, 0.06], target: [-0.16, -0.02, 0.0]},
  logo:  {pos: [0.55, 0.13, -0.17], target: [0.2, 0.115, -0.165]},
  macro: {pos: [-0.42, -0.02, 0.03], target: [-0.18, -0.04, 0.0]},
};

export async function createHoodieViewer(el, opts = {}) {
  const base = opts.base || '';
  const small = opts.small ?? (Math.min(innerWidth, innerHeight) < 820 || (navigator.deviceMemory || 8) < 4);
  const sfx = small ? '-m' : '';
  let design = opts.design || 'shsaal', color = opts.color || 'black';

  const renderer = new THREE.WebGLRenderer({antialias: true, alpha: true, preserveDrawingBuffer: !!opts.capture});
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 2 : 2.5));
  renderer.setSize(el.clientWidth, el.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  el.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  const key = new THREE.DirectionalLight(0xfff3e6, 2.6); key.position.set(1.6, 2.4, 1.4);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 6; key.shadow.bias = -0.0004;
  Object.assign(key.shadow.camera, {left: -0.8, right: 0.8, top: 0.8, bottom: -0.8, near: 0.5, far: 6});
  const rim = new THREE.DirectionalLight(0xdfe8ff, 1.4); rim.position.set(-2.0, 1.2, -1.6);
  const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(-1, 0.4, 2.2);
  scene.add(key, rim, fill);

  const camera = new THREE.PerspectiveCamera(30, el.clientWidth / el.clientHeight, 0.02, 20);
  camera.position.set(...VIEWS.back.pos);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...VIEWS.back.target); controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minDistance = 0.22; controls.maxDistance = 3.2; controls.zoomToCursor = true; controls.enablePan = true;
  controls.minPolarAngle = 0.35; controls.maxPolarAngle = 2.35;
  controls.autoRotate = !opts.capture; controls.autoRotateSpeed = 0.9;
  controls.addEventListener('start', () => { controls.autoRotate = false; tween = null; });

  // الأرضية: ظل ناعم فقط
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.ShadowMaterial({opacity: 0.35}));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.505; ground.receiveShadow = true; scene.add(ground);

  const tl = new THREE.TextureLoader();
  const loadTex = (u, srgb) => new Promise((res, rej) => tl.load(base + u, t => {
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); res(t);
  }, undefined, rej));

  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const [gltf, fleece] = await Promise.all([loader.loadAsync(base + (opts.model || 'hoodie.glb')), loadTex('tex/fleece-n.webp', false)]);
  fleece.wrapS = fleece.wrapT = THREE.RepeatWrapping; fleece.repeat.set(10, 10);
  let mesh; gltf.scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
  // النموذج مضغوط (إحداثيات مكمّمة): نعيدها أرقاماً عادية ونثبّت موضعه، ليصح الضوء والتطريز
  gltf.scene.updateMatrixWorld(true);
  const src = mesh.geometry, geo = new THREE.BufferGeometry();
  for (const name of ['position', 'uv']) {
    const a = src.getAttribute(name); if (!a) continue;
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c);
    geo.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  geo.setIndex(src.index ? Array.from(src.index.array) : null);
  geo.applyMatrix4(mesh.matrixWorld); geo.computeVertexNormals();
  mesh.geometry = geo; mesh.position.set(0, 0, 0); mesh.rotation.set(0, 0, 0); mesh.scale.set(1, 1, 1);
  let p = mesh.parent; while (p) { p.position.set(0, 0, 0); p.rotation.set(0, 0, 0); p.scale.set(1, 1, 1); p = p.parent; }
  const cloth = new THREE.MeshPhysicalMaterial({
    color: FABRIC[color], roughness: 0.93, metalness: 0, normalMap: fleece, normalScale: new THREE.Vector2(0.28, 0.28),
    sheen: 1, sheenRoughness: 0.6, sheenColor: new THREE.Color(color === 'black' ? '#2c2c2c' : '#ffffff'), side: THREE.DoubleSide,
  });
  mesh.material = cloth; mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(gltf.scene); gltf.scene.updateMatrixWorld(true);

  // نقطة على السطح عبر شعاع، لتثبيت التطريز على القماش بالضبط
  const ray = new THREE.Raycaster();
  function surface(from, dir) { ray.set(from, dir); const h = ray.intersectObject(mesh, false)[0]; return h ? h.point : null; }

  const decals = {back: null, logo: null};
  const texCache = {};
  async function texSet(ch, col) {
    const k = ch + col; if (texCache[k]) return texCache[k];
    const tone = col === 'black' ? 'light' : 'dark';
    const [map, nrm] = await Promise.all([loadTex(`tex/emb-${ch}-${tone}${sfx}.webp`, true), loadTex(`tex/emb-${ch}-n${sfx}.webp`, false)]);
    return (texCache[k] = {map, nrm});
  }
  function threadMaterial(map, nrm, col) {
    return new THREE.MeshPhysicalMaterial({
      map, normalMap: nrm, normalScale: new THREE.Vector2(col === 'black' ? 2.1 : 1.6, col === 'black' ? 2.1 : 1.6), transparent: true, alphaTest: 0.35, depthWrite: false,
      roughness: col === 'black' ? 0.5 : 0.42, metalness: 0, sheen: 0.6, sheenRoughness: 0.35, sheenColor: new THREE.Color('#ffffff'),
      polygonOffset: true, polygonOffsetFactor: -6, side: THREE.FrontSide,
    });
  }
  async function placeDesign() {
    const {map, nrm} = await texSet(design, color);
    const w = BACK.width, h = w * ASPECT[design];
    const cy = BACK.top - h / 2;
    const p = surface(new THREE.Vector3(-1.5, cy, 0), new THREE.Vector3(1, 0, 0));
    const pos = new THREE.Vector3(p.x + 0.04, cy, 0);
    const geo = new DecalGeometry(mesh, pos, new THREE.Euler(0, -Math.PI / 2, 0), new THREE.Vector3(w, h, 0.22));
    if (decals.back) { scene.remove(decals.back); decals.back.geometry.dispose(); decals.back.material.dispose(); }
    decals.back = new THREE.Mesh(geo, threadMaterial(map, nrm, color)); decals.back.receiveShadow = true; scene.add(decals.back);
  }
  async function placeLogo() {
    const tone = color === 'black' ? 'light' : 'dark';
    const [map, nrm] = await Promise.all([loadTex(`tex/logo-${tone}.webp`, true), loadTex('tex/logo-n.webp', false)]);
    const w = LOGO.width, h = w * 0.7684;
    const p = surface(new THREE.Vector3(1.5, LOGO.y, LOGO.z), new THREE.Vector3(-1, 0, 0));
    const geo = new DecalGeometry(mesh, new THREE.Vector3(p.x - 0.03, LOGO.y, LOGO.z), new THREE.Euler(0, Math.PI / 2, 0), new THREE.Vector3(w, h, 0.16));
    if (decals.logo) { scene.remove(decals.logo); decals.logo.geometry.dispose(); decals.logo.material.dispose(); }
    decals.logo = new THREE.Mesh(geo, threadMaterial(map, nrm, color)); scene.add(decals.logo);
  }
  await Promise.all([placeDesign(), placeLogo()]);

  // حركة الكاميرا بين الزوايا
  let tween = null;
  function view(name, instant) {
    const v = VIEWS[name]; if (!v) return; controls.autoRotate = false;
    const from = {p: camera.position.clone(), t: controls.target.clone()}, to = {p: new THREE.Vector3(...v.pos), t: new THREE.Vector3(...v.target)};
    if (instant) { camera.position.copy(to.p); controls.target.copy(to.t); controls.update(); return; }
    tween = {from, to, t0: performance.now(), dur: 1100};
  }
  const ease = x => 1 - Math.pow(1 - x, 3);
  let running = true;
  function frame(now) {
    if (!running) return; requestAnimationFrame(frame);
    if (tween) {
      const k = ease(Math.min(1, (now - tween.t0) / tween.dur));
      camera.position.lerpVectors(tween.from.p, tween.to.p, k); controls.target.lerpVectors(tween.from.t, tween.to.t, k);
      if (k >= 1) tween = null;
    }
    controls.update(); renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
  const ro = new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); });
  ro.observe(el);

  return {
    view,
    async setColor(c) { if (c === color) return; color = c; cloth.color.set(FABRIC[c]); cloth.sheenColor.set(c === 'black' ? '#2c2c2c' : '#ffffff'); await Promise.all([placeDesign(), placeLogo()]); },
    async setDesign(ch) { if (ch === design) return; design = ch; await placeDesign(); },
    renderOnce() { controls.update(); renderer.render(scene, camera); },
    dispose() { running = false; ro.disconnect(); controls.dispose(); renderer.dispose(); pmrem.dispose(); el.removeChild(renderer.domElement); },
  };
}
