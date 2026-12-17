// 현장(건물) 대장 — 층·구역·구역별 소방설비를 한곳에 모은다(예시 데이터).
// 구역마다 QR을 붙이고, QR 주소 zone.html?z=<구역 id> 로 들어오면 A(점검)·B(소화기)·C(대피)·D(견적)가
// 이 대장을 보고 건물·구역·설비를 자동으로 채운다.
import { defaultLayout, buildGrid, autoPlaceQR, nearestFree } from './layout.js?v=7e5cd36e';
import { computeField, findRoute, assemblyFor } from './route.js?v=7e5cd36e';

export const SITE_NAME = '동양하이테크 1공장(예시)';

// ---- 층 배치도: 1층은 주제 C(3D 관제)와 같은 가상 공장, 2층은 예시 사무층
const F1 = defaultLayout();
F1.label = '1층 · 생산동';
const F2 = {
  label: '2층 · 사무·휴게', name: '1동 2층', width: 40, depth: 16,
  walls: [
    { x1: 0, z1: 0, x2: 40, z2: 0 }, { x1: 40, z1: 0, x2: 40, z2: 16 }, { x1: 40, z1: 16, x2: 0, z2: 16 }, { x1: 0, z1: 16, x2: 0, z2: 0 },
    { x1: 0, z1: 7, x2: 40, z2: 7 }, { x1: 0, z1: 9, x2: 40, z2: 9 },
    { x1: 14, z1: 0, x2: 14, z2: 7 }, { x1: 26, z1: 0, x2: 26, z2: 7 }, { x1: 34, z1: 0, x2: 34, z2: 7 },
    { x1: 12, z1: 9, x2: 12, z2: 16 }, { x1: 20, z1: 9, x2: 20, z2: 16 }, { x1: 26, z1: 9, x2: 26, z2: 16 }, { x1: 32, z1: 9, x2: 32, z2: 16 },
  ],
  zones: [
    { name: '사무실 A', x: 0, z: 0, w: 14, d: 7 }, { name: '사무실 B', x: 14, z: 0, w: 12, d: 7 }, { name: '회의실', x: 26, z: 0, w: 8, d: 7 },
    { name: '전기실', x: 34, z: 0, w: 6, d: 7 }, { name: '복도', x: 0, z: 7, w: 40, d: 2 }, { name: '휴게실', x: 0, z: 9, w: 12, d: 7 },
    { name: '탈의실', x: 12, z: 9, w: 8, d: 7 }, { name: '화장실', x: 20, z: 9, w: 6, d: 7 }, { name: '계단실', x: 26, z: 9, w: 6, d: 7 }, { name: '자료 창고', x: 32, z: 9, w: 8, d: 7 },
  ],
  objects: [
    ...[3, 7, 11].flatMap((x) => [{ x, z: 2.5, w: 1.6, d: 0.8 }, { x, z: 4.8, w: 1.6, d: 0.8 }]),
    ...[17, 21].flatMap((x) => [{ x, z: 2.5, w: 1.6, d: 0.8 }, { x, z: 4.8, w: 1.6, d: 0.8 }]),
    { x: 30, z: 3.5, w: 4, d: 1.6, name: '회의 테이블' }, { x: 37, z: 2, w: 3.6, d: 1, name: '배전반' },
    { x: 6, z: 12.5, w: 4, d: 1.4, name: '테이블' }, { x: 16, z: 15.4, w: 6, d: 0.6 }, { x: 36, z: 12.5, w: 0.8, d: 5 },
  ],
  // 방마다 복도로 나가는 문(위쪽 방은 z=7 벽, 아래쪽 방은 z=9 벽)
  doors: [[7, 7], [20, 7], [30, 7], [37, 7], [6, 9], [16, 9], [23, 9], [29, 9], [36, 9]].map(([x, z]) => ({ x, z })),
  shutters: [],
  safety: [{ type: 'alarm', x: 13, z: 7.4 }, { type: 'hydrant', x: 27, z: 8.6 }],
  exits: [{ id: 'S1', name: '계단실', x: 29, z: 13.5 }, { id: 'S2', name: '서쪽 비상계단', x: 0, z: 8 }],
};
export const FLOORS = [F1, F2];

// ---- 날짜 도구
const DAY = 86400000;
export const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const TODAY = midnight(new Date());
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parseISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const addYears = (d, n) => new Date(d.getFullYear() + n, d.getMonth(), d.getDate());

// ---- 구역(작은 구역이 우선). 점이 벽 위에 있어도 잡히도록 tol만큼 여유
const inRect = (zn, x, z, tol = 0) => x >= zn.x - tol && x <= zn.x + zn.w + tol && z >= zn.z - tol && z <= zn.z + zn.d + tol;
function zoneIndexAt(fl, x, z, tol = 0.6) {
  let best = -1, area = Infinity;
  FLOORS[fl].zones.forEach((zn, i) => { if (inRect(zn, x, z, tol) && zn.w * zn.d < area) { best = i; area = zn.w * zn.d; } });
  return best;
}
const zid = (fl, i) => `Z${fl + 1}-${String(i + 1).padStart(2, '0')}`;

// ---- 소화기(예시): 교체까지 남은 일수를 오늘 기준으로 정해 언제 열어도 임박 항목이 보인다
export const LIFE_Y = 10;
const P33 = '분말 ABC 3.3kg', P20 = '분말 ABC 20kg(대형)', CO2 = '이산화탄소 4.6kg';
const left1 = [-12, 9, 23, 58, 130, 260, 410, 700, 1100, 1500, 2100, 2600, 3000, 3300, 17, 80];
const RAW = [
  ...F1.safety.filter((s) => s.type === 'extinguisher').map((s, k) => [0, s.x, s.z, left1[k % left1.length], null]),
  ...[[7, 6.3, 5], [20, 6.3, 300], [30, 6.3, 75], [37, 5.8, 1900, CO2], [5, 9.7, 28], [38.5, 8, 900]].map(([x, z, n, t]) => [1, x, z, n, t || P33]),
];
export const EXT = RAW.map(([f, x, z, n, type], k) => {
  const no = RAW.slice(0, k).filter((r) => r[0] === f).length + 1;
  const zi = zoneIndexAt(f, x, z, 0.2);
  const zone = zi >= 0 ? FLOORS[f].zones[zi].name : `${f + 1}층`;
  const due0 = addDays(TODAY, n);
  const made0 = addYears(due0, -LIFE_Y);
  return {
    id: `${f + 1}F-${String(no).padStart(2, '0')}`, floor: f, x, z, zone, zoneId: zi >= 0 ? zid(f, zi) : null,
    type: type || (zone === '위험물 저장소' ? P20 : P33),
    made0, installed0: addDays(made0, 45 + (k * 37) % 120), checked: addDays(TODAY, -((k * 11) % 40) - 3),
  };
});

/** 소화기 상태(교체 기록은 이 기기에 저장된 값을 반영) */
export const EXT_KEY = 'fg.ext.v1';
export const SOON = 30, WARN = 90;
export function extOverrides() { try { return JSON.parse(localStorage.getItem(EXT_KEY)) || {}; } catch { return {}; } }
export function extInfo(e, ov = extOverrides()) {
  const o = ov[e.id];
  const made = o ? parseISO(o.made) : e.made0;
  const installed = o ? parseISO(o.made) : e.installed0;
  const due = addYears(made, LIFE_Y);
  const n = Math.round((midnight(due) - TODAY) / DAY);
  return { made, installed, due, n, lv: n <= SOON ? 'red' : n <= WARN ? 'amber' : 'green', replaced: !!o };
}

// ---- 구역별 설비 대장
const SPRINKLER = /창고|위험물|출하|생산|정비/; // 스프링클러가 있는 구역(예시)
const FIRE_DOOR = /계단|위험물|전기실/; // 방화문이 있는 구역
const VALVE_ROOM = '정비 작업장'; // 알람밸브실(스프링클러 밸브)이 있는 구역
const RECEIVER = '사무실'; // 수신기(화재 표시반)가 있는 구역
const nearRect = (zn, x, z, tol) => inRect(zn, x, z, tol);

export const ZONES = FLOORS.flatMap((fl, f) => fl.zones.map((zn, i) => {
  const id = zid(f, i);
  const inZone = (s) => zoneIndexAt(f, s.x, s.z) === i;
  const safety = fl.safety || [];
  const area = Math.round(zn.w * zn.d);
  return {
    id, floor: f, floorLabel: fl.label, name: zn.name, x: zn.x, z: zn.z, w: zn.w, d: zn.d, area,
    ext: EXT.filter((e) => e.zoneId === id).map((e) => e.id),
    hydrants: safety.filter((s) => s.type === 'hydrant' && inZone(s)).length,
    alarms: safety.filter((s) => s.type === 'alarm' && inZone(s)).length,
    exits: fl.exits.filter((e) => nearRect(zn, e.x, e.z, 1.5)).map((e) => ({ id: e.id, name: e.name })),
    detectors: Math.max(1, Math.ceil(area / 60)),
    sprinkler: SPRINKLER.test(zn.name) && !/동쪽$/.test(zn.name) ? true : false,
    valve: zn.name === VALVE_ROOM,
    fireDoor: FIRE_DOOR.test(zn.name),
    receiver: f === 0 && zn.name === RECEIVER,
    corridor: /통로|복도/.test(zn.name),
  };
}));
export const zoneById = (id) => ZONES.find((z) => z.id === id) || null;
/** 구역의 출발 안내판(QR): 그 구역 안에 있는 것 중 구역 가운데에 가장 가까운 것(없으면 전체에서) — 3D 관제와 구역 화면이 같은 점에서 출발 */
export function zoneQR(z, qrs) {
  if (!qrs?.length) return null;
  const cx = z.x + z.w / 2, cz = z.z + z.d / 2;
  const inZone = qrs.filter((q) => q.zone === z.name);
  const pool = inZone.length ? inZone : qrs;
  return pool.reduce((b, q) => (Math.hypot(q.x - cx, q.z - cz) < Math.hypot(b.x - cx, b.z - cz) ? q : b));
}

/**
 * 구역에서 실제로 걸어서 가는 대피 방향(벽·문·설비를 피한 길, 3D 관제와 같은 계산).
 * @returns {{exits:{id,name,d}[], assembly:object|null}} exits[0]은 3D가 안내하는 비상구, exits[1]은 다른 길
 */
const grids = [];
let qr1F = null;
export function zoneEvac(z) {
  const fl = FLOORS[z.floor];
  const g = (grids[z.floor] ||= buildGrid(fl));
  let p = { x: z.x + z.w / 2, z: z.z + z.d / 2 };
  if (z.floor === 0) p = zoneQR(z, (qr1F ||= fl.qr?.length ? fl.qr : autoPlaceQR(fl, g))) || p;
  const best = findRoute(g, fl, computeField(g, fl, []), p.x, p.z);
  const s = nearestFree(g, p.x, p.z);
  const i = s ? s[1] * g.cols + s[0] : -1;
  const exits = fl.exits
    .map((e) => ({ id: e.id, name: e.name, d: best.ok && best.exit.id === e.id ? best.length : i < 0 ? Infinity : computeField(g, fl, [], { metric: true, sources: [e] }).dist[i] }))
    .filter((e) => Number.isFinite(e.d))
    .sort((a, b) => (best.ok && a.id === best.exit.id ? -1 : best.ok && b.id === best.exit.id ? 1 : a.d - b.d));
  return { exits: exits.slice(0, 2), assembly: best.ok && fl.assembly?.length ? assemblyFor(fl, best.exit) : null };
}

/** 주소창의 ?zone= 또는 ?z= 값으로 구역 찾기 */
export function zoneFromURL() {
  const p = new URLSearchParams(location.search);
  return zoneById(p.get('zone') || p.get('z') || '');
}
/** 구역에 있는 설비를 사람이 읽는 목록으로 */
export function zoneEquipment(z) {
  return [
    z.ext.length && `소화기 ${z.ext.length}대`,
    `감지기 약 ${z.detectors}개`,
    z.alarms && `발신기 ${z.alarms}개`,
    z.hydrants && `옥내소화전 ${z.hydrants}개`,
    z.sprinkler && '스프링클러',
    z.exits.length && `비상구 ${z.exits.map((e) => e.id).join('·')}`,
    z.fireDoor && '방화문',
    z.receiver && '수신기',
    z.valve && '알람밸브',
  ].filter(Boolean);
}

/** 견적(주제 D)용 건물 요약 */
export function siteSummary() {
  const f1 = FLOORS[0];
  return {
    buildingName: SITE_NAME, use: 'factory', useText: '공장(생산·창고)',
    floorArea: f1.width * f1.depth, above: FLOORS.length, below: 0,
    exits: f1.exits.length, kitchens: 0,
    boilers: ZONES.filter((z) => /전기실|보일러|기계실/.test(z.name)).length,
    rooms: f1.zones.length, windowless: false, fireproof: true,
  };
}
