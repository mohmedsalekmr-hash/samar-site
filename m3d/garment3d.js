// عارض الهودي ثلاثي الأبعاد: قماش فليس + تطريز بارز يلتقط الضوء، دوران وتقريب حتى الخيط.
// الاستخدام: const v = await createHoodieViewer(div, {base:'m3d/', design:'shsaal', color:'black'})
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {DecalGeometry} from 'three/addons/geometries/DecalGeometry.js';

// أبعاد الطباعة بوحدات النموذج (ارتفاع القطعة = 1). الأمام نحو +x والظهر نحو -x.
const GARMENTS = {
  hood: {model: 'hoodie.glb', back: {top: 0.125, width: 0.30}, logo: {y: 0.115, z: -0.165, width: 0.085}, fabric: {repeat: 10, bump: 0.28, sheen: 1}},
  tee:  {model: 'tee.glb',    back: {top: 0.36,  width: 0.32}, logo: {y: 0.30,  z: -0.17,  width: 0.085}, fabric: {repeat: 16, bump: 0.18, sheen: 0.45},
         views: {detail: {pos: [-0.62, 0.16, 0.06], target: [-0.16, 0.12, 0.0]}, macro: {pos: [-0.42, 0.2, 0.03], target: [-0.18, 0.18, 0.0]}}},
};
const ASPECT = {shsaal: 1.4321, shsal: 1.571};
const FABRIC = {black: '#121212', white: '#ece7dd'};
const VIEWS = {
  front: {pos: [2.15, 0.10, 0.0], target: [0, -0.02, 0]},
  side:  {pos: [1.25, 0.15, 1.75], target: [0, -0.02, 0]},
  back:  {pos: [-2.15, 0.10, 0.0], target: [0, -0.02, 0]},
  detail:{pos: [-0.62, 0.02, 0.06], target: [-0.16, -0.02, 0.0]},
  logo:  {pos: [0.55, 0.13, -0.17], target: [0.2, 0.115, -0.165]},
  macro: {pos: [-0.42, -0.02, 0.03], target: [-0.18, -0.04, 0.0]},
};


// تقسيم كل مثلث إلى أربعة (مرتين) حتى يكفي عدد النقاط لرفع التطريز فعلياً عن القماش
function subdivide(geo, levels) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  for (let l = 0; l < levels; l++) {
    const names = Object.keys(g.attributes), src = {}, dst = {};
    for (const n of names) { src[n] = g.attributes[n]; dst[n] = new Float32Array(src[n].count * 4 * src[n].itemSize); }
    const tri = src.position.count / 3;
    for (let t = 0; t < tri; t++) for (const n of names) {
      const a = src[n], s = a.itemSize, A = [], B = [], C = [];
      for (let c = 0; c < s; c++) { A.push(a.getComponent(t*3, c)); B.push(a.getComponent(t*3+1, c)); C.push(a.getComponent(t*3+2, c)); }
      const mid = (p, q) => p.map((v, i) => (v + q[i]) / 2), ab = mid(A, B), bc = mid(B, C), ca = mid(C, A);
      const out = [A, ab, ca, ab, B, bc, ca, bc, C, ab, bc, ca], arr = dst[n];
      out.forEach((v, k) => { for (let c = 0; c < s; c++) arr[(t*12 + k)*s + c] = v[c]; });
    }
    const ng = new THREE.BufferGeometry();
    for (const n of names) ng.setAttribute(n, new THREE.BufferAttribute(dst[n], src[n].itemSize));
    g = ng;
  }
  return g;
}

export async function createHoodieViewer(el, opts = {}) {
  const base = opts.base || '';
  const G = GARMENTS[opts.item || 'hood']; const BACK = G.back, LOGO = G.logo;
  const small = opts.small ?? (Math.min(innerWidth, innerHeight) < 820 || (navigator.deviceMemory || 8) < 4);
  let sfx = '-m'; let hiLoaded = false;
  let design = opts.design || 'shsaal', color = opts.color || 'black';

  const renderer = new THREE.WebGLRenderer({antialias: true, alpha: true, preserveDrawingBuffer: !!opts.capture});
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 2 : 2.5));
  renderer.setSize(el.clientWidth, el.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;   // يحافظ على الألوان كما هي
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  el.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.8;
  // إضاءة استوديو تتبع الكاميرا: الجهة التي تراها مضاءة دائماً بنفس الطريقة
  // مفتاح جانبي مائل (يُظهر بروز الغرز)، تعبئة ناعمة من الجهة الأخرى، وضوء حافة خلف القطعة
  const key = new THREE.DirectionalLight(0xfff4e8, 3.0);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.002;
  Object.assign(key.shadow.camera, {left: -0.8, right: 0.8, top: 0.8, bottom: -0.8, near: 0.3, far: 8});
  const fill = new THREE.DirectionalLight(0xf2f5ff, 0.8);
  const rim = new THREE.DirectionalLight(0xe6edff, 2.0);
  const top = new THREE.DirectionalLight(0xffffff, 0.6);
  key.position.set(1.7, 1.5, 0.9); fill.position.set(-1.8, 0.2, 1.2); rim.position.set(-0.8, 1.4, -2.4); top.position.set(0, 3, 0.3);
  const camera0 = new THREE.PerspectiveCamera(30, el.clientWidth / el.clientHeight, 0.02, 20);
  camera0.add(key, fill, rim, top); scene.add(camera0);
  const LIGHT = {   // إعدادات لكل لون قماش
    black: {exposure: 1.12, env: 0.85, key: 3.4, fill: 1.0, rim: 2.6, top: 0.7},
    white: {exposure: 0.8,  env: 0.42, key: 2.3, fill: 0.35, rim: 1.1, top: 0.25},
  };
  function applyLight(c) { const L = LIGHT[c];
    renderer.toneMappingExposure = L.exposure; scene.environmentIntensity = L.env;
    key.intensity = L.key; fill.intensity = L.fill; rim.intensity = L.rim; top.intensity = L.top; }

  const camera = camera0;
  camera.position.set(...VIEWS.back.pos);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...VIEWS.back.target); controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minDistance = 0.22; controls.maxDistance = 3.2; controls.zoomToCursor = true; controls.enablePan = true;
  controls.minPolarAngle = 0.35; controls.maxPolarAngle = 2.35;
  controls.autoRotate = !opts.capture; controls.autoRotateSpeed = opts.spin || 0.9;
  controls.enabled = opts.interactive !== false;   // في الصفحة الرئيسية: يدور وحده فقط ولا يأخذ اللمس
  if (opts.interactive === false) { renderer.domElement.style.pointerEvents = 'none'; renderer.domElement.style.touchAction = 'auto'; }
  controls.addEventListener('start', () => { controls.autoRotate = false; tween = null; });

  // الأرضية: ظل ناعم فقط
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.ShadowMaterial({opacity: 0.35}));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.505; ground.receiveShadow = true; scene.add(ground);

  const tl = new THREE.TextureLoader();
  const loadTex = (u, srgb) => new Promise((res, rej) => tl.load(base + u, t => {
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); res(t);
  }, undefined, rej));

  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const prog = opts.onProgress || (() => {});
  const [gltf, fleece] = await Promise.all([
    loader.loadAsync(base + (opts.model || G.model), e => { if (e.total) prog(Math.min(0.85, e.loaded / e.total * 0.85)); }),
    loadTex('tex/fleece-n.webp', false)]);
  prog(0.9);
  fleece.wrapS = fleece.wrapT = THREE.RepeatWrapping; fleece.repeat.set(G.fabric.repeat, G.fabric.repeat);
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
    color: FABRIC[color], roughness: 0.93, metalness: 0, normalMap: fleece, normalScale: new THREE.Vector2(G.fabric.bump, G.fabric.bump),
    sheen: G.fabric.sheen, sheenRoughness: 0.6, sheenColor: new THREE.Color(color === 'black' ? '#2c2c2c' : '#ffffff'), side: THREE.DoubleSide,
  });
  mesh.material = cloth; applyLight(color); mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(gltf.scene); gltf.scene.updateMatrixWorld(true);

  // نقطة على السطح عبر شعاع، لتثبيت التطريز على القماش بالضبط
  const ray = new THREE.Raycaster();
  function surface(from, dir) { ray.set(from, dir); const h = ray.intersectObject(mesh, false)[0]; return h ? h.point : null; }

  // لتسريع وضع التطريز: نأخذ فقط المثلثات القريبة من مكانه بدل النموذج كله
  function patch(center, size) {
    const pos = mesh.geometry.getAttribute('position'), idx = mesh.geometry.index.array, nrm = mesh.geometry.getAttribute('normal');
    const hx = size.x * 0.75, hy = size.y * 0.75, keep = [];
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i];
      if (Math.abs(pos.getY(a) - center.y) < hy && Math.abs(pos.getZ(a) - center.z) < hx && Math.abs(pos.getX(a) - center.x) < 0.25) keep.push(idx[i], idx[i + 1], idx[i + 2]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', pos); g.setAttribute('normal', nrm); g.setIndex(keep);
    const m = new THREE.Mesh(g); m.updateMatrixWorld(true); return m;
  }
  const decals = {back: null, logo: null};
  const texCache = {};
  async function texSet(ch, col) {
    const k = ch + col + sfx; if (texCache[k]) return texCache[k];
    const tone = col === 'black' ? 'light' : 'dark';
    const [map, nrm, hgt] = await Promise.all([loadTex(`tex/emb-${ch}-${tone}${sfx}.webp`, true), loadTex(`tex/emb-${ch}-n${sfx}.webp`, false), loadTex(`tex/emb-${ch}-h${sfx}.webp`, false)]);
    return (texCache[k] = {map, nrm, hgt});
  }
  function threadMaterial(map, nrm, col, hgt) {
    return new THREE.MeshPhysicalMaterial({
      map, normalMap: nrm, displacementMap: hgt || null, displacementScale: hgt ? 0.0026 : 0, displacementBias: hgt ? 0.0004 : 0, normalScale: new THREE.Vector2(col === 'black' ? 2.1 : 1.6, col === 'black' ? 2.1 : 1.6), transparent: true, alphaTest: 0.35, depthWrite: false,
      roughness: col === 'black' ? 0.5 : 0.42, metalness: 0, sheen: 0.6, sheenRoughness: 0.35, sheenColor: new THREE.Color('#ffffff'),
      polygonOffset: true, polygonOffsetFactor: -6, side: THREE.FrontSide,
    });
  }
  async function placeDesign() {
    const {map, nrm, hgt} = await texSet(design, color);
    const w = BACK.width, h = w * ASPECT[design];
    const cy = BACK.top - h / 2;
    const p = surface(new THREE.Vector3(-1.5, cy, 0), new THREE.Vector3(1, 0, 0));
    const pos = new THREE.Vector3(p.x + 0.04, cy, 0);
    const size = new THREE.Vector3(w, h, 0.22); const geo = subdivide(new DecalGeometry(patch(pos, new THREE.Vector3(w, h, 0)), pos, new THREE.Euler(0, -Math.PI / 2, 0), size), 2);
    if (decals.back) { scene.remove(decals.back); decals.back.geometry.dispose(); decals.back.material.dispose(); }
    decals.back = new THREE.Mesh(geo, threadMaterial(map, nrm, color, hgt)); decals.back.receiveShadow = true; decals.back.castShadow = true; scene.add(decals.back);
  }
  async function placeLogo() {
    const tone = color === 'black' ? 'light' : 'dark';
    const [map, nrm] = await Promise.all([loadTex(`tex/logo-${tone}.webp`, true), loadTex('tex/logo-n.webp', false)]);
    const w = LOGO.width, h = w * 0.7684;
    const p = surface(new THREE.Vector3(1.5, LOGO.y, LOGO.z), new THREE.Vector3(-1, 0, 0));
    const lp = new THREE.Vector3(p.x - 0.03, LOGO.y, LOGO.z); const geo = new DecalGeometry(patch(lp, new THREE.Vector3(w, h, 0)), lp, new THREE.Euler(0, Math.PI / 2, 0), new THREE.Vector3(w, h, 0.16));
    if (decals.logo) { scene.remove(decals.logo); decals.logo.geometry.dispose(); decals.logo.material.dispose(); }
    decals.logo = new THREE.Mesh(geo, threadMaterial(map, nrm, color)); scene.add(decals.logo);
  }
  await Promise.all([placeDesign(), placeLogo()]);

  // حركة الكاميرا بين الزوايا
  let tween = null;
  function view(name, instant) {
    const v = (G.views && G.views[name]) || VIEWS[name]; if (!v) return; if (!instant) controls.autoRotate = false;   // الضبط الأولي لا يوقف الدوران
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
    if (!hiLoaded && camera.position.distanceTo(controls.target) < 1.05) { hiLoaded = true; sfx = ''; placeDesign(); }   // قرّب → الدقة العالية
  }
  requestAnimationFrame(frame);
  const ro = new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); });
  ro.observe(el);

  return {
    view,
    async setColor(c) { if (c === color) return; color = c; applyLight(c); cloth.color.set(FABRIC[c]); cloth.sheenColor.set(c === 'black' ? '#2c2c2c' : '#ffffff'); await Promise.all([placeDesign(), placeLogo()]); },
    async setDesign(ch) { if (ch === design) return; design = ch; await placeDesign(); },
    renderOnce() { controls.update(); renderer.render(scene, camera); },
    pause() { running = false; },
    resume() { if (!running) { running = true; requestAnimationFrame(frame); } },
    dispose() { running = false; ro.disconnect(); controls.dispose(); renderer.dispose(); pmrem.dispose(); el.removeChild(renderer.domElement); },
  };
}

// تحميل مسبق في الخلفية: المكتبة والنموذج والخامات الخفيفة، حتى يفتح العارض فوراً
const warmed = new Set();
export function preload(base, list) {
  for (const [item, design, color] of list) {
    const tone = color === 'black' ? 'light' : 'dark';
    const urls = [GARMENTS[item].model, 'tex/fleece-n.webp', `tex/emb-${design}-${tone}-m.webp`, `tex/emb-${design}-n-m.webp`, `tex/emb-${design}-h-m.webp`, `tex/logo-${tone}.webp`, 'tex/logo-n.webp'];
    for (const u of urls) if (!warmed.has(u)) { warmed.add(u); fetch(base + u).catch(() => {}); }
  }
}
