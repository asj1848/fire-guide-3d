// 배치도(layout) → 3D 공장 전체를 자동으로 만든다.
// 루트 그룹을 (-W/2, 0, -D/2)로 옮겨서, 안쪽은 배치도 좌표(x, z)를 그대로 쓴다.
import * as THREE from 'three';
import * as TX from './textures.js?v=b4607783';
import * as MD from './models.js?v=b4607783';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const YARD = 16;

export function buildFactory(layout, { quality = 'high', qrUrl = (id) => id } = {}) {
  const root = new THREE.Group();
  root.position.set(-layout.width / 2, 0, -layout.depth / 2);
  const anim = [];
  const W = layout.width, D = layout.depth, H = layout.height || 7.5;
  const high = quality === 'high';

  // ---- 바닥(마당 포함 한 장)
  const gt = TX.groundTexture(layout, YARD);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(gt.width, gt.depth), new THREE.MeshStandardMaterial({ map: gt.texture, roughness: 0.82, metalness: 0.05 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(W / 2, 0, D / 2);
  ground.receiveShadow = true;
  ground.name = 'ground';
  ground.userData.keep = true;
  root.add(ground);
  // 건물 바닥만 살짝 반짝이게(에폭시)
  const shine = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.06, roughness: 0.15, metalness: 0.4 }));
  shine.rotation.x = -Math.PI / 2; shine.position.set(W / 2, 0.005, D / 2); shine.receiveShadow = false;
  root.add(shine);
  // 바깥 잔디
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(W + YARD * 6, D + YARD * 6), new THREE.MeshStandardMaterial({ color: '#4d6b3c', roughness: 1 }));
  grass.rotation.x = -Math.PI / 2; grass.position.set(W / 2, -0.02, D / 2); grass.receiveShadow = true;
  root.add(grass);

  // ---- 벽
  const panel = TX.panelTexture();
  const sideMats = {};
  const wallSide = (s) => {
    if (s.z1 === 0 && s.z2 === 0) return 'N';
    if (s.z1 === D && s.z2 === D) return 'S';
    if (s.x1 === 0 && s.x2 === 0) return 'W';
    if (s.x1 === W && s.x2 === W) return 'E';
    return null;
  };
  const openings = [
    ...layout.exits.map((e) => ({ x: e.x, z: e.z, half: 0.95, h: 2.4, exit: e })),
    ...layout.doors.map((d) => ({ x: d.x, z: d.z, half: 0.65, h: 2.2, door: d })),
  ];
  const fadeWalls = [];
  for (const s of layout.walls) {
    const side = wallSide(s);
    const outer = !!side;
    const wh = outer ? H : 3.4;
    const dx = s.x2 - s.x1, dz = s.z2 - s.z1, L = Math.hypot(dx, dz);
    const ux = dx / L, uz = dz / L;
    // 이 벽 위의 개구부를 t(벽 위 거리)로
    const cuts = [];
    for (const o of openings) {
      const t = (o.x - s.x1) * ux + (o.z - s.z1) * uz;
      const perp = Math.abs((o.x - s.x1) * -uz + (o.z - s.z1) * ux);
      if (perp < 0.5 && t > -0.5 && t < L + 0.5) cuts.push({ t0: t - o.half, t1: t + o.half, h: o.h, o });
    }
    for (const sh of layout.shutters) {
      if (outer && side === 'S' && Math.abs(sh.z - D) < 0.5) {
        const a = (Math.min(sh.x1, sh.x2) - s.x1) * ux, b = (Math.max(sh.x1, sh.x2) - s.x1) * ux;
        cuts.push({ t0: Math.min(a, b), t1: Math.max(a, b), h: 4.6, shutter: true });
      }
    }
    cuts.sort((a, b) => a.t0 - b.t0);
    let material;
    if (outer) {
      material = sideMats[side] || (sideMats[side] = new THREE.MeshStandardMaterial({ map: panel.clone(), color: '#ffffff', roughness: 0.55, metalness: 0.2, transparent: true, opacity: 1, side: THREE.DoubleSide }));
    } else {
      material = MD.MAT.white();
    }
    const seg = (t0, t1, y0, y1) => {
      if (t1 - t0 < 0.02 || y1 - y0 < 0.02) return;
      const len = t1 - t0, cx = s.x1 + ux * (t0 + len / 2), cz = s.z1 + uz * (t0 + len / 2);
      const geo = new THREE.BoxGeometry(len, y1 - y0, outer ? 0.25 : 0.15);
      // 텍스처 반복 맞추기
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / 1.2, uv.getY(i) * (y1 - y0) / 4);
      const m = new THREE.Mesh(geo, material);
      m.position.set(cx, (y0 + y1) / 2, cz);
      m.rotation.y = -Math.atan2(uz, ux);
      m.castShadow = !outer || side === 'N' || side === 'W';
      m.receiveShadow = true;
      root.add(m);
      if (outer) { fadeWalls.push(m); m.userData.keep = true; }
      // 아래쪽 콘크리트 띠(바깥 벽)
      if (outer && y0 === 0) {
        const base = new THREE.Mesh(new THREE.BoxGeometry(len, 1.0, 0.3), material === sideMats[side] ? baseMat(side) : MD.MAT.dark());
        base.position.set(cx, 0.5, cz); base.rotation.y = m.rotation.y;
        base.userData.keep = true;
        root.add(base); fadeWalls.push(base);
      }
    };
    const baseMats = {};
    function baseMat(sd) {
      return baseMats[sd] || (baseMats[sd] = new THREE.MeshStandardMaterial({ map: TX.concreteTexture(), color: '#bfc2c4', roughness: 0.9, transparent: true }));
    }
    let t = 0;
    for (const c of cuts) {
      const a = Math.max(t, c.t0), b = Math.min(L, c.t1);
      seg(t, Math.max(t, a), 0, wh);
      seg(a, b, c.h, wh); // 문 위 인방
      t = Math.max(t, b);
    }
    seg(t, L, 0, wh);
  }
  // 셔터
  for (const sh of layout.shutters) {
    const w = Math.abs(sh.x2 - sh.x1);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 4.6, 0.12), new THREE.MeshStandardMaterial({ map: TX.shutterTexture(), roughness: 0.5, metalness: 0.5, transparent: true }));
    m.position.set((sh.x1 + sh.x2) / 2, 2.3, sh.z);
    m.castShadow = false; m.receiveShadow = true;
    m.userData.keep = true;
    root.add(m); fadeWalls.push(m);
  }

  // ---- 조명 (지붕 트러스는 위에서 내려다볼 때 시야를 가려서 뺐다)
  // 고천장 조명(인스턴스)
  const lampPos = [];
  for (let x = 4; x < W; x += 8) for (let z = 4; z < D; z += 8) lampPos.push([x, z]);
  const housing = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.42, 0.35, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#4a5258', metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide }), lampPos.length);
  const lampMat = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff6dc', emissiveIntensity: 2.4 });
  lampMat.userData.live = true;
  const bulbs = new THREE.InstancedMesh(new THREE.CircleGeometry(0.4, 16), lampMat, lampPos.length);
  const o = new THREE.Object3D();
  lampPos.forEach(([x, z], i) => {
    o.position.set(x, H - 0.4, z); o.rotation.set(0, 0, 0); o.updateMatrix(); housing.setMatrixAt(i, o.matrix);
    o.position.set(x, H - 0.58, z); o.rotation.set(Math.PI / 2, 0, 0); o.updateMatrix(); bulbs.setMatrixAt(i, o.matrix);
  });
  root.add(housing, bulbs);
  // 경보 회전등(벽 위)
  const beacons = [];
  const beaconPts = [[W * 0.25, 0.4], [W * 0.75, 0.4], [W * 0.25, D - 0.4], [W * 0.75, D - 0.4], [0.4, D / 2], [W - 0.4, D / 2]];
  for (const [x, z] of beaconPts) {
    const g = new THREE.Group(); g.position.set(x, H - 1.2, z);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.26, 16), new THREE.MeshStandardMaterial({ color: '#600', emissive: '#ff1a00', emissiveIntensity: 0.2, transparent: true, opacity: 0.9 }));
    g.add(lens);
    const flare = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.5), new THREE.MeshBasicMaterial({ color: '#ff3300', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    flare.position.x = 0.8; g.add(flare);
    g.userData.keep = true;
    root.add(g);
    beacons.push({ g, lens, flare });
  }

  // ---- 설비
  const pickables = [];
  layout.objects.forEach((ob, k) => {
    const long = ob.w >= ob.d;
    const L = long ? ob.w : ob.d, Dd = long ? ob.d : ob.w;
    let m;
    switch (ob.type) {
      case 'cnc': m = MD.cnc(L, Dd, anim); break;
      case 'press': m = MD.press(L, Dd, anim); break;
      case 'conveyor': m = MD.conveyor(L, Dd, anim); break;
      case 'robot': m = MD.robot(L, Dd, anim); break;
      case 'rack': m = MD.rack(L, Dd); break;
      case 'pallet': m = MD.palletStack(L, Dd); break;
      case 'forklift': m = MD.forklift(L, Dd, anim); break;
      case 'desk': m = MD.desk(L, Dd); break;
      case 'table': m = MD.table(L, Dd); break;
      case 'locker': m = MD.locker(L, Dd); break;
      case 'workbench': m = MD.workbench(L, Dd); break;
      case 'cabinet': m = MD.cabinet(L, Dd); break;
      case 'drums': m = MD.drums(L, Dd); break;
      case 'tank': m = MD.tank(L, Dd); break;
      case 'elevator': m = MD.elevator(L, Dd, anim); break;
      case 'column': m = MD.column(L, Dd, H); break;
      default: m = new THREE.Group(); MD.box(m, L, 1, Dd, MD.MAT.dark(), 0, 0.5, 0);
    }
    m.position.set(ob.x, 0, ob.z);
    if (!long) m.rotation.y = Math.PI / 2;
    // 기계 정면은 통로 쪽(+z면 남쪽)으로: 위쪽 절반에 있으면 뒤집지 않음
    if (long && ['cnc', 'press'].includes(ob.type)) {
      const lane = layout.lanes.reduce((best, ln) => {
        const d = Math.abs((ln.z1 + ln.z2) / 2 - ob.z);
        return Math.abs(ln.z1 - ln.z2) < 0.1 && d < best.d ? { d, z: ln.z1 } : best;
      }, { d: Infinity, z: ob.z + 1 });
      if (lane.z < ob.z) m.rotation.y = Math.PI;
    }
    m.userData = { objIndex: k, name: ob.name, type: ob.type };
    m.traverse((c) => { c.userData.objIndex = k; });
    root.add(m);
    pickables.push(m);
  });

  // ---- 안전 설비
  const extTex = TX.labelTexture('소화기', { bg: '#c0392b', w: 256, h: 128 });
  const hydTex = TX.labelTexture(['옥내소화전', 'HYDRANT'], { bg: '#c0392b', w: 384, h: 140 });
  for (const sf of layout.safety) {
    const m = sf.type === 'extinguisher' ? MD.extinguisher(extTex) : sf.type === 'hydrant' ? MD.hydrant(hydTex) : MD.alarm(anim);
    m.position.set(sf.x, 0, sf.z);
    faceInward(m, layout, sf.x, sf.z);
    root.add(m);
  }

  // ---- 비상구(문 + 초록 표지 + 밖 계단)
  const exits = [];
  for (const e of layout.exits) {
    const g = new THREE.Group();
    const [ix, iz] = TX.exitInward(layout, e);
    g.position.set(e.x, 0, e.z);
    g.rotation.y = Math.atan2(ix, iz); // 로컬 +z = 건물 안쪽
    const frame = MD.MAT.green();
    MD.box(g, 0.12, 2.45, 0.3, frame, -0.95, 1.22, 0);
    MD.box(g, 0.12, 2.45, 0.3, frame, 0.95, 1.22, 0);
    MD.box(g, 2.0, 0.12, 0.3, frame, 0, 2.42, 0);
    // 열린 문짝(바깥으로 열림)
    const doorMat = new THREE.MeshStandardMaterial({ color: '#6f7b83', metalness: 0.6, roughness: 0.35 });
    const dl = new THREE.Group(); dl.position.set(-0.9, 0, -0.1); g.add(dl);
    MD.box(dl, 0.9, 2.3, 0.05, doorMat, 0.45, 1.15, 0);
    MD.box(dl, 0.7, 0.05, 0.06, MD.MAT.steel(), 0.45, 1.0, 0.05, false);
    const dr = new THREE.Group(); dr.position.set(0.9, 0, -0.1); g.add(dr);
    MD.box(dr, 0.9, 2.3, 0.05, doorMat, -0.45, 1.15, 0);
    MD.box(dr, 0.7, 0.05, 0.06, MD.MAT.steel(), -0.45, 1.0, 0.05, false);
    dl.rotation.y = 0.2; dr.rotation.y = -0.2;
    // 비상구 표지(빛나는 초록)
    const signMat = new THREE.MeshBasicMaterial({ map: TX.labelTexture([`비상구 ${e.id}`, 'EXIT'], { bg: '#0fa84e', w: 512, h: 170, icon: 'run' }), toneMapped: false });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.4, 0.1), [MD.MAT.white(), MD.MAT.white(), MD.MAT.white(), MD.MAT.white(), signMat, signMat]);
    sign.position.set(0, 2.85, 0.25);
    g.add(sign);
    // 밖 계단·차양
    MD.box(g, 2.6, 0.18, 1.4, TX.concreteTexture ? new THREE.MeshStandardMaterial({ color: '#a7a9a8', roughness: 0.9 }) : MD.MAT.white(), 0, 0.09, -0.85);
    MD.box(g, 2.8, 0.1, 1.5, MD.MAT.steel(), 0, 3.3, -0.8, false);
    root.add(g);
    sign.userData.keep = true;
    exits.push({ exit: e, group: g, doors: [dl, dr], sign, signMat });
  }

  // ---- 집결지 표지판
  for (const a of layout.assembly) {
    const g = new THREE.Group(); g.position.set(a.x, 0, a.z - 2.8);
    MD.box(g, 0.08, 2.6, 0.08, MD.MAT.steel(), -0.6, 1.3, 0, false);
    MD.box(g, 0.08, 2.6, 0.08, MD.MAT.steel(), 0.6, 1.3, 0, false);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.9), new THREE.MeshBasicMaterial({ map: TX.labelTexture(['비상 집결지', a.name], { bg: '#1f9d55', w: 512, h: 288 }), side: THREE.DoubleSide, toneMapped: false }));
    s.position.y = 2.35; g.add(s);
    root.add(g);
  }

  // ---- QR 안내판
  const qrBoards = [];
  for (const q of layout.qr) {
    const g = new THREE.Group(); g.position.set(q.x, 0, q.z);
    MD.box(g, 0.06, 1.45, 0.06, MD.MAT.green(), 0, 0.72, 0, false);
    MD.box(g, 0.4, 0.04, 0.4, MD.MAT.dark(), 0, 0.02, 0, false);
    const qt = TX.qrTexture(qrUrl(q.id), `${q.id} 대피 안내`);
    const boardMat = new THREE.MeshBasicMaterial({ map: qt, toneMapped: false });
    const back = new THREE.MeshStandardMaterial({ color: '#1f9d55' });
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.68, 0.03), [back, back, back, back, boardMat, boardMat]);
    board.position.y = 1.72;
    g.add(board);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.6, 32), new THREE.MeshBasicMaterial({ color: '#38ff8c', transparent: true, opacity: 0.0, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);
    faceToward(g, layout, q.x, q.z);
    g.userData.qr = q;
    g.userData.keep = true;
    g.traverse((c) => { c.userData.qrId = q.id; });
    root.add(g);
    qrBoards.push({ q, group: g, ring, board });
  }

  for (const m of fadeWalls) m.material.userData.live = true;
  for (const a of anim) for (const k of ['red', 'green', 'mesh']) if (a[k]?.material) a[k].material.userData.live = true;
  for (const b of beacons) b.lens.material.userData.live = true;
  mergeStatic(root);
  if (!high) lighten(root);

  // ---- 애니메이션
  let alarm = false, running = true, blink = 0;
  function update(dt, t) {
    blink += dt;
    for (const a of anim) {
      if (a.kind === 'conveyor') a.update(dt, running && !alarm);
      else if (a.kind === 'robot') {
        if (running && !alarm) {
          const p = t * 0.8 + a.phase;
          a.turret.rotation.y = Math.sin(p * 0.5) * 1.2;
          a.shoulder.rotation.z = -0.35 + Math.sin(p) * 0.3;
          a.elbow.rotation.z = -0.9 + Math.sin(p * 1.3) * 0.35;
          a.spark.material.opacity = Math.sin(p * 7) > 0.6 ? Math.random() : 0;
        } else a.spark.material.opacity = 0;
      } else if (a.kind === 'press') {
        if (running && !alarm) {
          const p = (t * 0.9 + a.phase) % (Math.PI * 2);
          a.mesh.position.y = a.base - Math.max(0, Math.sin(p)) * 1.1;
          a.fly.rotation.x += dt * 4;
        }
      } else if (a.kind === 'stack') {
        const on = alarm ? Math.sin(t * 10) > 0 : false;
        a.red.material.emissiveIntensity = alarm ? (on ? 3 : 0.2) : 0.15;
        a.green.material.emissiveIntensity = alarm ? 0.1 : 2.2;
      } else if (a.kind === 'alarmLamp') {
        a.mesh.material.emissiveIntensity = alarm ? (Math.sin(t * 12) > 0 ? 4 : 0.3) : 0.4;
      } else if (a.kind === 'beacon') {
        a.mesh.material.emissiveIntensity = Math.sin(t * 6) > 0 ? 2 : 0.4;
      }
    }
    for (const b of beacons) {
      b.g.rotation.y += dt * (alarm ? 6 : 0);
      b.flare.material.opacity = alarm ? 0.55 : 0;
      b.lens.material.emissiveIntensity = alarm ? 3 : 0.15;
    }
    for (const qb of qrBoards) {
      const on = qb.highlight;
      qb.ring.material.opacity = on ? 0.5 + Math.sin(t * 5) * 0.4 : 0;
      qb.ring.scale.setScalar(on ? 1 + (t * 1.2) % 1 * 0.6 : 1);
    }
    for (const ex of exits) {
      const s = ex.highlight ? 1 + Math.sin(t * 6) * 0.12 : 1;
      ex.sign.scale.set(s, s, 1);
    }
    lampMat.emissiveIntensity = alarm ? 0.9 + (Math.sin(t * 2.5) > 0.95 ? -0.6 : 0) : 2.4;
  }

  /** 카메라 쪽 바깥 벽을 투명하게(안이 보이게) */
  function fadeTowards(camera, cutaway = true) {
    const cx = camera.position.x - root.position.x, cz = camera.position.z - root.position.z;
    for (const side of Object.keys(sideMats)) {
      let show = true;
      if (cutaway) {
        if (side === 'S') show = cz < D - 2;
        if (side === 'N') show = cz > 2;
        if (side === 'W') show = cx > 2;
        if (side === 'E') show = cx < W - 2;
      }
      const target = show ? 1 : 0.07;
      const m = sideMats[side];
      m.opacity += (target - m.opacity) * 0.15;
      m.depthWrite = m.opacity > 0.9;
    }
    for (const m of fadeWalls) {
      if (!m.material.transparent || Object.values(sideMats).includes(m.material)) continue;
      // 콘크리트 띠·셔터: 가장 가까운 면 기준
      const p = m.position;
      let show = true;
      if (cutaway) {
        if (p.z > D - 1) show = cz < D - 2;
        else if (p.z < 1) show = cz > 2;
        else if (p.x < 1) show = cx > 2;
        else if (p.x > W - 1) show = cx < W - 2;
      }
      const target = show ? 1 : 0.07;
      m.material.opacity += (target - m.material.opacity) * 0.15;
      m.material.depthWrite = m.material.opacity > 0.9;
    }
  }

  return {
    root, update, fadeTowards, exits, qrBoards, pickables, ground,
    setAlarm(on) { alarm = on; },
    setRunning(on) { running = on; },
    get alarm() { return alarm; },
    dispose() {
      root.traverse((c) => {
        if (c.geometry && !c.geometry.parameters?.shared) c.geometry.dispose?.();
      });
    },
  };
}

/** 벽에 붙은 설비는 안쪽을 보게 */
function faceInward(obj, layout, x, z) {
  const d = [z, layout.width - x, layout.depth - z, x];
  const k = d.indexOf(Math.min(...d));
  obj.rotation.y = [0, -Math.PI / 2, Math.PI, Math.PI / 2][k];
}
/** QR 판은 건물 가운데 쪽을 보게 */
function faceToward(obj, layout, x, z) {
  const tx = layout.width / 2 - x, tz = layout.depth / 2 - z;
  obj.rotation.y = Math.atan2(tx, tz);
}

/** 움직이지 않는 물체를 재질별로 합쳐서 그리기 횟수를 크게 줄인다(성능) */
function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const victims = [];
  const visit = (obj, kept) => {
    const keep = kept || obj.userData.keep;
    for (const c of [...obj.children]) visit(c, keep);
    if (keep || !obj.isMesh || obj.isInstancedMesh || Array.isArray(obj.material) || obj === root) return;
    const g = obj.geometry;
    if (!g.index || !g.attributes.normal || !g.attributes.uv) return;
    const key = `${obj.material.uuid}|${obj.castShadow}`;
    if (!buckets.has(key)) buckets.set(key, { material: obj.material, cast: obj.castShadow, list: [] });
    const geo = g.clone();
    for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name);
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, obj.matrixWorld));
    buckets.get(key).list.push(geo);
    victims.push(obj);
  };
  visit(root, false);
  for (const o of victims) o.parent.remove(o);
  for (const { material, cast, list } of buckets.values()) {
    const merged = mergeGeometries(list, false);
    list.forEach((x) => x.dispose());
    if (!merged) continue;
    const m = new THREE.Mesh(merged, material);
    m.castShadow = cast; m.receiveShadow = true;
    m.userData.merged = true;
    root.add(m);
  }
}

/** 가벼운 모드: 물리 기반 재질 → 램버트 재질(계산이 훨씬 적음) */
function lighten(root) {
  const cache = new Map();
  const conv = (m) => {
    if (!m || !m.isMeshStandardMaterial || m.userData.live) return m;
    if (cache.has(m.uuid)) return cache.get(m.uuid);
    const l = new THREE.MeshLambertMaterial({
      color: m.color, map: m.map, emissive: m.emissive, emissiveIntensity: m.emissiveIntensity,
      transparent: m.transparent, opacity: m.opacity, side: m.side, alphaTest: m.alphaTest,
    });
    cache.set(m.uuid, l);
    return l;
  };
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
  });
  return cache;
}
