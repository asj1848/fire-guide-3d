// Three.js 화면 준비: 렌더러, 카메라, 조명, 빛 번짐(bloom), 마우스로 바닥 좌표 찾기, 카메라 이동
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function createViewer(container, { quality = 'auto' } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  // 'auto': 내장 그래픽(인텔 등)·휴대폰이면 가벼운 모드
  if (quality === 'auto') {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    const weak = /intel|swiftshader|llvmpipe|mali|adreno|powervr|apple gpu/i.test(name) || /Android|iPhone|iPad/i.test(navigator.userAgent);
    quality = weak ? 'low' : 'high';
  }
  const high = quality === 'high';
  let maxPR = Math.min(window.devicePixelRatio, high ? 1.75 : 1);
  let pr = maxPR;
  renderer.setPixelRatio(pr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = high;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const sky = new THREE.Color('#9cb8cf');
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 90, 230);
  const pmrem = new THREE.PMREMGenerator(renderer);
  if (high) {
    scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
    scene.environmentIntensity = 0.45;
  }

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 600);
  camera.position.set(38, 46, 58);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.minDistance = 4;
  controls.maxDistance = 170;
  controls.target.set(0, 0, 0);

  // 조명
  const hemi = new THREE.HemisphereLight('#e9f2ff', '#5b5446', 1.3);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff3df', 2.4);
  sun.position.set(-40, 70, 30);
  sun.castShadow = high;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -60; sc.right = 60; sc.top = 50; sc.bottom = -50; sc.near = 10; sc.far = 200;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#cfe2ff', 0.5);
  fill.position.set(40, 30, -40);
  scene.add(fill);
  const alarmLight = new THREE.AmbientLight('#ff2a00', 0);
  scene.add(alarmLight);

  let composer = null, bloom = null;
  if (high) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.5, 0.82);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  function resize() {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    composer?.setSize(w, h);
  }
  new ResizeObserver(resize).observe(container);
  resize();

  // 카메라 부드럽게 이동
  let fly = null;
  function flyTo(pos, target, sec = 1.2) {
    fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: new THREE.Vector3(...pos), t1: new THREE.Vector3(...target), k: 0, sec };
  }
  // 따라가기(작업자 뒤)
  let follow = null;
  function setFollow(obj, mode = 'third') { follow = obj ? { obj, mode } : null; controls.enabled = !obj && !director; }
  // 연출(시연): 매 프레임 카메라를 직접 움직이는 함수. 켜져 있는 동안 마우스 조작·flyTo·따라가기는 쉰다
  let director = null;
  function setDirector(fn) { director = fn; fly = null; controls.enabled = !fn && !follow; }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  /** 화면 좌표 → 바닥(y=0) 세계 좌표 */
  function floorAt(clientX, clientY) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const t = -raycaster.ray.origin.y / raycaster.ray.direction.y;
    if (!(t > 0)) return null;
    return raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, t);
  }
  function pick(clientX, clientY, objects) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return raycaster.intersectObjects(objects, true)[0] || null;
  }

  const clock = new THREE.Clock();
  const hooks = [];
  let alarmLevel = 0, alarmOn = false;
  // 화면이 버벅이면 해상도를 자동으로 낮춘다(1초마다 확인)
  let fpsN = 0, fpsT = 0;
  function frame() {
    const raw = clock.getDelta();
    const dt = Math.min(0.05, raw);
    fpsN++; fpsT += raw;
    if (fpsT > 1) {
      const fps = fpsN / fpsT;
      fpsN = 0; fpsT = 0;
      const throttled = fps < 8 || document.hidden; // 창이 가려져 느려진 것은 무시
      const next = throttled ? pr : fps < 26 ? Math.max(0.6, pr - 0.15) : fps > 50 ? Math.min(maxPR, pr + 0.1) : pr;
      if (Math.abs(next - pr) > 0.01) { pr = next; renderer.setPixelRatio(pr); resize(); }
      api.fps = Math.round(fps);
    }
    const t = clock.elapsedTime;
    if (fly && !director) {
      fly.k = Math.min(1, fly.k + dt / fly.sec);
      const e = fly.k < 0.5 ? 4 * fly.k ** 3 : 1 - (-2 * fly.k + 2) ** 3 / 2;
      camera.position.lerpVectors(fly.p0, fly.p1, e);
      controls.target.lerpVectors(fly.t0, fly.t1, e);
      if (fly.k >= 1) fly = null;
    }
    if (director) director(dt, t);
    else if (follow) {
      const o = follow.obj.mesh || follow.obj;
      const p = new THREE.Vector3();
      o.getWorldPosition(p);
      const dir = new THREE.Vector3(1, 0, 0).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion()));
      const want = follow.mode === 'first'
        ? p.clone().add(new THREE.Vector3(0, 1.65, 0)).addScaledVector(dir, 0.3)
        : p.clone().add(new THREE.Vector3(0, 4.2, 0)).addScaledVector(dir, -5.5);
      const look = follow.mode === 'first' ? p.clone().add(new THREE.Vector3(0, 1.5, 0)).addScaledVector(dir, 4) : p.clone().add(new THREE.Vector3(0, 1, 0)).addScaledVector(dir, 3);
      camera.position.lerp(want, Math.min(1, dt * 4));
      controls.target.lerp(look, Math.min(1, dt * 5));
      camera.lookAt(controls.target);
    } else controls.update();
    alarmLevel += ((alarmOn ? 1 : 0) - alarmLevel) * Math.min(1, dt * 2);
    alarmLight.intensity = alarmLevel * (0.35 + Math.sin(t * 5) * 0.15);
    hemi.intensity = 1.3 - alarmLevel * 0.55;
    sun.intensity = 2.4 - alarmLevel * 1.2;
    for (const h of hooks) h(dt, t);
    if (composer) composer.render(); else renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  const api = {
    quality, fps: 0,
    renderer, scene, camera, controls, flyTo, setFollow, setDirector, floorAt, pick,
    onFrame(fn) { hooks.push(fn); },
    setAlarm(on) { alarmOn = on; },
    setBloom(v) { if (bloom) bloom.strength = v; },
    get following() { return follow; },
    get directing() { return !!director; },
  };
  return api;
}
