// 연기 이동 예측(AI 아님, 계산) — "연기가 어느 쪽으로, 얼마나 빨리 퍼질까?"
//
// 시연용 단순 모델(가정):
//  1) 불에서 오른 연기는 천장에 부딪혀 옆으로 퍼진다(천장 제트, Alpert 식).
//     속도 U = 0.197·Q^(1/3)·H^(1/2) / r^(5/6)  (r > 0.15H),  U = 0.947·(Q/H)^(1/3)  (가까운 곳)
//     Q = 화재 크기(kW) ≈ 불 면적 × 250 kW/m²,  H = 천장 높이,  r = 불에서 떨어진 거리
//     연기 "앞머리"는 제트보다 느리므로 그 절반으로 본다.
//  2) 열린 비상구·셔터 쪽으로 공기가 빠져나가므로 연기도 그쪽으로 끌려간다(통풍).
//  3) 바깥 벽은 연기를 막고, 안쪽 벽(높이 3.4m)은 연기가 넘어가긴 하지만 느려진다. 설비는 천장 아래라 무시.
// 위 속도로 칸마다 "연기가 도착하는 시각"을 다익스트라로 구한다.
import { zoneAt } from './layout.js?v=a4f75908';

export const SMOKE_CELL = 1; // 1m 격자
export const SMOKE_TIMES = [30, 60, 120]; // 예측 시점(초)
const HRR_PER_M2 = 100; // kW/m² (초기 화재, 최대 5MW)
const FRONT_RATIO = 0.4; // 연기 앞머리 속도 = 천장 제트 속도 × 0.4
const MIN_SPEED = 0.1; // m/s
const DRAFT_GAIN = 1.2; // 통풍이 속도를 바꾸는 정도
const INNER_WALL_SLOW = 4; // 안쪽 벽을 넘을 때 4배 느림

const COMPASS = ['동', '남동', '남', '남서', '서', '북서', '북', '북동'];
const ARROW = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) {
    const k = this.k, v = this.v;
    let i = k.length; k.push(key); v.push(val);
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v, top = v[0], lk = k.pop(), lv = v.pop();
    if (k.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= k.length) break;
        if (c + 1 < k.length && k[c + 1] < k[c]) c++;
        if (k[c] >= lk) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
}

function segDist(px, pz, s) {
  const dx = s.x2 - s.x1, dz = s.z2 - s.z1, L2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - s.x1) * dx + (pz - s.z1) * dz) / L2));
  return Math.hypot(px - (s.x1 + dx * t), pz - (s.z1 + dz * t));
}

/** 천장 제트 속도(m/s). Q kW, H m, r m */
export function ceilingJetSpeed(Q, H, r) {
  if (r / H <= 0.15) return 0.947 * Math.cbrt(Q / H);
  return (0.197 * Math.cbrt(Q) * Math.sqrt(H)) / Math.pow(r, 5 / 6);
}
export const fireHRR = (r) => Math.min(5000, Math.max(300, HRR_PER_M2 * Math.PI * r * r));

/** 배치도 → 연기용 격자(벽·통풍구). 배치도가 바뀔 때 한 번만 */
export function buildSmokeGrid(layout) {
  const cols = Math.round(layout.width / SMOKE_CELL), rows = Math.round(layout.depth / SMOKE_CELL);
  const n = cols * rows, W = layout.width, D = layout.depth;
  const wall = new Uint8Array(n); // 0 열림, 1 안쪽 벽(느림), 2 막힘
  const isOuter = (s) => (s.z1 === 0 && s.z2 === 0) || (s.z1 === D && s.z2 === D) || (s.x1 === 0 && s.x2 === 0) || (s.x1 === W && s.x2 === W);
  const doors = layout.doors.map((d) => ({ x: d.x, z: d.z, h: 0.65 }));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = (c + 0.5) * SMOKE_CELL, z = (r + 0.5) * SMOKE_CELL;
      for (const s of layout.walls) {
        if (isOuter(s) || segDist(x, z, s) >= 0.55) continue;
        if (doors.some((o) => Math.hypot(x - o.x, z - o.z) <= o.h + 0.5)) continue;
        wall[r * cols + c] = 1;
      }
    }
  }
  // 통풍구: 비상구(폭 1.9m) + 셔터(폭 그대로). 연기와 공기가 빠져나가는 곳(모두 열려 있다고 가정)
  const vents = [
    ...layout.exits.map((e) => ({ x: e.x, z: e.z, w: 1.9, name: `${e.id} ${e.name}` })),
    ...layout.shutters.map((s) => ({ x: (s.x1 + s.x2) / 2, z: s.z, w: Math.abs(s.x2 - s.x1), name: s.name })),
  ];
  // 통풍 방향: 통풍구마다 거리 지도를 만들고, 각 칸에서 그 통풍구 쪽(거리가 줄어드는 쪽) 단위 벡터에 가중치를 곱해 합친다
  const dx = new Float32Array(n), dz = new Float32Array(n);
  for (const v of vents) {
    const dist = new Float32Array(n).fill(Infinity);
    const heap = new Heap();
    const [vc, vr] = [Math.min(cols - 1, Math.max(0, Math.floor(v.x / SMOKE_CELL))), Math.min(rows - 1, Math.max(0, Math.floor(v.z / SMOKE_CELL)))];
    dist[vr * cols + vc] = 0; heap.push(0, vr * cols + vc);
    while (heap.size) {
      const i = heap.pop(), c = i % cols, r = (i - c) / cols;
      for (const [oc, or] of N8) {
        const cc = c + oc, rr = r + or;
        if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
        const j = rr * cols + cc;
        const nd = dist[i] + Math.hypot(oc, or) * (wall[j] ? INNER_WALL_SLOW : 1);
        if (nd < dist[j]) { dist[j] = nd; heap.push(nd, j); }
      }
    }
    for (let i = 0; i < n; i++) {
      const c = i % cols, r = (i - c) / cols;
      let bx = 0, bz = 0, best = dist[i];
      for (const [oc, or] of N8) {
        const cc = c + oc, rr = r + or;
        if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
        const d = dist[rr * cols + cc];
        if (d < best) { best = d; bx = oc; bz = or; }
      }
      const L = Math.hypot(bx, bz);
      if (!L) continue;
      const w = Math.sqrt(v.w) / (dist[i] + 6); // 넓고 가까운 구멍일수록 세게 끈다
      dx[i] += (bx / L) * w; dz[i] += (bz / L) * w;
    }
  }
  // 세기를 0~1로(가까울수록 1에 가깝게 포화)
  for (let i = 0; i < n; i++) {
    const m = Math.hypot(dx[i], dz[i]);
    if (m > 0) { const s = Math.tanh(m * 6) / m; dx[i] *= s; dz[i] *= s; }
  }
  return { cols, rows, cell: SMOKE_CELL, wall, draftX: dx, draftZ: dz, vents, width: W, depth: D, height: layout.height || 7.5 };
}

/**
 * 연기 이동 예측.
 * @param sg buildSmokeGrid 결과
 * @param fires 감지기로 추정한 불 [{x,z,r}]
 * @returns null(불 없음) | { arrival:Float32Array(초), cols, rows, cell, fires:[{x,z,r,Q,dir,compass,arrow,speed,reach:{30,60,120},arrows:[...]}], zones:[{name,t}], exits:[{id,name,t}] }
 */
export function predictSmoke(sg, layout, fires = []) {
  if (!fires.length) return null;
  const { cols, rows, cell, wall, draftX, draftZ, height: H } = sg;
  const n = cols * rows;
  const arrival = new Float32Array(n).fill(Infinity);
  const owner = new Int8Array(n).fill(-1);
  const heap = new Heap();
  const info = fires.map((f) => ({ x: f.x, z: f.z, r: f.r, Q: fireHRR(f.r) }));
  info.forEach((f, k) => {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = (c + 0.5) * cell, z = (r + 0.5) * cell;
        if (Math.hypot(x - f.x, z - f.z) <= Math.max(cell, f.r)) {
          const i = r * cols + c;
          if (arrival[i] > 0) { arrival[i] = 0; owner[i] = k; heap.push(0, i); }
        }
      }
    }
  });
  while (heap.size) {
    const i = heap.pop();
    const t0 = arrival[i], k = owner[i], f = info[k];
    const c = i % cols, r = (i - c) / cols;
    for (const [oc, or] of N8) {
      const cc = c + oc, rr = r + or;
      if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
      const j = rr * cols + cc;
      const len = Math.hypot(oc, or) * cell;
      const x = (cc + 0.5) * cell, z = (rr + 0.5) * cell;
      const dist = Math.max(0.5, Math.hypot(x - f.x, z - f.z));
      let v = ceilingJetSpeed(f.Q, H, dist) * FRONT_RATIO;
      // 통풍: 움직이는 방향과 통풍 방향이 같으면 빨라지고 반대면 느려진다
      const ux = oc / Math.hypot(oc, or), uz = or / Math.hypot(oc, or);
      v *= Math.max(0.25, 1 + DRAFT_GAIN * (ux * draftX[j] + uz * draftZ[j]));
      v = Math.max(MIN_SPEED, v);
      if (wall[j]) v /= INNER_WALL_SLOW;
      const nt = t0 + len / v;
      if (nt < arrival[j]) { arrival[j] = nt; owner[j] = k; heap.push(nt, j); }
    }
  }

  const idx = (x, z) => Math.min(rows - 1, Math.max(0, Math.floor(z / cell))) * cols + Math.min(cols - 1, Math.max(0, Math.floor(x / cell)));
  const inside = (x, z) => x >= 0 && z >= 0 && x < cols * cell && z < rows * cell;
  // 한 방향으로 걸어 나가며 "T초 안에 연기가 닿는 가장 먼 거리"
  const rayReach = (f, ux, uz, T) => {
    let d = 0;
    for (let s = f.r; s < 120; s += 0.5) {
      const x = f.x + ux * s, z = f.z + uz * s;
      if (!inside(x, z) || arrival[idx(x, z)] > T) break;
      d = s;
    }
    return d;
  };

  // 불마다: 주 방향(불 주변 통풍 방향) · 그 방향 속도 · 퍼지는 범위
  const out = info.map((f, k) => {
    const [ax, az] = draftNear(sg, f.x, f.z);
    const pull = Math.hypot(ax, az);
    // 8방향마다 60초 도달 거리
    const sect = Array.from({ length: 8 }, (_, s) => {
      const a = s * Math.PI / 4, ux = Math.cos(a), uz = Math.sin(a);
      return { s, ux, uz, d60: rayReach(f, ux, uz, 60) };
    });
    let ux, uz;
    if (pull > 0.05) { ux = ax / pull; uz = az / pull; } else {
      const b = sect.reduce((p, q) => (q.d60 > p.d60 ? q : p)); ux = b.ux; uz = b.uz; // 통풍이 거의 없으면 가장 멀리 가는 쪽
    }
    const s8 = ((Math.round(Math.atan2(uz, ux) / (Math.PI / 4)) % 8) + 8) % 8;
    const len60 = rayReach(f, ux, uz, 60);
    // 그 방향 앞머리 속도: 불 가장자리 → 60초 지점(벽에 먼저 닿으면 그 지점까지)
    let speed = 0;
    {
      const x = f.x + ux * len60, z = f.z + uz * len60;
      const t = inside(x, z) ? arrival[idx(x, z)] : 60;
      speed = t > 0 ? Math.max(0, len60 - f.r) / t : 0;
    }
    const reach = {};
    for (const T of SMOKE_TIMES) {
      let m = 0;
      for (let i = 0; i < n; i++) {
        if (owner[i] !== k || arrival[i] > T) continue;
        const c = i % cols, r = (i - c) / cols;
        m = Math.max(m, Math.hypot((c + 0.5) * cell - f.x, (r + 0.5) * cell - f.z));
      }
      reach[T] = round1(m);
    }
    // 끝점이 향하는 곳(구역·통풍구)
    const tipX = f.x + ux * Math.max(len60, f.r + 4), tipZ = f.z + uz * Math.max(len60, f.r + 4);
    const towardZone = zoneAt(layout, Math.min(layout.width - 0.5, Math.max(0.5, tipX)), Math.min(layout.depth - 0.5, Math.max(0.5, tipZ)));
    let towardVent = null, vd = Infinity;
    for (const v of sg.vents) {
      const vx = v.x - f.x, vz = v.z - f.z, L = Math.hypot(vx, vz);
      if ((vx * ux + vz * uz) / (L || 1) > 0.8 && L < vd) { vd = L; towardVent = v.name; }
    }
    return {
      x: f.x, z: f.z, r: f.r, Q: Math.round(f.Q), reach, pull: round1(pull),
      dir: [ux, uz], length: Math.max(len60, f.r + 3), compass: COMPASS[s8], arrow: ARROW[s8], speed: round1(speed),
      towardZone, towardVent,
    };
  });

  // 구역·비상구별 연기 도착 예상 시각
  const zoneT = new Map();
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(arrival[i])) continue;
    const c = i % cols, r = (i - c) / cols;
    const name = zoneAt(layout, (c + 0.5) * cell, (r + 0.5) * cell);
    if (!zoneT.has(name) || arrival[i] < zoneT.get(name)) zoneT.set(name, arrival[i]);
  }
  const at = (x, z) => {
    const c = Math.min(cols - 1, Math.max(0, Math.floor(x / cell))), r = Math.min(rows - 1, Math.max(0, Math.floor(z / cell)));
    let t = Infinity; // 비상구는 벽 위라 안쪽 한 칸까지 본다
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const cc = c + dc, rr = r + dr;
      if (cc >= 0 && rr >= 0 && cc < cols && rr < rows) t = Math.min(t, arrival[rr * cols + cc]);
    }
    return t;
  };
  const zones = [...zoneT].map(([name, t]) => ({ name, t: Math.round(t) })).sort((a, b) => a.t - b.t);
  const exits = layout.exits.map((e) => ({ id: e.id, name: e.name, t: Math.round(at(e.x, e.z)) })).sort((a, b) => a.t - b.t);
  return { arrival, cols, rows, cell, fires: out, zones, exits };
}

/** 사람이 읽는 한 줄 요약 */
export function smokeSummary(p) {
  if (!p) return '';
  const f = p.fires[0];
  const to = f.towardVent ? `${f.towardVent} 쪽` : `${f.towardZone} 쪽`;
  return `연기는 ${f.compass}쪽(${to})으로 약 ${f.speed}m/s 속도로 퍼질 것으로 예상됩니다. 1분 뒤 최대 ${Math.round(f.reach[60])}m, 2분 뒤 ${Math.round(f.reach[120])}m까지 번질 수 있습니다.`;
}

/** (x,z) 주변 rad m 안의 통풍 벡터 평균 = 그 자리 연기가 끌려가는 방향·세기(0~1) */
export function draftNear(sg, x, z, rad = 8) {
  let ax = 0, az = 0, cnt = 0;
  for (let r = 0; r < sg.rows; r++) for (let c = 0; c < sg.cols; c++) {
    if (Math.hypot((c + 0.5) * sg.cell - x, (r + 0.5) * sg.cell - z) > rad) continue;
    const i = r * sg.cols + c; ax += sg.draftX[i]; az += sg.draftZ[i]; cnt++;
  }
  return cnt ? [ax / cnt, az / cnt] : [0, 0];
}

/**
 * 대피 경로 위에서 "사람보다 연기가 먼저 오는 곳" 찾기.
 * points: 경로 꺾임점 [[x,z]...], walk: 보행 속도(m/s). 사람이 그 지점에 닿는 시각 vs 연기 도착 시각.
 * @returns null(안전) | { x, z, meters, personT, smokeT }
 */
export function routeSmokeRisk(p, points, walk = 1.2, margin = 10) {
  if (!p || !points || points.length < 2) return null;
  let s = 0;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i];
    const L = Math.hypot(bx - ax, bz - az);
    for (let d = 0; d < L; d += 0.5) {
      const x = ax + (bx - ax) * d / L, z = az + (bz - az) * d / L;
      const personT = (s + d) / walk, smokeT = smokeAt(p, x, z);
      if (smokeT < personT + margin) return { x, z, meters: Math.round(s + d), personT: Math.round(personT), smokeT: Math.round(smokeT) };
    }
    s += L;
  }
  return null;
}

/** 칸 좌표의 연기 도착 시각(초) */
export function smokeAt(p, x, z) {
  if (!p) return Infinity;
  const c = Math.min(p.cols - 1, Math.max(0, Math.floor(x / p.cell))), r = Math.min(p.rows - 1, Math.max(0, Math.floor(z / p.cell)));
  return p.arrival[r * p.cols + c];
}

const round1 = (v) => Math.round(v * 10) / 10;
