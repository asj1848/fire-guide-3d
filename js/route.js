// 경로 계산(AI 아님, 항상 같은 정답): 다익스트라(Dijkstra, 가까운 칸부터 넓혀 가며 최단거리 찾기)
// 모든 비상구에서 동시에 거꾸로 퍼져 나가 "각 칸 → 가장 가까운 비상구까지 비용"을 한 번에 구한다.
// 불난 곳은 막고, 연기 구역은 비싸게 만들어 돌아가게 한다.
import { toCell, cellCenter, nearestFree, landmarkNear, zoneAt } from './layout.js?v=b4607783';

export const WALK_MPS = 1.2; // 대피 보행 속도 가정(1.2 m/s)
export const SMOKE_EXTRA = 5; // 연기 구역 반경 = 불 반경 + 5m

class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) {
    const k = this.k, v = this.v;
    let i = k.length; k.push(key); v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p]; i = p;
    }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v;
    const top = v[0];
    const lk = k.pop(), lv = v.pop();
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

const N8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

// 연기 예측 반영: "내가 그 칸에 닿는 시각"보다 연기가 먼저 오면 위험.
// 여유(연기 도착 - 내 도착)가 0초 이하면 1, SMOKE_SLACK초 이상이면 0
export const SMOKE_SLACK = 30;
export const SMOKE_PRED_COST = 5;
export const SMOKE_TIGHT = 10; // 연기보다 10초 이내로 앞서면 "경로에 연기" 경고(smoke.js routeSmokeRisk 기본값과 같음)
export function smokeDanger(smokeT, personT) {
  if (!Number.isFinite(smokeT)) return 0;
  const slack = smokeT - personT;
  return slack >= SMOKE_SLACK ? 0 : slack <= 0 ? 1 : 1 - slack / SMOKE_SLACK;
}

/** 칸마다 불(막힘)·연기(비쌈) 표시 */
export function hazardMap(grid, fires = []) {
  const n = grid.cols * grid.rows;
  const fire = new Uint8Array(n);
  const smoke = new Float32Array(n);
  if (!fires.length) return { fire, smoke };
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const [x, z] = cellCenter(grid, c, r);
      const i = r * grid.cols + c;
      for (const f of fires) {
        const d = Math.hypot(x - f.x, z - f.z);
        if (d <= f.r) fire[i] = 1;
        else if (d <= f.r + SMOKE_EXTRA) smoke[i] = Math.max(smoke[i], 1 - (d - f.r) / SMOKE_EXTRA);
      }
    }
  }
  return { fire, smoke };
}

/**
 * 거리 지도 만들기.
 * @param {object} opts {metric:true}면 순수 거리(m)만, sources를 주면 그 점들에서 출발,
 *   smokeT: (x,z) → 연기 도착 예상 시각(초) — 연기 이동 예측(smoke.js)을 경로에 반영
 * @returns {{dist:Float32Array, src:Int16Array, closedExits:number[], hz:object}}
 */
export function computeField(grid, layout, fires = [], opts = {}) {
  const { cols, rows, blocked, goal, near } = grid;
  const n = cols * rows;
  const hz = hazardMap(grid, opts.metric ? [] : fires);
  // 칸마다 연기 도착 예상 시각(있으면 findRoute가 시간까지 따져 길을 찾는다)
  let smokeArr = null;
  if (opts.smokeT && !opts.metric && fires.length) {
    smokeArr = new Float32Array(n);
    for (let i = 0; i < n; i++) { const c = i % cols; const [x, z] = cellCenter(grid, c, (i - c) / cols); smokeArr[i] = opts.smokeT(x, z); }
  }
  const dist = new Float32Array(n).fill(Infinity);
  const src = new Int16Array(n).fill(-1);
  const heap = new Heap();
  const closedExits = [];

  if (opts.sources) {
    opts.sources.forEach((p, k) => {
      const f = nearestFree(grid, p.x, p.z, 4);
      if (!f) return;
      const i = f[1] * cols + f[0];
      dist[i] = 0; src[i] = k; heap.push(0, i);
    });
  } else {
    layout.exits.forEach((e, k) => {
      // 비상구가 불 반경 + 1.5m 안이면 닫힌 것으로 본다
      if (!opts.metric && fires.some((f) => Math.hypot(e.x - f.x, e.z - f.z) <= f.r + 1.5)) closedExits.push(k);
    });
    for (let i = 0; i < n; i++) {
      if (goal[i] && !closedExits.includes(goal[i] - 1) && !hz.fire[i]) { dist[i] = 0; src[i] = goal[i] - 1; heap.push(0, i); }
    }
  }
  const mult = (i) => (opts.metric ? 1 : 1 + near[i] * 0.6 + hz.smoke[i] * 6);
  while (heap.size) {
    const i = heap.pop();
    const d0 = dist[i];
    const c = i % cols, r = (i - c) / cols;
    for (const [dc, dr, len] of N8) {
      const cc = c + dc, rr = r + dr;
      if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
      const j = rr * cols + cc;
      if (blocked[j] || hz.fire[j]) continue;
      if (dc && dr && (blocked[r * cols + cc] || blocked[rr * cols + c])) continue; // 모서리 끼어가기 금지
      const nd = d0 + len * grid.cell * mult(j);
      if (nd < dist[j]) { dist[j] = nd; src[j] = src[i]; heap.push(nd, j); }
    }
  }
  return { dist, src, closedExits, hz, smokeArr };
}

/**
 * 연기 예측이 있을 때: 출발점에서 앞으로 퍼지며 찾는다(다익스트라).
 * 칸마다 "여기까지 걸어온 거리 ÷ 보행 속도 = 내가 닿는 시각"을 알 수 있으므로,
 * 그때 이미 연기가 와 있거나 곧 올 칸만 비싸게 한다. 내가 먼저 지나갈 수 있는 곳은 벌점 없음.
 * @returns 출발 칸 → 비상구 칸 목록(못 찾으면 null)
 */
function forwardSearch(grid, field, startIdx) {
  const { cols, rows, blocked, goal, near } = grid;
  const { hz, smokeArr, closedExits } = field;
  const n = cols * rows;
  const cost = new Float32Array(n).fill(Infinity);
  const walk = new Float32Array(n);
  const prev = new Int32Array(n).fill(-1);
  const heap = new Heap();
  cost[startIdx] = 0; heap.push(0, startIdx);
  const isGoal = (i) => goal[i] && !closedExits.includes(goal[i] - 1) && !hz.fire[i];
  while (heap.size) {
    const i = heap.pop();
    if (isGoal(i)) {
      const cells = [];
      for (let k = i; k >= 0; k = prev[k]) cells.push(k);
      return cells.reverse();
    }
    const c = i % cols, r = (i - c) / cols;
    for (const [dc, dr, len] of N8) {
      const cc = c + dc, rr = r + dr;
      if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
      const j = rr * cols + cc;
      if (blocked[j] || hz.fire[j]) continue;
      if (dc && dr && (blocked[r * cols + cc] || blocked[rr * cols + c])) continue;
      const w = walk[i] + len * grid.cell;
      const m = 1 + near[j] * 0.6 + hz.smoke[j] * 6 + smokeDanger(smokeArr[j], w / WALK_MPS) * SMOKE_PRED_COST;
      const nc = cost[i] + len * grid.cell * m;
      if (nc < cost[j]) { cost[j] = nc; walk[j] = w; prev[j] = i; heap.push(nc, j); }
    }
  }
  return null;
}

/** 두 점 사이를 똑바로 걸어갈 수 있는가(벽·불 없음, 연기 덜한 곳) */
export function lineFree(grid, hz, a, b, smokeMax) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const steps = Math.max(1, Math.ceil(L / 0.15));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
    // 몸 폭(±0.2m)도 확인
    for (const [ox, oz] of [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]]) {
      const [c, r] = toCell(grid, x + ox, z + oz);
      const i = r * grid.cols + c;
      if (grid.blocked[i] || hz.fire[i] || hz.smoke[i] > smokeMax + 0.05) return false;
    }
  }
  return true;
}

const COMPASS = ['동', '남동', '남', '남서', '서', '북서', '북', '북동'];
export const COMPASS_KEYS = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
function compassOf(dx, dz) {
  const a = Math.atan2(dz, dx); // z가 남쪽(아래)
  const k = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
  return k;
}

/**
 * 출발점 → 가장 가까운(안전한) 비상구까지 경로
 * @returns {{ok:false, reason} | {ok:true, exit, exitIndex, points, length, seconds, steps, startZone, smokeOnPath}}
 */
export function findRoute(grid, layout, field, x, z) {
  const start = nearestFree(grid, x, z);
  if (!start) return { ok: false, reason: 'no_start' };
  const { cols } = grid;
  let i = start[1] * cols + start[0];
  if (!Number.isFinite(field.dist[i])) return { ok: false, reason: field.hz.fire[i] ? 'in_fire' : 'no_route' };
  // 연기 예측이 있으면 시간까지 따지는 앞으로 찾기, 없으면 거리 지도를 따라 내려가기
  let cells = field.smokeArr ? forwardSearch(grid, field, i) : null;
  if (cells) i = cells[cells.length - 1];
  else {
    cells = [i];
    let guard = grid.cols * grid.rows;
    while (field.dist[i] > 0 && guard-- > 0) {
      const c = i % cols, r = (i - c) / cols;
      let best = -1, bd = field.dist[i];
      for (const [dc, dr] of N8) {
        const cc = c + dc, rr = r + dr;
        if (cc < 0 || rr < 0 || cc >= cols || rr >= grid.rows) continue;
        const j = rr * cols + cc;
        if (field.dist[j] < bd) { bd = field.dist[j]; best = j; }
      }
      if (best < 0) break;
      i = best;
      cells.push(i);
    }
  }
  const exitIndex = grid.goal[i] ? grid.goal[i] - 1 : field.src[i];
  const exit = layout.exits[exitIndex];
  const raw = cells.map((k) => cellCenter(grid, k % cols, Math.floor(k / cols)));
  // 비상구 문까지 이어 그리기
  raw.push([exit.x, exit.z]);

  // 다듬기(string pulling): 보이는 가장 먼 점으로 바로 간다
  const pts = [raw[0]];
  let a = 0;
  while (a < raw.length - 1) {
    let b = raw.length - 1;
    const smokeA = field.hz.smoke[cells[Math.min(a, cells.length - 1)]] || 0;
    while (b > a + 1) {
      const smokeB = field.hz.smoke[cells[Math.min(b, cells.length - 1)]] || 0;
      if (lineFree(grid, field.hz, raw[a], raw[b], Math.max(smokeA, smokeB))) break;
      b--;
    }
    pts.push(raw[b]);
    a = b;
  }

  let length = 0;
  let smokeOnPath = 0;
  for (let k = 1; k < pts.length; k++) length += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
  for (const k of cells) smokeOnPath = Math.max(smokeOnPath, field.hz.smoke[k]);
  // 예측 연기: 내가 그 칸에 닿을 때 연기가 와 있으면 "경로에 연기"
  let smokePredOnPath = 0;
  if (field.smokeArr) {
    let w = 0;
    for (let k = 0; k < cells.length; k++) {
      if (k) { const a = cells[k - 1], b = cells[k]; w += Math.hypot((a % cols) - (b % cols), Math.floor(a / cols) - Math.floor(b / cols)) * grid.cell; }
      smokePredOnPath = Math.max(smokePredOnPath, smokeDanger(field.smokeArr[cells[k]], w / WALK_MPS));
    }
    // 안내문 "경로에 연기" 경고는 여유 10초 이하일 때만(관제 화면 연기 카드와 같은 기준)
    if (smokePredOnPath >= 1 - SMOKE_TIGHT / SMOKE_SLACK) smokeOnPath = Math.max(smokeOnPath, smokePredOnPath);
  }

  const steps = buildSteps(layout, pts, exit);
  return {
    ok: true, exit, exitIndex, points: pts, length, seconds: length / WALK_MPS, steps,
    startZone: zoneAt(layout, x, z), smokeOnPath, smokePredOnPath, closedExits: field.closedExits.map((k) => layout.exits[k].id),
  };
}

/** 꺾이는 곳마다 안내 단계 만들기(좌/우는 위에서 내려다본 기준, z가 아래쪽) */
export function buildSteps(layout, pts, exit) {
  // 짧은 꺾임은 합친다
  const segs = [];
  for (let k = 1; k < pts.length; k++) {
    const dx = pts[k][0] - pts[k - 1][0], dz = pts[k][1] - pts[k - 1][1];
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const last = segs[segs.length - 1];
    if (last) {
      const ang = angleBetween(last.dx, last.dz, dx, dz);
      if (Math.abs(ang) < 25 || len < 1.2) {
        last.dx += dx; last.dz += dz; last.len += len; last.end = pts[k];
        continue;
      }
    }
    segs.push({ dx, dz, len, start: pts[k - 1], end: pts[k] });
  }
  const steps = [];
  segs.forEach((s, k) => {
    let turn = 'start';
    if (k > 0) {
      const ang = angleBetween(segs[k - 1].dx, segs[k - 1].dz, s.dx, s.dz);
      const a = Math.abs(ang);
      const side = ang > 0 ? 'right' : 'left';
      turn = a < 25 ? 'straight' : a < 60 ? `slight-${side}` : a > 150 ? 'back' : side;
    }
    const mid = s.end;
    const lm = landmarkNear(layout, mid[0], mid[1], 5) || landmarkNear(layout, s.start[0], s.start[1], 5);
    steps.push({
      turn,
      meters: Math.max(1, Math.round(s.len)),
      compass: COMPASS_KEYS[compassOf(s.dx, s.dz)],
      compassKo: COMPASS[compassOf(s.dx, s.dz)],
      at: [Math.round(s.start[0] * 10) / 10, Math.round(s.start[1] * 10) / 10],
      landmark: lm ? lm.name : null,
      landmarkType: lm ? lm.type : null,
      zone: zoneAt(layout, mid[0], mid[1]),
    });
  });
  steps.push({ turn: 'exit', meters: 0, exitId: exit.id, exitName: exit.name, at: [exit.x, exit.z] });
  return steps;
}

/** 각도(도), 양수 = 오른쪽(시계 방향, z가 아래인 화면 기준) */
export function angleBetween(ax, az, bx, bz) {
  const cross = ax * bz - az * bx;
  const dot = ax * bx + az * bz;
  return (Math.atan2(cross, dot) * 180) / Math.PI;
}

/** 비상구 → 건물 밖으로 걸어서 가장 가까운 집결지 */
export function assemblyFor(layout, exit) {
  let best = layout.assembly[0], bd = Infinity;
  for (const a of layout.assembly) {
    const d = pathLength(outdoorPath(layout, exit, a));
    if (d < bd) { bd = d; best = a; }
  }
  return best;
}
const pathLength = (p) => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);

/**
 * 비상구 → 집결지까지 건물 밖으로 걷는 길.
 * 문을 나와 바깥으로 몇 걸음 나간 뒤, 건물 둘레(벽에서 margin만큼 떨어진 사각형)를 따라 짧은 쪽으로 돌아서 집결지로 간다.
 * (직선으로 가면 옆문·뒷문에서 나온 사람이 건물 안을 가로질러 버린다)
 * @returns {Array<[x,z]>} 비상구 지점부터 집결지까지
 */
export function outdoorPath(layout, exit, asm, margin = 3) {
  const W = layout.width, D = layout.depth;
  const x0 = -margin, z0 = -margin, x1 = W + margin, z1 = D + margin;
  // 비상구가 붙은 벽(가장 가까운 바깥 벽)으로 바깥 방향을 정한다
  const sides = [['W', exit.x], ['E', W - exit.x], ['N', exit.z], ['S', D - exit.z]].sort((a, b) => a[1] - b[1]);
  const side = sides[0][0];
  const clampX = (x) => Math.min(x1, Math.max(x0, x)), clampZ = (z) => Math.min(z1, Math.max(z0, z));
  const out = side === 'W' ? [x0, clampZ(exit.z)] : side === 'E' ? [x1, clampZ(exit.z)] : side === 'N' ? [clampX(exit.x), z0] : [clampX(exit.x), z1];
  const path = [[exit.x, exit.z], out];
  // 집결지가 둘레 사각형 안쪽(건물에 바짝 붙음)이면 그냥 바로 간다
  if (asm.x > x0 && asm.x < x1 && asm.z > z0 && asm.z < z1) { path.push([asm.x, asm.z]); return path; }
  // 둘레를 한 줄로 편 좌표 t: 왼쪽 위 → 오른쪽 위 → 오른쪽 아래 → 왼쪽 아래
  const w = x1 - x0, d = z1 - z0, P = 2 * (w + d);
  const toT = ([x, z]) => {
    if (Math.abs(z - z0) < 1e-6) return x - x0;
    if (Math.abs(x - x1) < 1e-6) return w + (z - z0);
    if (Math.abs(z - z1) < 1e-6) return w + d + (x1 - x);
    return 2 * w + d + (z1 - z);
  };
  const corners = [[w, [x1, z0]], [w + d, [x1, z1]], [2 * w + d, [x0, z1]], [P, [x0, z0]]];
  const target = [clampX(asm.x), clampZ(asm.z)]; // 둘레에서 집결지에 가장 가까운 점
  const ta = toT(out), tb = toT(target);
  const fwd = ((tb - ta) % P + P) % P;
  const dir = fwd <= P - fwd ? 1 : -1;
  const len = dir > 0 ? fwd : P - fwd;
  // 지나가는 모서리를 순서대로 넣는다
  const pass = [];
  for (const [t, pt] of [...corners, ...corners.map(([t2, p2]) => [t2 + P, p2])]) {
    const rel = dir > 0 ? t - ta : ta - (t - P);
    if (rel > 1e-6 && rel < len - 1e-6) pass.push([rel, pt]);
  }
  pass.sort((a, b) => a[0] - b[0]);
  for (const [, pt] of pass) path.push(pt);
  if (Math.hypot(target[0] - out[0], target[1] - out[1]) > 1e-6) path.push(target);
  path.push([asm.x, asm.z]);
  return path;
}

/**
 * 안전 점검용 숫자(AI 보고서의 근거): 모든 칸에서 비상구까지 걷는 거리, 소화기까지 거리, 비상구 앞 장애물
 */
export function inspectMetrics(grid, layout, opts = {}) {
  const EXIT_LIMIT = opts.exitLimit ?? 50; // 참고 기준(가정): 가장 가까운 비상구까지 보행거리 50m
  const EXT_LIMIT = opts.extLimit ?? 20; // 참고 기준: 소화기까지 보행거리 20m
  const fe = computeField(grid, layout, [], { metric: true });
  const ext = layout.safety.filter((s) => s.type === 'extinguisher');
  const fx = ext.length ? computeField(grid, layout, [], { metric: true, sources: ext }) : null;
  let free = 0, unreachable = 0, overExit = 0, overExt = 0, maxExit = 0, maxAt = null;
  const perExit = layout.exits.map(() => 0);
  const farZones = {};
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const i = r * grid.cols + c;
      if (grid.blocked[i]) continue;
      free++;
      const d = fe.dist[i];
      if (!Number.isFinite(d)) { unreachable++; continue; }
      perExit[fe.src[i]]++;
      if (d > maxExit) { maxExit = d; maxAt = cellCenter(grid, c, r); }
      if (d > EXIT_LIMIT) overExit++;
      if (!fx || !(fx.dist[i] <= EXT_LIMIT)) {
        overExt++;
        const [cx, cz] = cellCenter(grid, c, r);
        const zn = zoneAt(layout, cx, cz);
        farZones[zn] = (farZones[zn] || 0) + 1;
      }
    }
  }
  // 비상구 앞 2.5m 안의 물건
  const blockedExits = [];
  for (const e of layout.exits) {
    for (const ob of layout.objects) {
      const dx = Math.max(0, Math.abs(e.x - ob.x) - ob.w / 2);
      const dz = Math.max(0, Math.abs(e.z - ob.z) - ob.d / 2);
      const d = Math.hypot(dx, dz);
      if (d < 3.5 && ob.type !== 'column') blockedExits.push({ exit: e.id, exitName: e.name, object: ob.name, meters: Math.round(d * 10) / 10 });
    }
  }
  const area = (k) => Math.round(k * grid.cell * grid.cell);
  return {
    building: { name: layout.name, width: layout.width, depth: layout.depth, walkableM2: area(free) },
    criteria: { exitWalkLimitM: EXIT_LIMIT, extinguisherWalkLimitM: EXT_LIMIT, note: '참고용 가정 기준' },
    exits: layout.exits.map((e, k) => ({ id: e.id, name: e.name, servesM2: area(perExit[k]) })),
    maxWalkToExitM: Math.round(maxExit),
    maxWalkAt: maxAt ? { x: Math.round(maxAt[0]), z: Math.round(maxAt[1]), zone: zoneAt(layout, maxAt[0], maxAt[1]) } : null,
    unreachableM2: area(unreachable),
    overExitLimitM2: area(overExit),
    extinguishers: ext.length,
    extinguisherGapM2: area(overExt),
    extinguisherGapZones: Object.entries(farZones).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([zone, k]) => ({ zone, m2: area(k) })),
    objectsNearExits: blockedExits.slice(0, 8),
    hazardousStores: layout.objects.filter((o) => o.type === 'drums' || o.type === 'tank').map((o) => o.name),
  };
}
