// 효과: 불·연기(Three.js Points 입자), 대피 경로 리본(흐르는 화살표), 비상구 빛기둥, 걷는 작업자
import * as THREE from 'three';
import * as TX from './textures.js?v=b4607783';
import { worker } from './models.js?v=b4607783';

// ---------------- 불 + 연기 ----------------
export class FireFX {
  constructor(root, ceiling = 7.5) {
    this.root = root;
    this.ceiling = ceiling;
    this.fires = [];
    this.flameTex = TX.softDot('rgba(255,255,255,1)');
    this.smokeTex = TX.smokePuff();
  }

  add(fire) {
    const g = new THREE.Group();
    g.position.set(fire.x, 0, fire.z);
    // 불꽃 입자
    const NF = 420;
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NF * 3), 3));
    fGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NF * 4), 4));
    const flames = new THREE.Points(fGeo, new THREE.PointsMaterial({
      size: 1.1, map: this.flameTex, vertexColors: true, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false,
    }));
    flames.frustumCulled = false;
    g.add(flames);
    const fp = Array.from({ length: NF }, () => this.#spawnFlame(fire.r, true));
    // 연기 입자
    const NS = 260;
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NS * 3), 3));
    sGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NS * 4), 4));
    const smoke = new THREE.Points(sGeo, new THREE.PointsMaterial({
      size: 4.5, map: this.smokeTex, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true,
    }));
    smoke.frustumCulled = false;
    smoke.renderOrder = 2;
    g.add(smoke);
    const sp = Array.from({ length: NS }, () => this.#spawnSmoke(fire.r, true));
    // 바닥: 그을림 + 위험 원 + 연기 원
    const scorch = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.55, depthWrite: false }));
    scorch.rotation.x = -Math.PI / 2; scorch.position.y = 0.02; g.add(scorch);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 64), new THREE.MeshBasicMaterial({ color: '#ff3b1f', transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; g.add(ring);
    const smokeRing = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 64), new THREE.MeshBasicMaterial({ color: '#ffae00', transparent: true, opacity: 0.45, toneMapped: false, depthWrite: false }));
    smokeRing.rotation.x = -Math.PI / 2; smokeRing.position.y = 0.04; g.add(smokeRing);
    // 불빛
    const light = new THREE.PointLight('#ff6a1a', 40, 22, 1.6);
    light.position.y = 1.5;
    light.castShadow = false;
    g.add(light);
    this.root.add(g);
    const item = { fire, g, flames, smoke, fp, sp, scorch, ring, smokeRing, light };
    this.fires.push(item);
    this.#placeRings(item);
    return item;
  }

  #spawnFlame(r, initial) {
    const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * Math.max(0.4, r * 0.75);
    return { x: Math.cos(a) * d, z: Math.sin(a) * d, y: initial ? Math.random() * 2 : 0, life: initial ? Math.random() : 0, speed: 1.4 + Math.random() * 1.8, max: 0.6 + Math.random() * 0.7 };
  }
  #spawnSmoke(r, initial) {
    const a = Math.random() * Math.PI * 2, d = Math.random() * Math.max(0.5, r * 0.6);
    return { x: Math.cos(a) * d, z: Math.sin(a) * d, y: initial ? Math.random() * this.ceiling : 1.5, vx: 0, vz: 0, life: initial ? Math.random() : 0, max: 5 + Math.random() * 4 };
  }
  #placeRings(it) {
    const r = it.fire.r;
    it.scorch.scale.setScalar(r * 1.1);
    it.ring.scale.setScalar(r);
    it.smokeRing.scale.setScalar(r + 5);
  }

  setFires(list) {
    // 위치·크기만 바꾸거나 새로 만들기
    while (this.fires.length > list.length) {
      const it = this.fires.pop();
      this.root.remove(it.g);
      it.flames.geometry.dispose(); it.smoke.geometry.dispose();
    }
    list.forEach((f, k) => {
      if (this.fires[k]) {
        const it = this.fires[k];
        it.fire = f;
        it.g.position.set(f.x, 0, f.z);
        this.#placeRings(it);
      } else this.add(f);
    });
  }

  update(dt, t) {
    for (const it of this.fires) {
      const r = it.fire.r;
      const fpos = it.flames.geometry.attributes.position.array, fcol = it.flames.geometry.attributes.color.array;
      it.fp.forEach((p, i) => {
        p.life += dt / p.max;
        if (p.life >= 1) Object.assign(p, this.#spawnFlame(r, false));
        p.y += dt * p.speed;
        const k = p.life;
        const sway = Math.sin(t * 6 + i) * 0.08;
        fpos[i * 3] = p.x * (1 - k * 0.6) + sway; fpos[i * 3 + 1] = p.y * (0.7 + r * 0.15); fpos[i * 3 + 2] = p.z * (1 - k * 0.6);
        fcol[i * 4] = 1; fcol[i * 4 + 1] = Math.max(0.12, 0.85 - k * 0.9); fcol[i * 4 + 2] = Math.max(0, 0.35 - k); fcol[i * 4 + 3] = (1 - k) * 0.9;
      });
      it.flames.geometry.attributes.position.needsUpdate = true;
      it.flames.geometry.attributes.color.needsUpdate = true;
      it.flames.material.size = 0.9 + r * 0.18;
      const spos = it.smoke.geometry.attributes.position.array, scol = it.smoke.geometry.attributes.color.array;
      const ceil = this.ceiling - 0.6;
      it.sp.forEach((p, i) => {
        p.life += dt / p.max;
        if (p.life >= 1) Object.assign(p, this.#spawnSmoke(r, false));
        if (p.y < ceil) p.y += dt * (1.6 + r * 0.1);
        else {
          // 천장에 닿으면 옆으로 퍼진다(연기층) — 통풍(drift) 쪽으로 더 많이 끌려간다
          if (!p.vx && !p.vz) {
            const a = Math.random() * Math.PI * 2, [ddx, ddz] = it.fire.drift || [0, 0];
            p.vx = Math.cos(a) + ddx * 1.6; p.vz = Math.sin(a) + ddz * 1.6;
          }
          p.x += p.vx * dt * 1.4; p.z += p.vz * dt * 1.4;
          p.y = ceil + Math.sin(i + t) * 0.15;
        }
        spos[i * 3] = p.x; spos[i * 3 + 1] = p.y; spos[i * 3 + 2] = p.z;
        const k = p.life;
        const c = 0.14 + k * 0.12;
        scol[i * 4] = c; scol[i * 4 + 1] = c; scol[i * 4 + 2] = c;
        scol[i * 4 + 3] = Math.min(1, k * 6) * (1 - k) * 0.55;
      });
      it.smoke.geometry.attributes.position.needsUpdate = true;
      it.smoke.geometry.attributes.color.needsUpdate = true;
      it.smoke.material.size = 3.5 + r * 0.5;
      it.light.intensity = (30 + r * 12) * (0.75 + Math.random() * 0.4);
      it.ring.material.opacity = 0.6 + Math.sin(t * 8) * 0.3;
    }
  }
}

// ---------------- 대피 경로 ----------------
export class RouteFX {
  constructor(root) {
    this.root = root;
    this.group = new THREE.Group();
    root.add(this.group);
    this.tex = TX.chevronTexture();
    this.mats = [];
    this.extra = new THREE.Group();
    root.add(this.extra);
  }

  clear() {
    for (const g of [this.group, this.extra]) {
      while (g.children.length) {
        const c = g.children.pop();
        c.traverse((o) => { o.geometry?.dispose?.(); });
      }
    }
    this.mats = [];
  }

  /** 폭 width의 납작한 띠(화살표가 길이 방향으로 반복) */
  ribbon(points, { width = 0.9, y = 0.06, color = '#ffffff', opacity = 1, speed = 1.2 } = {}) {
    if (points.length < 2) return null;
    const pos = [], uv = [], idx = [];
    let acc = 0;
    // 꺾이는 곳 부드럽게: 점을 보간
    const pts = smoothCorners(points, 0.9);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
      let dx = next[0] - prev[0], dz = next[1] - prev[1];
      const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      const nx = -dz, nz = dx;
      if (i > 0) acc += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      pos.push(p[0] + nx * width / 2, y, p[1] + nz * width / 2, p[0] - nx * width / 2, y, p[1] - nz * width / 2);
      uv.push(acc / width, 1, acc / width, 0);
      if (i > 0) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const t = this.tex.clone(); t.needsUpdate = true;
    const m = new THREE.MeshBasicMaterial({ map: t, color, transparent: true, opacity, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, m);
    mesh.renderOrder = 3;
    this.mats.push({ m, speed });
    return mesh;
  }

  /** 주 경로 하나(강조) */
  setRoute(route, assembly, startPos) {
    this.clear();
    if (!route || !route.ok) return;
    const main = this.ribbon(route.points, { width: 1.0, color: '#ffffff', speed: 1.6 });
    if (main) this.group.add(main);
    // 비상구 → 집결지(밖, 점선 느낌으로 얇게)
    if (assembly) {
      const out = this.ribbon(assembly.path || [[route.exit.x, route.exit.z], [assembly.x, assembly.z]], { width: 0.6, color: '#9fffd0', opacity: 0.8, speed: 1.2 });
      if (out) this.group.add(out);
    }
    // 출발점 표시(맥박 원 + 기둥)
    const s = startPos || route.points[0];
    const pin = new THREE.Group(); pin.position.set(s[0], 0, s[1]);
    const disc = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.6, 40), new THREE.MeshBasicMaterial({ color: '#3fa9ff', transparent: true, toneMapped: false, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.07; pin.add(disc);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3, 8), new THREE.MeshBasicMaterial({ color: '#3fa9ff', transparent: true, opacity: 0.7, toneMapped: false }));
    beam.position.y = 1.5; pin.add(beam);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshBasicMaterial({ color: '#3fa9ff', toneMapped: false }));
    head.position.y = 3.1; pin.add(head);
    this.group.add(pin);
    this.pin = { pin, disc, head };
    // 비상구 빛기둥
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 9, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#2bff88', transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
    col.position.set(route.exit.x, 4.5, route.exit.z);
    this.group.add(col);
    this.column = col;
  }

  /** 모든 QR 위치의 경로(얇게) — 전체 대피 계획 보기 */
  setAll(routes) {
    while (this.extra.children.length) { const c = this.extra.children.pop(); c.geometry?.dispose?.(); }
    for (const r of routes) {
      if (!r?.ok) continue;
      const m = this.ribbon(r.points, { width: 0.45, color: '#b6ffd6', opacity: 0.55, speed: 1.0, y: 0.05 });
      if (m) this.extra.add(m);
    }
  }

  update(dt, t) {
    for (const { m, speed } of this.mats) m.map.offset.x -= dt * speed;
    if (this.pin) {
      const k = (t * 1.3) % 1;
      this.pin.disc.scale.setScalar(1 + k * 1.5);
      this.pin.disc.material.opacity = 1 - k;
      this.pin.head.position.y = 3.1 + Math.sin(t * 3) * 0.15;
    }
    if (this.column) this.column.material.opacity = 0.14 + Math.sin(t * 4) * 0.06;
  }
}

/** 꺾인 곳을 둥글게(경로 띠가 예쁘게) */
function smoothCorners(points, rad) {
  if (points.length < 3) return points.map((p) => [p[0], p[1]]);
  const out = [[points[0][0], points[0][1]]];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i], a = points[i - 1], b = points[i + 1];
    const la = Math.hypot(p[0] - a[0], p[1] - a[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const r = Math.min(rad, la / 2, lb / 2);
    const p0 = [p[0] + (a[0] - p[0]) / la * r, p[1] + (a[1] - p[1]) / la * r];
    const p1 = [p[0] + (b[0] - p[0]) / lb * r, p[1] + (b[1] - p[1]) / lb * r];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      out.push([
        (1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * p[0] + t * t * p1[0],
        (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * p[1] + t * t * p1[1],
      ]);
    }
  }
  out.push([points[points.length - 1][0], points[points.length - 1][1]]);
  return out;
}

// ---------------- 걷는 작업자 ----------------
export class Walkers {
  constructor(root) {
    this.root = root;
    this.list = [];
  }
  clear() {
    for (const w of this.list) this.root.remove(w.mesh);
    this.list = [];
  }
  /**
   * path: [[x,z]...] (실내 경로 + 집결지까지)
   * scan: {at, sec, face:[x,z]} — 경로 at(m) 지점에서 sec초 동안 휴대폰을 들어 QR을 찍는다(face 쪽을 봄)
   * exitIdx: path에서 비상구 점의 번호(건물 밖으로 나가는 순간을 알려고), info: 안내 화면용 정보
   */
  add(path, { speed = 1.3, outSpeed, delay = 0, color, onArrive, id, scan, exitIdx, info } = {}) {
    const mesh = worker(color);
    mesh.position.set(path[0][0], 0, path[0][1]);
    mesh.scale.setScalar(1.05);
    this.root.add(mesh);
    const k = 0.9 + Math.random() * 0.2;
    const w = { mesh, s: 0, speed: speed * k, outSpeed: outSpeed ? outSpeed * k : 0, delay, done: false, onArrive, id, heading: 0, phase: Math.random() * 6, info,
      scan: scan ? { at: scan.at || 0, sec: scan.sec, face: scan.face || null, t: 0, done: false } : null };
    this.setPath(w, path, exitIdx);
    w.s = 0;
    if (path.length > 1) w.heading = Math.atan2(-(path[1][1] - path[0][1]), path[1][0] - path[0][0]);
    this.list.push(w);
    return w;
  }
  /** 경로 바꾸기(화재가 바뀌어 다시 계산할 때) — 지금 자리에서 새로 출발 */
  setPath(w, path, exitIdx) {
    w.path = path; w.lens = []; w.total = 0; w.s = 0;
    for (let i = 1; i < path.length; i++) { const l = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); w.lens.push(l); w.total += l; }
    w.exitS = w.total;
    if (exitIdx != null) { w.exitS = 0; for (let i = 0; i < exitIdx && i < w.lens.length; i++) w.exitS += w.lens[i]; }
  }
  /** wait(출발 전) · pre(QR로 가는 중) · scan(QR 찍는 중) · walk(건물 안) · out(건물 밖) · done(집결지) */
  state(w) {
    if (w.done) return 'done';
    if (w.delay > 0) return 'wait';
    if (w.scan && !w.scan.done) return w.s >= w.scan.at ? 'scan' : 'pre';
    return w.s >= w.exitS - 0.2 ? 'out' : 'walk';
  }
  posAt(w, s) {
    let acc = 0;
    for (let i = 0; i < w.lens.length; i++) {
      if (s <= acc + w.lens[i] || i === w.lens.length - 1) {
        const t = w.lens[i] ? Math.min(1, (s - acc) / w.lens[i]) : 1;
        const a = w.path[i], b = w.path[i + 1];
        return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: b[0] - a[0], dz: b[1] - a[1] };
      }
      acc += w.lens[i];
    }
    const p = w.path[w.path.length - 1];
    return { x: p[0], z: p[1], dx: 1, dz: 0 };
  }
  update(dt) {
    for (const w of this.list) {
      const ud = w.mesh.userData;
      if (w.delay > 0) { w.delay -= dt; continue; }
      if (w.done) {
        ud.legL.rotation.z = ud.legR.rotation.z = ud.armL.rotation.z = ud.armR.rotation.z = 0;
        ud.phone.visible = false;
        continue;
      }
      // QR 찍기: 멈춰 서서 휴대폰을 들고 안내판 쪽을 본다
      const sc = w.scan;
      if (sc && !sc.done && w.s >= sc.at) {
        w.s = sc.at;
        const p = this.posAt(w, w.s);
        w.mesh.position.set(p.x, 0, p.z);
        if (sc.face) {
          let d = Math.atan2(-(sc.face[1] - p.z), sc.face[0] - p.x) - w.heading;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          w.heading += d * Math.min(1, dt * 6);
          w.mesh.rotation.y = w.heading;
        }
        sc.t += dt;
        const up = Math.min(1, sc.t * 3);
        ud.legL.rotation.z = ud.legR.rotation.z = 0;
        ud.armR.rotation.z = 1.35 * up; ud.armL.rotation.z = 0.25 * up;
        ud.phone.rotation.z = -ud.armR.rotation.z; ud.phone.visible = true;
        if (sc.t >= sc.sec) sc.done = true;
        continue;
      }
      w.s += dt * (w.outSpeed && w.s >= w.exitS ? w.outSpeed : w.speed);
      if (w.s >= w.total) { w.s = w.total; w.done = true; w.onArrive?.(w); }
      const p = this.posAt(w, w.s);
      w.mesh.position.set(p.x, 0, p.z);
      const target = Math.atan2(-p.dz, p.dx);
      let d = target - w.heading;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      w.heading += d * Math.min(1, dt * 8);
      w.mesh.rotation.y = w.heading;
      w.phase += dt * w.speed * 5;
      const sw = Math.sin(w.phase) * 0.6;
      ud.legL.rotation.z = sw; ud.legR.rotation.z = -sw;
      ud.armL.rotation.z = -sw * 0.8;
      // QR을 찍은 뒤 건물 안에서는 휴대폰 안내를 보며 걷는다(오른손에 휴대폰)
      const look = sc?.done && w.s < w.exitS;
      ud.phone.visible = look;
      ud.armR.rotation.z = look ? 0.85 : sw * 0.8;
      if (look) ud.phone.rotation.z = -1.35;
    }
  }
  get arrived() { return this.list.filter((w) => w.done).length; }
}

// ---------------- 천장 화재감지기 ----------------
const LED = { normal: '#22ff77', warn: '#ffb000', alarm: '#ff2200' };
export class SensorFX {
  constructor(root, sensors, ceiling = 7.5) {
    this.root = root;
    this.items = [];
    const bodyGeo = new THREE.CylinderGeometry(0.28, 0.32, 0.12, 20);
    const bodyMat = new THREE.MeshLambertMaterial({ color: '#f4f6f7' });
    const glowTex = TX.softDot('rgba(255,255,255,1)');
    for (const s of sensors) {
      const g = new THREE.Group();
      g.position.set(s.x, ceiling - 0.35, s.z);
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      g.add(body);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: LED.normal, toneMapped: false }));
      led.position.y = 0.08; g.add(led);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: LED.normal, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      glow.scale.setScalar(1.2); glow.position.y = 0.1; g.add(glow);
      // 경보 때 아래로 내려오는 빨간 빛 원뿔
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2, ceiling - 0.4, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#ff3300', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      cone.position.y = -(ceiling - 0.4) / 2; g.add(cone);
      const label = makeLabel(s.id, '#0e1620', '#9fe8ff', 0.9);
      label.position.y = 0.55; label.visible = false; g.add(label);
      root.add(g);
      this.items.push({ s, g, led, glow, cone, label, status: 'normal' });
    }
  }
  setReadings(readings) {
    const m = new Map(readings.map((r) => [r.id, r]));
    for (const it of this.items) {
      const r = m.get(it.s.id);
      it.status = r?.status || 'normal';
      it.led.material.color.set(LED[it.status]);
      it.glow.material.color.set(LED[it.status]);
      it.label.visible = it.status !== 'normal';
    }
  }
  setVisible(v) { for (const it of this.items) it.g.visible = v; }
  update(dt, t) {
    for (const it of this.items) {
      const a = it.status === 'alarm', w = it.status === 'warn';
      const blink = a ? (Math.sin(t * 14) > 0 ? 1 : 0.2) : w ? 0.55 + Math.sin(t * 6) * 0.3 : 0.35;
      it.glow.material.opacity = blink;
      it.glow.scale.setScalar(a ? 2.6 : w ? 1.8 : 1.2);
      it.cone.material.opacity = a ? 0.07 + Math.sin(t * 7) * 0.04 : 0;
    }
  }
}

/** 글씨 스프라이트(이름표) */
export function makeLabel(text, bg = '#0e1620', fg = '#fff', h = 0.7) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = '900 44px "Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 36;
  c.width = w; c.height = 64;
  g.font = font;
  g.fillStyle = bg; g.globalAlpha = 0.85;
  const r = 18;
  g.beginPath(); g.moveTo(r, 0); g.arcTo(w, 0, w, 64, r); g.arcTo(w, 64, 0, 64, r); g.arcTo(0, 64, 0, 0, r); g.arcTo(0, 0, w, 0, r); g.fill();
  g.globalAlpha = 1; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, toneMapped: false }));
  sp.scale.set(h * (w / 64), h, 1);
  sp.renderOrder = 10;
  return sp;
}

// ---------------- AI가 추정한 불 위치(불빛점) ----------------
export class FirePointFX {
  constructor(root) {
    this.root = root;
    this.items = [];
    this.tex = TX.softDot('rgba(255,255,255,1)');
  }
  set(points) {
    for (const it of this.items) this.root.remove(it.g);
    this.items = points.map((p) => {
      const g = new THREE.Group(); g.position.set(p.x, 0, p.z);
      const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, color: '#ff4a1a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      dot.position.y = 9.5; dot.scale.setScalar(4); g.add(dot);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 9, 8, 1, true), new THREE.MeshBasicMaterial({ color: '#ff5a1a', transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false }));
      pillar.position.y = 4.5; g.add(pillar);
      const disc = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), new THREE.MeshBasicMaterial({ color: '#ff3b1f', transparent: true, depthWrite: false, toneMapped: false }));
      disc.rotation.x = -Math.PI / 2; disc.position.y = 0.08; disc.scale.setScalar(p.r); g.add(disc);
      const label = makeLabel(`AI 추정 화재 · ${p.zone || ''}`, '#7f1d1d', '#fff', 0.9);
      label.position.y = 11; g.add(label);
      this.root.add(g);
      return { g, dot, disc, r: p.r };
    });
  }
  update(dt, t) {
    for (const it of this.items) {
      const k = (t * 0.9) % 1;
      it.dot.scale.setScalar(3.5 + Math.sin(t * 6) * 0.8);
      it.disc.scale.setScalar(it.r * (0.4 + k * 0.8));
      it.disc.material.opacity = 1 - k;
    }
  }
}

// ---------------- 연기 이동 예측(바닥 범위 + 천장 높이 흐름 화살표) ----------------
const SMOKE_BANDS = [
  { T: 30, fill: 'rgba(88,28,135,0.50)', line: '#c084fc', label: '30초' },
  { T: 60, fill: 'rgba(126,34,206,0.32)', line: '#d8b4fe', label: '1분' },
  { T: 120, fill: 'rgba(168,85,247,0.18)', line: '#ede9fe', label: '2분' },
];
export class SmokeForecastFX {
  constructor(root, width, depth, ceiling = 7.5) {
    this.root = root;
    this.W = width; this.D = depth; this.H = ceiling;
    this.group = new THREE.Group();
    root.add(this.group);
    this.flows = [];
    this.visible = true;
    this.chev = smokeChevron();
  }
  clear() {
    while (this.group.children.length) {
      const c = this.group.children.pop();
      c.traverse((o) => { o.geometry?.dispose?.(); if (o.material?.map && o.material.map !== this.chev) o.material.map.dispose(); });
    }
    this.flows = [];
  }
  setVisible(v) { this.visible = v; this.group.visible = v; }

  /** p: predictSmoke 결과(null이면 지움) */
  set(p) {
    this.clear();
    if (!p) return;
    // 1) 바닥: 30초·1분·2분 안에 연기가 찰 범위(캔버스 한 장)
    const px = 6;
    const cv = document.createElement('canvas');
    cv.width = p.cols * px; cv.height = p.rows * px;
    const g = cv.getContext('2d');
    for (let b = SMOKE_BANDS.length - 1; b >= 0; b--) {
      const band = SMOKE_BANDS[b];
      g.fillStyle = band.fill;
      for (let r = 0; r < p.rows; r++) for (let c = 0; c < p.cols; c++) {
        const t = p.arrival[r * p.cols + c];
        const prevT = b ? SMOKE_BANDS[b - 1].T : -1;
        if (t <= band.T && t > prevT) g.fillRect(c * px, r * px, px, px);
      }
    }
    // 경계선
    for (const band of SMOKE_BANDS) {
      g.fillStyle = band.line;
      for (let r = 0; r < p.rows; r++) for (let c = 0; c < p.cols; c++) {
        const i = r * p.cols + c;
        if (p.arrival[i] > band.T) continue;
        const out = (cc, rr) => cc < 0 || rr < 0 || cc >= p.cols || rr >= p.rows || p.arrival[rr * p.cols + cc] > band.T;
        if (out(c + 1, r)) g.fillRect((c + 1) * px - 2, r * px, 2, px);
        if (out(c - 1, r)) g.fillRect(c * px, r * px, 2, px);
        if (out(c, r + 1)) g.fillRect(c * px, (r + 1) * px - 2, px, 2);
        if (out(c, r - 1)) g.fillRect(c * px, r * px, px, 2);
      }
    }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(p.cols * p.cell, p.rows * p.cell), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(p.cols * p.cell / 2, 0.09, p.rows * p.cell / 2);
    floor.renderOrder = 2;
    this.group.add(floor);
    this.floor = floor;

    // 2) 불마다 주 흐름 화살표(천장 연기층 높이) + 시간 표시
    const y = this.H + 0.2;
    for (const f of p.fires) {
      const [ux, uz] = f.dir, L = Math.max(4, f.length);
      const sx = f.x + ux * Math.min(f.r, L * 0.3), sz = f.z + uz * Math.min(f.r, L * 0.3);
      const ex = f.x + ux * L, ez = f.z + uz * L;
      const shaftLen = Math.hypot(ex - sx, ez - sz) - 2.4;
      const ang = Math.atan2(-uz, ux);
      const arrow = new THREE.Group();
      arrow.position.set(sx, y, sz); arrow.rotation.y = ang;
      // 흐르는 줄무늬 몸통
      const t = this.chev.clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, shaftLen / 2.2), 1);
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(0.5, shaftLen), 2.0), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
      shaft.rotation.x = -Math.PI / 2; shaft.position.x = Math.max(0.5, shaftLen) / 2; shaft.renderOrder = 6;
      arrow.add(shaft);
      // 머리(삼각형)
      const hs = new THREE.Shape(); hs.moveTo(0, -1.9); hs.lineTo(2.6, 0); hs.lineTo(0, 1.9); hs.closePath();
      const head = new THREE.Mesh(new THREE.ShapeGeometry(hs), new THREE.MeshBasicMaterial({ color: '#e9d5ff', transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
      head.rotation.x = -Math.PI / 2; head.position.x = Math.max(0.5, shaftLen); head.renderOrder = 6;
      arrow.add(head);
      this.group.add(arrow);
      // 화살표 끝에서 바닥까지 점선 기둥(어디 위인지 보이게)
      const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, y, 6, 1, true), new THREE.MeshBasicMaterial({ color: '#d8b4fe', transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }));
      drop.position.set(ex, y / 2, ez); this.group.add(drop);
      // 이름표
      const lab = makeLabel(`💨 연기 ${f.arrow} ${f.compass}쪽 · ${f.speed}m/s`, '#4c1d95', '#fff', 1.05);
      lab.position.set(ex, y + 1.3, ez); this.group.add(lab);
      // 바닥 시간 표시(주 방향 위)
      for (const band of SMOKE_BANDS) {
        let d = 0;
        for (let s = f.r; s < 120; s += 0.5) {
          const x = f.x + ux * s, z = f.z + uz * s;
          const c = Math.floor(x / p.cell), r = Math.floor(z / p.cell);
          if (c < 0 || r < 0 || c >= p.cols || r >= p.rows || p.arrival[r * p.cols + c] > band.T) break;
          d = s;
        }
        if (d <= f.r + 0.5) continue;
        const tl = makeLabel(band.label, '#2e1065', band.line, 0.7);
        tl.position.set(f.x + ux * d, 0.9, f.z + uz * d); this.group.add(tl);
      }
      this.flows.push({ tex: t, speed: Math.max(0.3, f.speed) });
    }
    this.group.visible = this.visible;
  }
  update(dt, t) {
    for (const fl of this.flows) fl.tex.offset.x -= dt * fl.speed * 0.9;
    if (this.floor) this.floor.material.opacity = 0.85 + Math.sin(t * 2) * 0.15;
  }
}
function smokeChevron() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(167,139,250,0.35)'; g.fillRect(0, 22, 128, 84);
  g.strokeStyle = '#ede9fe'; g.lineWidth = 16; g.lineJoin = 'miter';
  g.beginPath(); g.moveTo(34, 28); g.lineTo(84, 64); g.lineTo(34, 100); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// ---------------- 앱 사용자(실제 휴대폰) ----------------
export class UserFX {
  constructor(root) { this.root = root; this.map = new Map(); }
  set(users) {
    const seen = new Set();
    for (const u of users) {
      seen.add(u.id);
      let it = this.map.get(u.id);
      if (!it) {
        const mesh = worker('#3fa9ff');
        const label = makeLabel(`📱 ${u.name}`, '#0b3a66', '#fff', 0.75);
        label.position.y = 2.4; mesh.add(label);
        this.root.add(mesh);
        it = { mesh, label, x: u.x, z: u.z, heading: 0, name: u.name, status: '' };
        this.map.set(u.id, it);
      }
      it.tx = u.x; it.tz = u.z;
      if (it.status !== u.status || it.name !== u.name) {
        it.mesh.remove(it.label);
        it.label = makeLabel(`📱 ${u.name}${u.status === 'safe' ? ' ✓대피' : ''}`, u.status === 'safe' ? '#14532d' : '#0b3a66', '#fff', 0.75);
        it.label.position.y = 2.4; it.mesh.add(it.label);
        it.status = u.status; it.name = u.name;
      }
    }
    for (const [id, it] of this.map) if (!seen.has(id)) { this.root.remove(it.mesh); this.map.delete(id); }
  }
  update(dt) {
    for (const it of this.map.values()) {
      const dx = it.tx - it.x, dz = it.tz - it.z;
      const d = Math.hypot(dx, dz);
      const ud = it.mesh.userData;
      if (d > 0.05) {
        const step = Math.min(d, dt * 2.5);
        it.x += dx / d * step; it.z += dz / d * step;
        it.heading = Math.atan2(-dz, dx);
        it.phase = (it.phase || 0) + dt * 7;
        const sw = Math.sin(it.phase) * 0.6;
        ud.legL.rotation.z = sw; ud.legR.rotation.z = -sw; ud.armL.rotation.z = -sw * 0.8; ud.armR.rotation.z = sw * 0.8;
      } else { ud.legL.rotation.z = ud.legR.rotation.z = ud.armL.rotation.z = ud.armR.rotation.z = 0; }
      it.mesh.position.set(it.x, 0, it.z);
      it.mesh.rotation.y = it.heading;
    }
  }
  get count() { return this.map.size; }
}
