// 공장 설비 3D 모델(직접 만든 단순 도형 조합). 각 함수는 바닥 중심이 원점인 Group을 돌려준다.
// 길이 방향은 x(L), 폭은 z(D). 배치도에서 d > w면 factory3d가 90° 돌린다.
import * as THREE from 'three';
import * as TX from './textures.js?v=b4607783';

const M = {};
function mat(key, make) { return M[key] || (M[key] = make()); }
const std = (color, rough = 0.6, metal = 0.1, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });

export const MAT = {
  white: () => mat('white', () => std('#e8ecee', 0.45, 0.15)),
  dark: () => mat('dark', () => std('#2c3237', 0.55, 0.4)),
  steel: () => mat('steel', () => std('#8d969c', 0.35, 0.8)),
  blue: () => mat('blue', () => std('#1f5fa8', 0.45, 0.2)),
  teal: () => mat('teal', () => std('#2c6e75', 0.5, 0.25)),
  yellow: () => mat('yellow', () => std('#f2b705', 0.45, 0.15)),
  orange: () => mat('orange', () => std('#ef6c1a', 0.4, 0.2)),
  red: () => mat('red', () => std('#c8231c', 0.45, 0.15)),
  green: () => mat('green', () => std('#1f9d55', 0.5, 0.1)),
  black: () => mat('black', () => std('#141618', 0.8, 0.1)),
  rubber: () => mat('rubber', () => std('#1b1c1e', 0.9, 0)),
  wood: () => mat('wood', () => std('#b08455', 0.85, 0)),
  lightWood: () => mat('lightWood', () => std('#d4b58a', 0.7, 0)),
  card: () => mat('card', () => std('#b98a55', 0.9, 0)),
  card2: () => mat('card2', () => std('#a67a48', 0.9, 0)),
  wrap: () => mat('wrap', () => std('#e9eef2', 0.3, 0, { transparent: true, opacity: 0.55 })),
  glass: () => mat('glass', () => std('#9fc9e0', 0.05, 0.1, { transparent: true, opacity: 0.35 })),
  rackBlue: () => mat('rackBlue', () => std('#1d4f9b', 0.5, 0.35)),
  rackOrange: () => mat('rackOrange', () => std('#e8621c', 0.5, 0.25)),
  deck: () => mat('deck', () => std('#9aa2a8', 0.5, 0.6)),
  chair: () => mat('chair', () => std('#2b3a55', 0.8, 0)),
  lampG: () => mat('lampG', () => new THREE.MeshStandardMaterial({ color: '#0f3', emissive: '#22ff66', emissiveIntensity: 2.2 })),
  lampY: () => mat('lampY', () => new THREE.MeshStandardMaterial({ color: '#550', emissive: '#ffcc00', emissiveIntensity: 0.25 })),
  lampR: () => mat('lampR', () => new THREE.MeshStandardMaterial({ color: '#500', emissive: '#ff2200', emissiveIntensity: 0.25 })),
  screenCnc: () => mat('screenCnc', () => new THREE.MeshBasicMaterial({ map: TX.screenTexture('cnc') })),
  screenPc: () => mat('screenPc', () => new THREE.MeshBasicMaterial({ map: TX.screenTexture('pc') })),
  stripe: () => mat('stripe', () => std('#ffffff', 0.6, 0, { map: TX.stripeTexture() })),
  fence: () => mat('fence', () => new THREE.MeshStandardMaterial({ color: '#f2c230', map: TX.fenceTexture(), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, metalness: 0.4, roughness: 0.5 })),
  locker: () => mat('locker', () => std('#ffffff', 0.5, 0.3, { map: TX.lockerTexture() })),
  drawer: () => mat('drawer', () => std('#ffffff', 0.45, 0.3, { map: TX.drawerTexture() })),
  hazard: () => mat('hazard', () => new THREE.MeshStandardMaterial({ map: TX.hazardDiamond(), transparent: true, alphaTest: 0.2, side: THREE.DoubleSide })),
  drumBlue: () => mat('drumBlue', () => std('#1d5fb3', 0.4, 0.5)),
  drumYellow: () => mat('drumYellow', () => std('#e9b200', 0.4, 0.4)),
};

const geoCache = {};
const boxGeo = (w, h, d) => {
  const k = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}`;
  return geoCache[k] || (geoCache[k] = new THREE.BoxGeometry(w, h, d));
};
/** 상자: 크기 w×h×d, 중심 (x,y,z) */
export function box(parent, w, h, d, material, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(boxGeo(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = shadow; m.receiveShadow = true;
  parent.add(m);
  return m;
}
export function cyl(parent, rt, rb, h, material, x = 0, y = 0, z = 0, seg = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
function plane(parent, w, h, material, x, y, z, ry = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  m.position.set(x, y, z); m.rotation.y = ry;
  parent.add(m);
  return m;
}

// 경광등(스택 램프): 알람 때 빨강 깜빡임
function stackLight(g, x, y, z, anim) {
  cyl(g, 0.025, 0.025, 0.35, MAT.steel(), x, y + 0.17, z, 8);
  const r = cyl(g, 0.06, 0.06, 0.1, MAT.lampR().clone(), x, y + 0.4, z, 12);
  const yl = cyl(g, 0.06, 0.06, 0.1, MAT.lampY(), x, y + 0.5, z, 12);
  const gr = cyl(g, 0.06, 0.06, 0.1, MAT.lampG().clone(), x, y + 0.6, z, 12);
  cyl(g, 0.065, 0.065, 0.03, MAT.dark(), x, y + 0.665, z, 12);
  anim.push({ kind: 'stack', red: r, green: gr });
}

export function cnc(L, D, anim) {
  const g = new THREE.Group();
  box(g, L, 0.22, D, MAT.dark(), 0, 0.11, 0);
  box(g, L * 0.96, 1.95, D * 0.88, MAT.white(), 0, 1.2, -D * 0.02);
  box(g, L * 0.97, 0.16, D * 0.89, MAT.blue(), 0, 2.1, -D * 0.02);
  box(g, L * 0.97, 0.08, D * 0.89, MAT.blue(), 0, 0.3, -D * 0.02);
  // 앞 문 + 창
  box(g, L * 0.5, 1.2, 0.05, MAT.white(), -L * 0.12, 1.25, D * 0.43);
  box(g, L * 0.36, 0.7, 0.03, MAT.glass(), -L * 0.12, 1.35, D * 0.46);
  box(g, 0.04, 0.5, 0.06, MAT.steel(), -L * 0.12 + L * 0.2, 1.2, D * 0.47); // 손잡이
  // 조작반
  const arm = box(g, 0.1, 0.1, 0.35, MAT.dark(), L * 0.4, 1.55, D * 0.5);
  arm.castShadow = false;
  box(g, 0.55, 0.75, 0.14, MAT.dark(), L * 0.4, 1.5, D * 0.66);
  plane(g, 0.42, 0.3, MAT.screenCnc(), L * 0.4, 1.66, D * 0.735);
  for (let k = 0; k < 4; k++) box(g, 0.06, 0.04, 0.02, k === 3 ? MAT.red() : MAT.green(), L * 0.4 - 0.15 + k * 0.1, 1.3, D * 0.735, false);
  // 측면 칩 컨베이어
  box(g, 0.45, 0.9, D * 0.5, MAT.teal(), -L * 0.5 + 0.1, 0.55, -D * 0.1);
  stackLight(g, L * 0.38, 2.18, -D * 0.3, anim);
  return g;
}

export function press(L, D, anim) {
  const g = new THREE.Group();
  const paint = MAT.teal();
  box(g, L, 0.45, D, MAT.dark(), 0, 0.22, 0);
  box(g, L * 0.95, 0.35, D * 0.8, paint, 0, 0.62, 0);
  for (const s of [-1, 1]) {
    box(g, 0.5, 3.0, D * 0.78, paint, s * (L / 2 - 0.3), 2.0, 0);
    box(g, 0.08, 3.0, 0.08, MAT.yellow(), s * (L / 2 - 0.62), 2.0, D * 0.42); // 안전 광커튼 기둥
  }
  box(g, L * 0.98, 0.9, D * 0.86, paint, 0, 3.85, 0);
  box(g, L * 0.98, 0.08, D * 0.87, MAT.yellow(), 0, 3.42, 0);
  const fw = cyl(g, 0.62, 0.62, 0.25, MAT.dark(), L / 2 - 0.05, 3.85, -D * 0.1, 24);
  fw.rotation.z = Math.PI / 2;
  box(g, L - 1.2, 0.3, D * 0.6, MAT.steel(), 0, 0.95, 0); // 볼스터
  const ram = box(g, L - 1.25, 0.55, D * 0.55, MAT.steel(), 0, 2.6, 0);
  ram.userData.keep = true; fw.userData.keep = true;
  anim.push({ kind: 'press', mesh: ram, base: 2.6, phase: Math.random() * 6, fly: fw });
  box(g, 0.5, 1.2, 0.35, MAT.white(), L / 2 + 0.05, 1.1, D * 0.55); // 조작반
  box(g, 0.06, 0.06, 0.02, MAT.red(), L / 2 + 0.05, 1.5, D * 0.73, false);
  stackLight(g, -L / 2 + 0.35, 4.3, D * 0.35, anim);
  return g;
}

export function conveyor(L, D, anim) {
  const g = new THREE.Group();
  const h = 0.9;
  for (let x = -L / 2 + 0.3; x <= L / 2 - 0.2; x += 2.4) {
    for (const s of [-1, 1]) box(g, 0.08, h - 0.05, 0.08, MAT.steel(), x, (h - 0.05) / 2, s * (D / 2 - 0.08), false);
    box(g, 0.06, 0.06, D - 0.1, MAT.steel(), x, 0.25, 0, false);
  }
  for (const s of [-1, 1]) {
    box(g, L, 0.14, 0.06, MAT.yellow(), 0, h, s * (D / 2 - 0.03));
  }
  box(g, L, 0.05, D - 0.12, MAT.rubber(), 0, h - 0.02, 0);
  // 끝 롤러
  for (const s of [-1, 1]) {
    const r = cyl(g, 0.09, 0.09, D - 0.12, MAT.steel(), s * L / 2, h - 0.04, 0, 12);
    r.rotation.x = Math.PI / 2;
  }
  box(g, 0.5, 0.45, 0.4, MAT.blue(), L / 2 - 0.4, 0.45, D / 2 + 0.2); // 모터
  // 움직이는 상자
  const n = Math.max(2, Math.floor(L / 2.2));
  const im = new THREE.InstancedMesh(boxGeo(0.55, 0.38, 0.5), MAT.card(), n);
  im.castShadow = true;
  g.add(im);
  const dummy = new THREE.Object3D();
  const items = [];
  for (let k = 0; k < n; k++) items.push({ x: -L / 2 + (k / n) * L, rot: (Math.random() - 0.5) * 0.3, z: (Math.random() - 0.5) * (D - 0.8) });
  anim.push({
    kind: 'conveyor', update(dt, running) {
      for (let k = 0; k < n; k++) {
        const it = items[k];
        if (running) it.x += dt * 0.6;
        if (it.x > L / 2 - 0.3) it.x = -L / 2 + 0.3;
        dummy.position.set(it.x, h + 0.2, it.z);
        dummy.rotation.set(0, it.rot, 0);
        dummy.updateMatrix();
        im.setMatrixAt(k, dummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
    },
  });
  anim[anim.length - 1].update(0, false);
  return g;
}

export function robot(L, D, anim) {
  const g = new THREE.Group();
  // 안전 울타리
  const H = 1.9;
  const posts = [[-L / 2, -D / 2], [L / 2, -D / 2], [L / 2, D / 2], [-L / 2, D / 2]];
  for (const [x, z] of posts) box(g, 0.07, H, 0.07, MAT.yellow(), x * 0.97, H / 2, z * 0.97, false);
  const f1 = plane(g, L * 0.97, H - 0.15, MAT.fence(), 0, H / 2 + 0.07, -D / 2 * 0.97);
  const f2 = plane(g, L * 0.97, H - 0.15, MAT.fence(), 0, H / 2 + 0.07, D / 2 * 0.97);
  const f3 = plane(g, D * 0.97, H - 0.15, MAT.fence(), -L / 2 * 0.97, H / 2 + 0.07, 0, Math.PI / 2);
  const f4 = plane(g, D * 0.6, H - 0.15, MAT.fence(), L / 2 * 0.97, H / 2 + 0.07, -D * 0.18, Math.PI / 2);
  [f1, f2, f3, f4].forEach((f) => { f.material = MAT.fence(); });
  // 작업대
  box(g, 0.8, 0.8, 0.6, MAT.dark(), L * 0.22, 0.4, D * 0.2);
  box(g, 0.5, 0.12, 0.4, MAT.steel(), L * 0.22, 0.86, D * 0.2);
  // 로봇
  cyl(g, 0.32, 0.38, 0.35, MAT.dark(), -L * 0.1, 0.17, -D * 0.05, 20);
  const turret = new THREE.Group(); turret.position.set(-L * 0.1, 0.35, -D * 0.05); g.add(turret);
  turret.userData.keep = true;
  cyl(turret, 0.28, 0.3, 0.3, MAT.orange(), 0, 0.15, 0, 20);
  const shoulder = new THREE.Group(); shoulder.position.set(0, 0.42, 0); turret.add(shoulder);
  box(shoulder, 0.24, 0.24, 0.34, MAT.orange(), 0, 0, 0);
  const upper = box(shoulder, 0.2, 1.0, 0.2, MAT.orange(), 0, 0.5, 0);
  upper.castShadow = true;
  const elbow = new THREE.Group(); elbow.position.set(0, 1.0, 0); shoulder.add(elbow);
  cyl(elbow, 0.13, 0.13, 0.3, MAT.dark(), 0, 0, 0, 16).rotation.x = Math.PI / 2;
  box(elbow, 0.85, 0.16, 0.16, MAT.orange(), 0.42, 0, 0);
  const wrist = new THREE.Group(); wrist.position.set(0.86, 0, 0); elbow.add(wrist);
  cyl(wrist, 0.07, 0.07, 0.16, MAT.dark(), 0, 0, 0, 12).rotation.z = Math.PI / 2;
  box(wrist, 0.05, 0.22, 0.05, MAT.steel(), 0.1, -0.1, 0.05);
  box(wrist, 0.05, 0.22, 0.05, MAT.steel(), 0.1, -0.1, -0.05);
  const spark = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: '#cfeeff', transparent: true, opacity: 0, toneMapped: false }));
  spark.position.set(0.12, -0.25, 0); wrist.add(spark);
  anim.push({ kind: 'robot', turret, shoulder, elbow, spark, phase: Math.random() * 10 });
  stackLight(g, -L / 2 * 0.97, H, -D / 2 * 0.97, anim);
  return g;
}

export function rack(L, D) {
  const g = new THREE.Group();
  const H = 5.2, levels = [0.12, 1.65, 3.15, 4.6];
  const bays = Math.max(1, Math.round(L / 2.7));
  const bay = L / bays;
  const depths = D > 1.8 ? [-D / 4, D / 4] : [0];
  const dd = D / depths.length;
  for (const dz of depths) {
    for (let b = 0; b <= bays; b++) {
      for (const s of [-1, 1]) box(g, 0.08, H, 0.08, MAT.rackBlue(), -L / 2 + b * bay, H / 2, dz + s * (dd / 2 - 0.05), false);
    }
    for (const y of levels.slice(1)) {
      for (const s of [-1, 1]) box(g, L, 0.12, 0.05, MAT.rackOrange(), 0, y, dz + s * (dd / 2 - 0.05), false);
      box(g, L, 0.02, dd - 0.1, MAT.deck(), 0, y + 0.05, dz, false);
    }
  }
  // 팔레트·상자(인스턴스)
  const slots = [];
  for (const dz of depths) for (let b = 0; b < bays; b++) for (const y of levels) for (const k of [0, 1]) {
    if (Math.random() < 0.18) continue;
    slots.push([-L / 2 + b * bay + bay * (k ? 0.73 : 0.27), y, dz]);
  }
  const pal = new THREE.InstancedMesh(boxGeo(1.1, 0.14, Math.min(1.0, dd - 0.15)), MAT.wood(), slots.length);
  const bx = new THREE.InstancedMesh(boxGeo(1.0, 1, Math.min(0.9, dd - 0.2)), MAT.card(), slots.length);
  const wr = new THREE.InstancedMesh(boxGeo(1.04, 1, Math.min(0.94, dd - 0.16)), MAT.wrap(), slots.length);
  const o = new THREE.Object3D();
  slots.forEach(([x, y, z], i) => {
    o.position.set(x, y + 0.12, z); o.scale.set(1, 1, 1); o.rotation.set(0, 0, 0); o.updateMatrix(); pal.setMatrixAt(i, o.matrix);
    const h = 0.6 + Math.random() * 0.65;
    o.position.set(x, y + 0.19 + h / 2, z); o.scale.set(1, h, 1); o.updateMatrix(); bx.setMatrixAt(i, o.matrix);
    o.scale.set(1, h + 0.02, 1); o.updateMatrix(); wr.setMatrixAt(i, o.matrix);
  });
  for (const im of [pal, bx]) { im.castShadow = true; im.receiveShadow = true; g.add(im); }
  g.add(wr);
  return g;
}

export function palletStack(L, D) {
  const g = new THREE.Group();
  box(g, L * 0.95, 0.14, D * 0.95, MAT.wood(), 0, 0.07, 0);
  const h = 0.9 + Math.random() * 0.6;
  const n = 2;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    for (let k = 0; k < Math.floor(h / 0.4); k++) {
      box(g, L * 0.43, 0.38, D * 0.43, (i + j + k) % 2 ? MAT.card() : MAT.card2(), (i - 0.5) * L * 0.46, 0.34 + k * 0.4, (j - 0.5) * D * 0.46);
    }
  }
  box(g, L * 0.96, Math.floor(h / 0.4) * 0.4 + 0.04, D * 0.96, MAT.wrap(), 0, 0.14 + (Math.floor(h / 0.4) * 0.4) / 2, 0, false);
  return g;
}

export function forklift(L, D, anim) {
  const g = new THREE.Group();
  // L = 길이(앞쪽 +x)
  const len = Math.min(L, 3.2), wid = Math.min(D, 1.25);
  box(g, len * 0.62, 0.75, wid, MAT.yellow(), -len * 0.08, 0.65, 0);
  box(g, len * 0.22, 0.85, wid * 0.98, MAT.dark(), -len * 0.36, 0.72, 0); // 카운터웨이트
  box(g, 0.45, 0.12, 0.45, MAT.black(), -len * 0.12, 1.1, 0); // 시트
  box(g, 0.45, 0.5, 0.1, MAT.black(), -len * 0.22, 1.35, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.06, 1.3, 0.06, MAT.dark(), -len * 0.05 + sx * 0.5, 1.65, sz * (wid / 2 - 0.08), false);
  box(g, 1.1, 0.06, wid - 0.1, MAT.dark(), -len * 0.05, 2.3, 0);
  // 마스트·포크
  for (const sz of [-1, 1]) box(g, 0.1, 2.5, 0.1, MAT.steel(), len * 0.25, 1.25, sz * 0.3);
  box(g, 0.08, 0.5, 0.8, MAT.dark(), len * 0.29, 0.4, 0);
  for (const sz of [-1, 1]) box(g, 1.05, 0.05, 0.12, MAT.steel(), len * 0.29 + 0.55, 0.12, sz * 0.25);
  // 바퀴
  for (const sx of [len * 0.18, -len * 0.3]) for (const sz of [-1, 1]) {
    const w = cyl(g, 0.28, 0.28, 0.22, MAT.rubber(), sx, 0.28, sz * (wid / 2 - 0.05), 18);
    w.rotation.x = Math.PI / 2;
  }
  const beacon = cyl(g, 0.07, 0.07, 0.12, new THREE.MeshStandardMaterial({ color: '#f80', emissive: '#ff8800', emissiveIntensity: 1.5 }), -len * 0.3, 2.4, 0, 12);
  anim.push({ kind: 'beacon', mesh: beacon });
  return g;
}

export function desk(L, D) {
  const g = new THREE.Group();
  box(g, L, 0.04, D, MAT.lightWood(), 0, 0.74, 0);
  for (const sx of [-1, 1]) box(g, 0.05, 0.72, D * 0.9, MAT.dark(), sx * (L / 2 - 0.05), 0.36, 0, false);
  box(g, L - 0.1, 0.4, 0.02, MAT.dark(), 0, 0.5, -D / 2 + 0.03, false);
  box(g, 0.56, 0.34, 0.03, MAT.black(), 0, 1.0, -D * 0.25);
  plane(g, 0.52, 0.3, MAT.screenPc(), 0, 1.0, -D * 0.25 + 0.016);
  box(g, 0.06, 0.18, 0.06, MAT.black(), 0, 0.84, -D * 0.28, false);
  box(g, 0.42, 0.02, 0.14, MAT.black(), 0, 0.77, D * 0.05, false);
  // 의자
  box(g, 0.48, 0.08, 0.46, MAT.chair(), 0, 0.48, D / 2 + 0.3);
  box(g, 0.46, 0.5, 0.06, MAT.chair(), 0, 0.78, D / 2 + 0.52);
  cyl(g, 0.03, 0.03, 0.42, MAT.steel(), 0, 0.23, D / 2 + 0.3, 8);
  return g;
}

export function table(L, D) {
  const g = new THREE.Group();
  box(g, L, 0.05, D, MAT.lightWood(), 0, 0.74, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.06, 0.72, 0.06, MAT.dark(), sx * (L / 2 - 0.15), 0.36, sz * (D / 2 - 0.15), false);
  const n = Math.max(2, Math.floor(L / 0.9));
  for (let k = 0; k < n; k++) for (const sz of [-1, 1]) {
    const x = -L / 2 + (k + 0.5) * (L / n);
    box(g, 0.45, 0.07, 0.45, MAT.chair(), x, 0.47, sz * (D / 2 + 0.3));
    box(g, 0.45, 0.45, 0.06, MAT.chair(), x, 0.73, sz * (D / 2 + 0.52));
  }
  return g;
}

export function locker(L, D) {
  const g = new THREE.Group();
  const b = box(g, L, 1.9, D, MAT.white(), 0, 0.95, 0);
  b.material = [MAT.steel(), MAT.steel(), MAT.white(), MAT.white(), MAT.locker(), MAT.locker()];
  return g;
}

export function workbench(L, D) {
  const g = new THREE.Group();
  box(g, L, 0.06, D, MAT.dark(), 0, 0.9, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.06, 0.88, 0.06, MAT.steel(), sx * (L / 2 - 0.08), 0.44, sz * (D / 2 - 0.08), false);
  box(g, L - 0.15, 0.03, D - 0.15, MAT.steel(), 0, 0.2, 0, false);
  box(g, L, 1.0, 0.04, new THREE.MeshStandardMaterial({ color: '#c9b48a', roughness: 0.9 }), 0, 1.45, -D / 2 + 0.02);
  const toolColors = [MAT.red(), MAT.blue(), MAT.yellow(), MAT.dark()];
  for (let k = 0; k < Math.floor(L / 0.3); k++) box(g, 0.05, 0.2 + Math.random() * 0.2, 0.03, toolColors[k % 4], -L / 2 + 0.2 + k * 0.3, 1.45 + (Math.random() - 0.5) * 0.4, -D / 2 + 0.06, false);
  box(g, 0.2, 0.15, 0.25, MAT.blue(), L / 2 - 0.3, 1.0, 0.1);
  box(g, 0.4, 0.25, 0.3, MAT.card(), -L / 4, 1.05, 0.05);
  return g;
}

export function cabinet(L, D) {
  const g = new THREE.Group();
  const b = box(g, L, 1.1, D, MAT.red(), 0, 0.55, 0);
  b.material = [MAT.red(), MAT.red(), MAT.dark(), MAT.red(), MAT.drawer(), MAT.drawer()];
  return g;
}

export function drums(L, D) {
  const g = new THREE.Group();
  box(g, L, 0.3, D, MAT.yellow(), 0, 0.15, 0); // 방유 팔레트
  box(g, L * 0.96, 0.02, D * 0.96, MAT.dark(), 0, 0.31, 0, false);
  const r = 0.29;
  const nx = Math.max(1, Math.floor(L / 0.65)), nz = Math.max(1, Math.floor(D / 0.65));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const m = (i + j) % 3 === 0 ? MAT.drumYellow() : MAT.drumBlue();
    const x = -L / 2 + (i + 0.5) * (L / nx), z = -D / 2 + (j + 0.5) * (D / nz);
    cyl(g, r, r, 0.88, m, x, 0.76, z, 18);
    for (const y of [0.5, 1.0]) cyl(g, r + 0.01, r + 0.01, 0.03, MAT.dark(), x, y, z, 18);
  }
  const s = plane(g, 0.5, 0.5, MAT.hazard(), 0, 1.75, D / 2 + 0.05);
  box(g, 0.05, 1.5, 0.05, MAT.steel(), 0, 0.75, D / 2 + 0.1, false);
  s.position.y = 1.75;
  return g;
}

export function tank(L, D) {
  const g = new THREE.Group();
  const r = Math.min(L, D) * 0.4;
  // 방유턱
  for (const [w, d, x, z] of [[L, 0.15, 0, -D / 2], [L, 0.15, 0, D / 2], [0.15, D, -L / 2, 0], [0.15, D, L / 2, 0]]) box(g, w, 0.4, d, MAT.white(), x, 0.2, z, false);
  for (const a of [0, 1, 2, 3]) box(g, 0.1, 0.6, 0.1, MAT.steel(), Math.cos(a * Math.PI / 2 + 0.78) * r * 0.8, 0.3, Math.sin(a * Math.PI / 2 + 0.78) * r * 0.8, false);
  cyl(g, r, r, 2.8, MAT.steel(), 0, 2.0, 0, 28);
  const top = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), MAT.steel());
  top.position.y = 3.4; top.castShadow = true; g.add(top);
  for (let y = 0.8; y < 3.4; y += 0.3) box(g, 0.4, 0.03, 0.03, MAT.yellow(), 0, y, r + 0.12, false);
  for (const sx of [-1, 1]) box(g, 0.03, 2.8, 0.03, MAT.yellow(), sx * 0.2, 2.0, r + 0.12, false);
  const s = plane(g, 0.6, 0.6, MAT.hazard(), 0, 2.2, r + 0.02);
  s.position.z = r + 0.01;
  return g;
}

export function elevator(L, D, anim, label) {
  const g = new THREE.Group();
  const H = 4.2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.15, H, 0.15, MAT.dark(), sx * (L / 2 - 0.08), H / 2, sz * (D / 2 - 0.08));
  for (const [w, d, x, z, ry] of [[L, 0.05, 0, D / 2, 0], [D, 0.05, -L / 2, 0, Math.PI / 2], [D, 0.05, L / 2, 0, Math.PI / 2]]) {
    const f = plane(g, w - 0.2, H - 0.3, MAT.fence(), x, H / 2, z, ry);
    f.material = MAT.fence();
  }
  box(g, L, 0.12, D, MAT.dark(), 0, H, 0);
  // 앞(북쪽, -z) 문
  box(g, L * 0.42, 2.4, 0.06, MAT.steel(), -L * 0.21, 1.2, -D / 2);
  box(g, L * 0.42, 2.4, 0.06, MAT.steel(), L * 0.21, 1.2, -D / 2);
  box(g, L * 0.95, 0.4, 0.08, MAT.yellow(), 0, 2.6, -D / 2);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.5), new THREE.MeshBasicMaterial({ map: TX.labelTexture(['화재 시 사용 금지', 'NO USE IN FIRE'], { bg: '#c0392b', w: 512, h: 140 }) }));
  sign.position.set(0, 3.1, -D / 2 - 0.06); sign.rotation.y = Math.PI;
  g.add(sign);
  return g;
}

export function column(L, D, H) {
  const g = new THREE.Group();
  const s = Math.max(L, D);
  box(g, s, H, 0.04, MAT.steel(), 0, H / 2, -s / 2 + 0.02);
  box(g, s, H, 0.04, MAT.steel(), 0, H / 2, s / 2 - 0.02);
  box(g, 0.04, H, s, MAT.steel(), 0, H / 2, 0);
  const guard = box(g, s + 0.12, 1.2, s + 0.12, MAT.stripe(), 0, 0.6, 0);
  guard.castShadow = false;
  return g;
}

// ---------- 안전 설비 ----------
export function extinguisher(labelTex) {
  const g = new THREE.Group();
  box(g, 0.34, 0.04, 0.3, MAT.dark(), 0, 0.02, 0, false);
  cyl(g, 0.09, 0.09, 0.48, MAT.red(), 0, 0.3, 0, 14);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), MAT.red());
  dome.position.y = 0.54; g.add(dome);
  box(g, 0.05, 0.08, 0.05, MAT.black(), 0, 0.62, 0, false);
  box(g, 0.14, 0.02, 0.03, MAT.black(), 0.05, 0.66, 0, false);
  box(g, 0.03, 0.3, 0.03, MAT.black(), 0.1, 0.45, 0.03, false);
  // 표지
  box(g, 0.04, 1.9, 0.04, MAT.steel(), -0.18, 0.95, 0, false);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.25), new THREE.MeshBasicMaterial({ map: labelTex, side: THREE.DoubleSide }));
  s.position.set(-0.18, 1.85, 0.03); g.add(s);
  return g;
}
export function hydrant(labelTex) {
  const g = new THREE.Group();
  const b = box(g, 0.8, 1.2, 0.26, MAT.red(), 0, 1.0, 0);
  b.castShadow = true;
  const s = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.24), new THREE.MeshBasicMaterial({ map: labelTex, side: THREE.DoubleSide }));
  s.position.set(0, 1.3, 0.135); g.add(s);
  const s2 = s.clone(); s2.position.z = -0.135; s2.rotation.y = Math.PI; g.add(s2);
  box(g, 0.6, 0.5, 0.02, MAT.glass(), 0, 0.85, 0.14, false);
  return g;
}
export function alarm(anim) {
  const g = new THREE.Group();
  box(g, 0.05, 1.5, 0.05, MAT.steel(), 0, 0.75, 0, false);
  box(g, 0.24, 0.3, 0.12, MAT.red(), 0, 1.45, 0.05);
  box(g, 0.1, 0.1, 0.02, MAT.white(), 0, 1.42, 0.12, false);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), MAT.lampR().clone());
  lamp.position.set(0, 1.68, 0.05); g.add(lamp);
  anim.push({ kind: 'alarmLamp', mesh: lamp });
  return g;
}

/** 작업자(대피 시뮬레이션용) */
export function worker(vestColor = '#ff7a1a') {
  const g = new THREE.Group();
  const skin = mat('skin', () => std('#e2b48f', 0.8, 0));
  const pants = mat('pants', () => std('#2b3440', 0.8, 0));
  const vest = new THREE.MeshStandardMaterial({ color: vestColor, roughness: 0.6, emissive: vestColor, emissiveIntensity: 0.15 });
  const legL = new THREE.Group(); legL.position.set(0, 0.85, -0.1); g.add(legL);
  const legR = new THREE.Group(); legR.position.set(0, 0.85, 0.1); g.add(legR);
  box(legL, 0.14, 0.82, 0.14, pants, 0, -0.41, 0);
  box(legR, 0.14, 0.82, 0.14, pants, 0, -0.41, 0);
  box(legL, 0.22, 0.08, 0.14, MAT.black(), 0.04, -0.82, 0, false);
  box(legR, 0.22, 0.08, 0.14, MAT.black(), 0.04, -0.82, 0, false);
  box(g, 0.26, 0.62, 0.42, vest, 0, 1.17, 0);
  box(g, 0.27, 0.05, 0.43, mat('refl', () => new THREE.MeshStandardMaterial({ color: '#ddd', emissive: '#bbb', emissiveIntensity: 0.4 })), 0, 1.05, 0, false);
  const armL = new THREE.Group(); armL.position.set(0, 1.42, -0.27); g.add(armL);
  const armR = new THREE.Group(); armR.position.set(0, 1.42, 0.27); g.add(armR);
  box(armL, 0.11, 0.6, 0.11, vest, 0, -0.3, 0);
  box(armR, 0.11, 0.6, 0.11, vest, 0, -0.3, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), skin);
  head.position.y = 1.65; head.castShadow = true; g.add(head);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), MAT.yellow());
  helmet.position.y = 1.68; helmet.castShadow = true; g.add(helmet);
  box(g, 0.06, 0.02, 0.3, MAT.yellow(), 0.15, 1.69, 0, false);
  // 오른손 휴대폰(QR 찍을 때·안내 볼 때만 보임). 팔을 들어도 휴대폰은 세워 들도록 팔 회전의 반대로 돌린다
  const phone = new THREE.Group(); phone.position.set(0.04, -0.6, 0); phone.visible = false; armR.add(phone);
  box(phone, 0.016, 0.16, 0.08, MAT.black(), 0, 0, 0, false);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.14), new THREE.MeshBasicMaterial({ color: '#7fe3ff', toneMapped: false }));
  scr.position.x = -0.009; scr.rotation.y = -Math.PI / 2; phone.add(scr);
  g.userData = { legL, legR, armL, armR, phone };
  return g;
}
