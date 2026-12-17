// 화재감지기(연기+열 복합형) 시뮬레이션과 규칙 판단(AI 예비).
// 시스템은 "진짜 불 위치"를 모른다 — 감지기 숫자만 보고 불 위치를 추정한다.
import { zoneAt } from './layout.js?v=7e5cd36e';

export const LIMITS = { heatWarn: 45, heatAlarm: 57, smokeWarn: 4, smokeAlarm: 10 }; // ℃, %/m(감광률) — 시연용 가정 기준

/** 천장 감지기 자동 배치: 약 7m 간격 격자, 구역 이름 붙이기 */
export function autoPlaceSensors(layout, spacing = 7) {
  const out = [];
  const nx = Math.max(1, Math.round(layout.width / spacing)), nz = Math.max(1, Math.round(layout.depth / spacing));
  const sx = layout.width / nx, sz = layout.depth / nz;
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = Math.round((i + 0.5) * sx * 10) / 10, z = Math.round((j + 0.5) * sz * 10) / 10;
      out.push({ id: `S${String(out.length + 1).padStart(2, '0')}`, x, z, zone: zoneAt(layout, x, z) });
    }
  }
  return out;
}

// 결정적인 작은 잡음(같은 시각·감지기면 같은 값)
function noise(seed) {
  const s = Math.sin(seed * 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * 감지기 값 읽기.
 * @param fires 진짜 불(시뮬레이션) [{x,z,r,age}]  age: 불난 뒤 지난 초
 * @param faults 오작동 [{id, smoke}] — 한 감지기만 튀는 경우(먼지·수증기)
 */
export function readSensors(sensors, fires = [], t = 0, faults = []) {
  return sensors.map((s, k) => {
    let dT = 0, smoke = 0;
    for (const f of fires) {
      const d = Math.hypot(s.x - f.x, s.z - f.z);
      const grow = Math.min(1, (f.age ?? 30) / 12); // 처음 12초 동안 서서히 올라감
      dT += (380 * f.r * f.r) / (f.r * f.r + 2 * d * d) * grow;
      smoke += (30 * f.r) / (f.r + 0.25 * d * d) * Math.min(1, (f.age ?? 30) / 8);
    }
    const fault = faults.find((x) => x.id === s.id);
    if (fault) smoke += fault.smoke;
    const tempC = Math.round((22 + dT + (noise(k + Math.floor(t)) - 0.5) * 0.6) * 10) / 10;
    const smokePct = Math.max(0, Math.round((smoke + noise(k * 7 + Math.floor(t)) * 0.3) * 10) / 10);
    const status = tempC >= LIMITS.heatAlarm || smokePct >= LIMITS.smokeAlarm ? 'alarm'
      : tempC >= LIMITS.heatWarn || smokePct >= LIMITS.smokeWarn ? 'warn' : 'normal';
    return { id: s.id, x: s.x, z: s.z, zone: s.zone, tempC, smokePct, status };
  });
}

/** 감지기 숫자로 불 위치 추정(가중 평균). 경보 감지기가 없으면 [] */
export function estimateFires(readings) {
  const hot = readings.filter((r) => r.status === 'alarm');
  if (!hot.length) return [];
  // 서로 15m 넘게 떨어진 무리는 따로 본다
  const groups = [];
  for (const r of hot) {
    const g = groups.find((gr) => gr.some((q) => Math.hypot(q.x - r.x, q.z - r.z) <= 15));
    if (g) g.push(r); else groups.push([r]);
  }
  return groups.map((g) => {
    let wx = 0, wz = 0, w = 0;
    for (const r of g) {
      const k = Math.max(0.1, (r.tempC - 22) + r.smokePct * 3);
      wx += r.x * k; wz += r.z * k; w += k;
    }
    const x = wx / w, z = wz / w;
    const spread = Math.max(...g.map((r) => Math.hypot(r.x - x, r.z - z)));
    return { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, r: Math.round(Math.min(8, Math.max(2.5, spread * 0.6 + 2)) * 10) / 10, sensors: g.map((r) => r.id) };
  });
}

/** 판단에 필요한 감지기만 골라 AI에 보낸다(경고·경보 + 그 이웃) */
export function detectInput(readings, layoutName) {
  const flagged = readings.filter((r) => r.status !== 'normal');
  const near = readings.filter((r) => r.status === 'normal' && flagged.some((f) => Math.hypot(f.x - r.x, f.z - r.z) <= 10));
  return {
    building: layoutName,
    limits: LIMITS,
    flagged: flagged.map(pick),
    neighbors: near.slice(0, 12).map(pick),
    totalSensors: readings.length,
  };
}
const pick = (r) => ({ id: r.id, zone: r.zone, x: r.x, z: r.z, tempC: r.tempC, smokePct: r.smokePct, status: r.status });

/** 규칙 판단(AI 예비) */
export function ruleDetect(input) {
  const f = input.flagged;
  const alarms = f.filter((r) => r.status === 'alarm');
  if (!alarms.length) {
    return { verdict: 'watch', confidence: 0.4, sensorIds: f.map((r) => r.id), zone: f[0]?.zone || '', reason: `경고 수준 감지기 ${f.length}개, 경보 기준은 아직 넘지 않았습니다.`, action: '해당 구역 CCTV·현장 확인', source: 'rule' };
  }
  const multi = alarms.some((a) => [...f, ...input.neighbors].some((b) => b.id !== a.id && b.status !== 'normal' && Math.hypot(a.x - b.x, a.z - b.z) <= 12));
  const both = alarms.some((a) => a.tempC >= input.limits.heatWarn && a.smokePct >= input.limits.smokeWarn);
  if (multi || both) {
    const conf = Math.min(0.98, 0.6 + alarms.length * 0.1 + (both ? 0.15 : 0));
    return { verdict: 'fire', confidence: Math.round(conf * 100) / 100, sensorIds: alarms.map((r) => r.id), zone: alarms[0].zone, reason: `${alarms.map((a) => a.id).join(', ')} 경보${both ? ', 열과 연기가 함께 올라감' : ', 이웃 감지기도 상승'}.`, action: '전 직원 대피 알림 발송', source: 'rule' };
  }
  return { verdict: 'false_alarm', confidence: 0.7, sensorIds: alarms.map((r) => r.id), zone: alarms[0].zone, reason: `${alarms[0].id} 하나만 연기 값이 튀고 온도·이웃 감지기는 정상입니다(먼지·수증기 가능성).`, action: '대피 알림 보류, 담당자에게 점검 요청', source: 'rule' };
}
