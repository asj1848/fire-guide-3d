// 배치도(layout) 데이터: 기본 가상 공장 + AI 결과 검사 + 격자(grid, 0.5m 칸)로 바꾸기 + QR 자동 배치
// 브라우저와 Node(테스트) 양쪽에서 쓰므로 DOM을 쓰지 않는다.
// 좌표: x는 서→동(오른쪽), z는 북→남(아래쪽), 단위 m. 건물 왼쪽 위 모서리가 (0,0).

export const CELL = 0.5; // 격자 한 칸 = 0.5m

// 장애물(지나갈 수 없는) 물체 종류와 한국어 이름
export const OBJECT_TYPES = {
  cnc: '가공기(CNC)', press: '프레스', conveyor: '컨베이어', robot: '로봇 셀', rack: '자재 랙',
  pallet: '팔레트 적재', forklift: '지게차', desk: '책상', table: '회의 테이블', locker: '사물함',
  workbench: '작업대', drums: '위험물 드럼', tank: '저장 탱크', elevator: '화물 리프트', column: '기둥',
  cabinet: '공구함',
};
// 지나갈 수 있는 안전 설비(장애물 아님)
export const SAFETY_TYPES = { extinguisher: '소화기', hydrant: '옥내소화전', alarm: '발신기(화재 버튼)' };

const r1 = (n) => Math.round(n * 10) / 10;

/** 기본 가상 공장(실제 회사·건물과 무관한 예시) */
export function defaultLayout() {
  const W = 64, D = 40;
  const o = (type, x, z, w, d, name, extra = {}) => ({ type, x, z, w, d, name: name || OBJECT_TYPES[type], ...extra });
  const objects = [
    // 사무동
    o('desk', 2.6, 3, 1.6, 0.8, '사무실 책상 1'), o('desk', 5.6, 3, 1.6, 0.8, '사무실 책상 2'),
    o('desk', 2.6, 6.6, 1.6, 0.8, '사무실 책상 3'), o('desk', 5.6, 6.6, 1.6, 0.8, '사무실 책상 4'),
    o('locker', 12, 0.55, 6, 0.6, '탈의실 사물함'), o('table', 12, 6, 4, 1.6, '회의 테이블'),
    // 생산 A라인
    o('conveyor', 37, 7, 30, 1.2, 'A라인 컨베이어'),
    o('cnc', 25, 3.8, 3.2, 2.4, 'CNC 1호기'), o('cnc', 30.5, 3.8, 3.2, 2.4, 'CNC 2호기'), o('cnc', 36, 3.8, 3.2, 2.4, 'CNC 3호기'),
    o('press', 44, 3.9, 3, 2.6, '프레스 1호기'),
    o('robot', 28, 9.6, 2.4, 2.4, '용접 로봇 A1'), o('robot', 40, 9.6, 2.4, 2.4, '용접 로봇 A2'),
    // 생산 B라인
    o('conveyor', 37, 18.4, 30, 1.2, 'B라인 컨베이어'),
    o('cnc', 26, 15.6, 3.2, 2.4, 'CNC 4호기'), o('cnc', 31.5, 15.6, 3.2, 2.4, 'CNC 5호기'),
    o('press', 38, 15.7, 3, 2.6, '프레스 2호기'), o('press', 44, 15.7, 3, 2.6, '프레스 3호기'),
    o('robot', 30, 21, 2.4, 2.4, '조립 로봇 B1'), o('workbench', 40, 21, 3, 1.2, 'B라인 검사대'),
    o('workbench', 46, 21, 3, 1.2, 'B라인 포장대'),
    // 기둥
    ...[24, 36, 48].map((x, i) => o('column', x, 10.9, 0.5, 0.5, `기둥 C${i + 1}`)),
    ...[30, 42].map((x, i) => o('column', x, 24, 0.5, 0.5, `기둥 C${i + 4}`)),
    // 자재 창고 랙(가운데 교차 통로 x 11~13)
    o('rack', 7, 25.6, 8, 1.2, '자재 랙 1열 서쪽'), o('rack', 17, 25.6, 8, 1.2, '자재 랙 1열 동쪽'),
    o('rack', 7, 29.6, 8, 2.4, '자재 랙 2열 서쪽'), o('rack', 17, 29.6, 8, 2.4, '자재 랙 2열 동쪽'),
    o('rack', 7, 33.6, 8, 2.4, '자재 랙 3열 서쪽'), o('rack', 17, 33.6, 8, 2.4, '자재 랙 3열 동쪽'),
    o('rack', 17, 37.4, 8, 1.2, '자재 랙 4열'),
    o('forklift', 24.6, 36.4, 1.3, 3, '지게차 1호'),
    // 정비 작업장
    o('workbench', 26, 27, 3, 1.2, '정비 작업대 1'), o('workbench', 31, 27, 3, 1.2, '정비 작업대 2'),
    o('cabinet', 34.6, 26, 1.6, 0.6, '공구함'),
    o('elevator', 36, 38.2, 3, 3, '화물 리프트'),
    // 출하장
    o('pallet', 42, 29, 1.2, 1.2, '출하 팔레트 1'), o('pallet', 43.6, 29, 1.2, 1.2, '출하 팔레트 2'),
    o('pallet', 42, 31.4, 1.2, 1.2, '출하 팔레트 3'), o('pallet', 45.2, 29, 1.2, 1.2, '출하 팔레트 4'),
    o('forklift', 48, 34, 3, 1.3, '지게차 2호'),
    // 위험물 저장소
    o('drums', 58, 22.5, 4, 2, '위험물 드럼(인화성)'), o('drums', 58, 29.5, 4, 2, '위험물 드럼(도료)'),
    o('tank', 62, 26, 2.4, 2.4, '용제 저장 탱크'),
  ];
  const s = (type, x, z) => ({ type, x, z, name: SAFETY_TYPES[type] });
  const safety = [
    s('extinguisher', 7.6, 10.4), s('extinguisher', 16.6, 9.5), s('extinguisher', 0.4, 17), s('extinguisher', 21, 1),
    s('extinguisher', 33, 1), s('extinguisher', 48.5, 1), s('extinguisher', 63.6, 8), s('extinguisher', 24.4, 11),
    s('extinguisher', 36.4, 11), s('extinguisher', 48.4, 11), s('extinguisher', 11.8, 23.6), s('extinguisher', 0.4, 32),
    s('extinguisher', 29.4, 24.4), s('extinguisher', 53.6, 25), s('extinguisher', 38.4, 39.6), s('extinguisher', 58, 39.6),
    s('hydrant', 17.4, 13), s('hydrant', 52.6, 13), s('hydrant', 22.6, 39.6), s('hydrant', 50, 24.5),
    s('alarm', 17.4, 14.6), s('alarm', 52.6, 14.6), s('alarm', 22.6, 38.4), s('alarm', 0.4, 22),
  ];
  return {
    name: '가상 공장 1동 (예시)',
    width: W, depth: D, height: 7.5,
    walls: [
      // 바깥 벽
      { x1: 0, z1: 0, x2: W, z2: 0 }, { x1: W, z1: 0, x2: W, z2: D },
      { x1: W, z1: D, x2: 0, z2: D }, { x1: 0, z1: D, x2: 0, z2: 0 },
      // 사무동
      { x1: 16, z1: 0, x2: 16, z2: 11 }, { x1: 0, z1: 11, x2: 16, z2: 11 }, { x1: 8, z1: 0, x2: 8, z2: 11 },
      // 위험물 저장소
      { x1: 54, z1: 20, x2: W, z2: 20 }, { x1: 54, z1: 20, x2: 54, z2: 32 }, { x1: 54, z1: 32, x2: W, z2: 32 },
    ],
    doors: [
      { x: 16, z: 8, name: '사무동 동쪽 문' }, { x: 12, z: 11, name: '탈의실 문' }, { x: 4, z: 11, name: '사무실 문' },
      { x: 8, z: 9, name: '사무실 안쪽 문' }, { x: 54, z: 26, name: '위험물 저장소 문' },
    ],
    exits: [
      { id: 'E1', name: '남쪽 정문 비상구', x: 30, z: D },
      { id: 'E2', name: '서쪽 비상구', x: 0, z: 18 },
      { id: 'E3', name: '동쪽 비상구', x: W, z: 12 },
      { id: 'E4', name: '북쪽 비상구', x: 44, z: 0 },
      { id: 'E5', name: '창고 비상구', x: 8, z: D },
    ],
    shutters: [{ x1: 44, x2: 52, z: D, name: '출하장 셔터' }],
    zones: [
      { name: '사무실', x: 0, z: 0, w: 8, d: 11 }, { name: '탈의실·회의실', x: 8, z: 0, w: 8, d: 11 },
      { name: '생산 A라인', x: 17, z: 1, w: 36, d: 10 }, { name: '중앙 통로', x: 17, z: 11, w: 47, d: 3 },
      { name: '생산 B라인', x: 17, z: 14, w: 36, d: 9 }, { name: '서쪽 통로', x: 0, z: 11, w: 17, d: 13 },
      { name: '자재 창고', x: 0, z: 24, w: 23, d: 16 }, { name: '정비 작업장', x: 23, z: 24, w: 15, d: 16 },
      { name: '출하장', x: 38, z: 24, w: 16, d: 16 }, { name: '위험물 저장소', x: 54, z: 20, w: 10, d: 12 },
      { name: '출하장 동쪽', x: 54, z: 32, w: 10, d: 8 },
      { name: '동쪽 통로', x: 53, z: 0, w: 11, d: 20 },
    ],
    lanes: [
      { x1: 17, z1: 12.5, x2: 64, z2: 12.5 }, { x1: 19.5, z1: 0.5, x2: 19.5, z2: 39.5 },
      { x1: 0.5, z1: 23.3, x2: 54, z2: 23.3 }, { x1: 30, z1: 23.3, x2: 30, z2: 39.5 },
      { x1: 0.5, z1: 18, x2: 19.5, z2: 18 }, { x1: 44, z1: 0.5, x2: 44, z2: 12.5 },
    ],
    objects,
    safety,
    assembly: [
      { id: 'A1', name: '정문 앞 주차장 집결지', x: 30, z: 47 },
      { id: 'A2', name: '북쪽 마당 집결지', x: 30, z: -7 },
    ],
    qr: [], // 비어 있으면 autoPlaceQR로 자동 배치
  };
}

// ---------- AI 결과 검사 ----------
const num = (v, lo, hi, dflt = null) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(hi, Math.max(lo, n));
};
const txt = (v, max, dflt = '') => (typeof v === 'string' && v.trim() ? [...v.trim()].slice(0, max).join('') : dflt);

/**
 * AI가 준(또는 파일에서 읽은) 배치도를 검사하고 고친다.
 * @returns {{ok:boolean, layout?:object, errors:string[], warnings:string[]}}
 */
export function validateLayout(raw) {
  const errors = [];
  const warnings = [];
  if (!raw || typeof raw !== 'object') return { ok: false, errors: ['배치도 형식이 아닙니다'], warnings };
  const W = num(raw.width, 10, 200);
  const D = num(raw.depth, 10, 200);
  if (W === null || D === null) return { ok: false, errors: ['건물 가로·세로(width, depth)가 없습니다'], warnings };
  const inX = (v) => num(v, 0, W);
  const inZ = (v) => num(v, 0, D);

  const walls = [];
  for (const w of Array.isArray(raw.walls) ? raw.walls.slice(0, 300) : []) {
    const s = { x1: inX(w?.x1), z1: inZ(w?.z1), x2: inX(w?.x2), z2: inZ(w?.z2) };
    if (Object.values(s).some((v) => v === null)) continue;
    if (Math.hypot(s.x2 - s.x1, s.z2 - s.z1) < 0.3) continue;
    walls.push(s);
  }
  // 바깥 벽이 빠졌으면 넣어 준다
  const hasOuter = walls.some((s) => s.z1 === 0 && s.z2 === 0) && walls.some((s) => s.z1 === D && s.z2 === D);
  if (!hasOuter) {
    walls.unshift({ x1: 0, z1: 0, x2: W, z2: 0 }, { x1: W, z1: 0, x2: W, z2: D }, { x1: W, z1: D, x2: 0, z2: D }, { x1: 0, z1: D, x2: 0, z2: 0 });
    warnings.push('바깥 벽을 자동으로 추가했습니다');
  }

  const exits = [];
  const seen = new Set();
  for (const [i, e] of (Array.isArray(raw.exits) ? raw.exits.slice(0, 20) : []).entries()) {
    let x = inX(e?.x), z = inZ(e?.z);
    if (x === null || z === null) continue;
    // 가장 가까운 바깥 벽에 붙인다
    const d = [z, W - x, D - z, x];
    const k = d.indexOf(Math.min(...d));
    if (d[k] > 3) warnings.push(`비상구 ${e?.id || i + 1}이 바깥 벽에서 ${r1(d[k])}m 떨어져 있어 벽에 붙였습니다`);
    if (k === 0) z = 0; else if (k === 1) x = W; else if (k === 2) z = D; else x = 0;
    let id = txt(e?.id, 4, `E${i + 1}`).toUpperCase().replace(/[^A-Z0-9]/g, '') || `E${i + 1}`;
    while (seen.has(id)) id += 'X';
    seen.add(id);
    exits.push({ id, name: txt(e?.name, 20, `비상구 ${id}`), x: r1(x), z: r1(z) });
  }
  if (!exits.length) errors.push('비상구가 하나도 없습니다');

  const doors = [];
  for (const dr of Array.isArray(raw.doors) ? raw.doors.slice(0, 60) : []) {
    const x = inX(dr?.x), z = inZ(dr?.z);
    if (x === null || z === null) continue;
    doors.push({ x: r1(x), z: r1(z), name: txt(dr?.name, 20, '문') });
  }

  const objects = [];
  for (const ob of Array.isArray(raw.objects) ? raw.objects.slice(0, 400) : []) {
    if (!ob || !OBJECT_TYPES[ob.type]) continue;
    const w = num(ob.w, 0.3, 60), d = num(ob.d, 0.3, 60);
    const x = inX(ob.x), z = inZ(ob.z);
    if ([w, d, x, z].includes(null)) continue;
    objects.push({ type: ob.type, x: r1(x), z: r1(z), w: r1(w), d: r1(d), name: txt(ob.name, 24, OBJECT_TYPES[ob.type]) });
  }

  const safety = [];
  for (const sf of Array.isArray(raw.safety) ? raw.safety.slice(0, 200) : []) {
    if (!sf || !SAFETY_TYPES[sf.type]) continue;
    const x = inX(sf.x), z = inZ(sf.z);
    if (x === null || z === null) continue;
    safety.push({ type: sf.type, x: r1(x), z: r1(z), name: SAFETY_TYPES[sf.type] });
  }

  const zones = [];
  for (const zn of Array.isArray(raw.zones) ? raw.zones.slice(0, 40) : []) {
    const x = inX(zn?.x), z = inZ(zn?.z);
    const w = num(zn?.w, 1, W), d = num(zn?.d, 1, D);
    if ([x, z, w, d].includes(null)) continue;
    zones.push({ name: txt(zn.name, 16, '구역'), x: r1(x), z: r1(z), w: r1(Math.min(w, W - x)), d: r1(Math.min(d, D - z)) });
  }
  if (!zones.length) zones.push({ name: '작업장', x: 0, z: 0, w: W, d: D });

  const lanes = [];
  for (const ln of Array.isArray(raw.lanes) ? raw.lanes.slice(0, 40) : []) {
    const s = { x1: inX(ln?.x1), z1: inZ(ln?.z1), x2: inX(ln?.x2), z2: inZ(ln?.z2) };
    if (Object.values(s).some((v) => v === null)) continue;
    lanes.push(s);
  }

  const shutters = [];
  for (const sh of Array.isArray(raw.shutters) ? raw.shutters.slice(0, 10) : []) {
    const x1 = inX(sh?.x1), x2 = inX(sh?.x2), z = inZ(sh?.z);
    if ([x1, x2, z].includes(null)) continue;
    shutters.push({ x1, x2, z, name: txt(sh.name, 16, '셔터') });
  }

  let assembly = [];
  for (const [i, a] of (Array.isArray(raw.assembly) ? raw.assembly.slice(0, 4) : []).entries()) {
    const x = num(a?.x, -30, W + 30), z = num(a?.z, -30, D + 30);
    if (x === null || z === null) continue;
    assembly.push({ id: `A${i + 1}`, name: txt(a.name, 20, `집결지 ${i + 1}`), x: r1(x), z: r1(z) });
  }
  if (!assembly.length) assembly = [{ id: 'A1', name: '건물 앞 집결지', x: r1(W / 2), z: r1(D + 7) }];

  const qr = [];
  for (const q of Array.isArray(raw.qr) ? raw.qr.slice(0, 40) : []) {
    const x = inX(q?.x), z = inZ(q?.z);
    if (x === null || z === null) continue;
    qr.push({ id: txt(q.id, 4, `Q${qr.length + 1}`), x: r1(x), z: r1(z), zone: txt(q.zone, 16, '') });
  }

  if (errors.length) return { ok: false, errors, warnings };
  return {
    ok: true,
    errors,
    warnings,
    layout: {
      name: txt(raw.name, 30, 'AI가 읽은 배치도'), width: W, depth: D, height: num(raw.height, 3, 20, 7.5),
      walls, doors, exits, shutters, zones, lanes, objects, safety, assembly, qr,
    },
  };
}

// ---------- 격자 ----------
function segDist(px, pz, s) {
  const dx = s.x2 - s.x1, dz = s.z2 - s.z1;
  const L2 = dx * dx + dz * dz || 1e-9;
  let t = ((px - s.x1) * dx + (pz - s.z1) * dz) / L2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (s.x1 + t * dx), pz - (s.z1 + t * dz));
}

export const DOOR_HALF = 0.65; // 문 폭 1.3m
export const EXIT_HALF = 0.95; // 비상구 폭 1.9m

/**
 * 배치도 → 격자. blocked[i]=1이면 못 지나감. near[i]=1이면 장애물 바로 옆(조금 비싸게).
 * goal[i] = 비상구 번호+1 (0이면 비상구 아님)
 */
export function buildGrid(layout) {
  const cols = Math.round(layout.width / CELL);
  const rows = Math.round(layout.depth / CELL);
  const n = cols * rows;
  const blocked = new Uint8Array(n);
  const goal = new Uint8Array(n);
  const objId = new Int16Array(n).fill(-1);
  const center = (c, r) => [(c + 0.5) * CELL, (r + 0.5) * CELL];

  // 벽(문·비상구 자리는 비운다)
  const openings = [
    ...layout.doors.map((d) => ({ x: d.x, z: d.z, h: DOOR_HALF })),
    ...layout.exits.map((e) => ({ x: e.x, z: e.z, h: EXIT_HALF })),
  ];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const [x, z] = center(c, r);
      for (const s of layout.walls) {
        if (segDist(x, z, s) < 0.4) {
          const open = openings.some((o) => Math.hypot(x - o.x, z - o.z) <= o.h + 0.35);
          if (!open) { blocked[r * cols + c] = 1; break; }
        }
      }
    }
  }
  // 물체
  layout.objects.forEach((ob, k) => {
    const c0 = Math.max(0, Math.floor((ob.x - ob.w / 2) / CELL));
    const c1 = Math.min(cols - 1, Math.ceil((ob.x + ob.w / 2) / CELL) - 1);
    const r0 = Math.max(0, Math.floor((ob.z - ob.d / 2) / CELL));
    const r1_ = Math.min(rows - 1, Math.ceil((ob.z + ob.d / 2) / CELL) - 1);
    for (let r = r0; r <= r1_; r++) for (let c = c0; c <= c1; c++) { blocked[r * cols + c] = 1; objId[r * cols + c] = k; }
  });
  // 비상구 목표 칸: 비상구 안쪽 1m 이내, 지나갈 수 있는 칸
  layout.exits.forEach((e, k) => {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        if (blocked[i]) continue;
        const [x, z] = center(c, r);
        if (Math.abs(x - e.x) <= EXIT_HALF + 0.05 && Math.abs(z - e.z) <= EXIT_HALF + 0.05) goal[i] = k + 1;
      }
    }
  });
  const near = new Uint8Array(n);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (blocked[i]) continue;
      for (let dr = -1; dr <= 1 && !near[i]; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const rr = r + dr, cc = c + dc;
          if (rr < 0 || cc < 0 || rr >= rows || cc >= cols || blocked[rr * cols + cc]) { near[i] = 1; break; }
        }
      }
    }
  }
  return { cols, rows, cell: CELL, blocked, goal, near, objId, width: layout.width, depth: layout.depth };
}

export const toCell = (grid, x, z) => [
  Math.min(grid.cols - 1, Math.max(0, Math.floor(x / grid.cell))),
  Math.min(grid.rows - 1, Math.max(0, Math.floor(z / grid.cell))),
];
export const cellCenter = (grid, c, r) => [(c + 0.5) * grid.cell, (r + 0.5) * grid.cell];

/** (x,z)에서 가장 가까운 지나갈 수 있는 칸 */
export function nearestFree(grid, x, z, maxR = 12) {
  const [c0, r0] = toCell(grid, x, z);
  for (let rad = 0; rad <= maxR; rad++) {
    let best = null, bd = Infinity;
    for (let r = r0 - rad; r <= r0 + rad; r++) {
      for (let c = c0 - rad; c <= c0 + rad; c++) {
        if (Math.max(Math.abs(r - r0), Math.abs(c - c0)) !== rad) continue;
        if (r < 0 || c < 0 || r >= grid.rows || c >= grid.cols) continue;
        if (grid.blocked[r * grid.cols + c]) continue;
        const [cx, cz] = cellCenter(grid, c, r);
        const d = Math.hypot(cx - x, cz - z);
        if (d < bd) { bd = d; best = [c, r]; }
      }
    }
    if (best) return best;
  }
  return null;
}

/** 점이 속한 구역 이름 */
export function zoneAt(layout, x, z) {
  let best = null, area = Infinity;
  for (const zn of layout.zones) {
    if (x >= zn.x && x <= zn.x + zn.w && z >= zn.z && z <= zn.z + zn.d && zn.w * zn.d < area) { best = zn; area = zn.w * zn.d; }
  }
  return best ? best.name : '작업장';
}

/**
 * QR 자동 배치: 구역마다 1개(구역 중심에서 가장 가까운 빈 칸, 벽·통로 쪽) +
 * 어느 곳에서든 QR까지 걸어서 14m 이내가 되도록 가장 먼 곳에 추가(최대 maxCount개).
 */
export function autoPlaceQR(layout, grid, maxCount = 18) {
  const pts = [];
  const add = (x, z) => {
    const f = nearestFree(grid, x, z);
    if (!f) return;
    const [cx, cz] = cellCenter(grid, f[0], f[1]);
    if (pts.some((p) => Math.hypot(p.x - cx, p.z - cz) < 5)) return;
    pts.push({ x: r1(cx), z: r1(cz) });
  };
  for (const zn of layout.zones) add(zn.x + zn.w / 2, zn.z + zn.d / 2);
  // 먼 곳 채우기(직선거리로 근사)
  const free = [];
  for (let r = 0; r < grid.rows; r += 2) for (let c = 0; c < grid.cols; c += 2) if (!grid.blocked[r * grid.cols + c]) free.push(cellCenter(grid, c, r));
  while (pts.length < maxCount) {
    let far = null, fd = 0;
    for (const [x, z] of free) {
      let d = Infinity;
      for (const p of pts) d = Math.min(d, Math.hypot(p.x - x, p.z - z));
      if (d > fd) { fd = d; far = [x, z]; }
    }
    if (!far || fd < 14) break;
    const before = pts.length;
    add(far[0], far[1]);
    if (pts.length === before) break;
  }
  // 북서→남동 순서로 번호
  pts.sort((a, b) => (Math.round(a.z / 6) - Math.round(b.z / 6)) || (a.x - b.x));
  return pts.map((p, i) => ({ id: `Q${i + 1}`, x: p.x, z: p.z, zone: zoneAt(layout, p.x, p.z) }));
}

/** 배치도 이름표용: 점 근처의 눈에 띄는 물체(랜드마크) */
export function landmarkNear(layout, x, z, maxD = 6) {
  let best = null, bd = maxD;
  for (const ob of layout.objects) {
    if (ob.type === 'column') continue;
    const dx = Math.max(0, Math.abs(x - ob.x) - ob.w / 2);
    const dz = Math.max(0, Math.abs(z - ob.z) - ob.d / 2);
    const d = Math.hypot(dx, dz);
    if (d < bd) { bd = d; best = ob; }
  }
  return best;
}
