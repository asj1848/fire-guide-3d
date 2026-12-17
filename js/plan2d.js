// 배치도 → 2D 평면도(설계 도면처럼). "샘플 도면"으로 AI 인식을 시연할 때 쓴다.
import { OBJECT_TYPES } from './layout.js?v=7e5cd36e';

const FONT = '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';

export function drawPlan(layout, ppm = 22) {
  const pad = 60;
  const c = document.createElement('canvas');
  c.width = Math.round(layout.width * ppm + pad * 2);
  c.height = Math.round(layout.depth * ppm + pad * 2 + 40);
  const g = c.getContext('2d');
  const X = (x) => pad + x * ppm, Z = (z) => pad + 40 + z * ppm;
  g.fillStyle = '#fbfcfd'; g.fillRect(0, 0, c.width, c.height);
  // 모눈
  g.strokeStyle = '#e3e8ee'; g.lineWidth = 1;
  for (let x = 0; x <= layout.width; x += 2) { g.beginPath(); g.moveTo(X(x), Z(0)); g.lineTo(X(x), Z(layout.depth)); g.stroke(); }
  for (let z = 0; z <= layout.depth; z += 2) { g.beginPath(); g.moveTo(X(0), Z(z)); g.lineTo(X(layout.width), Z(z)); g.stroke(); }
  g.fillStyle = '#1b2733'; g.font = `bold 22px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'top';
  g.fillText(`${layout.name} — 1층 평면도 (단위 m, 가로 ${layout.width}m × 세로 ${layout.depth}m)`, pad, 18);
  // 구역
  g.font = `bold ${Math.round(ppm * 0.75)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const zn of layout.zones) {
    g.fillStyle = 'rgba(40,90,160,0.35)';
    g.fillText(zn.name, X(zn.x + zn.w / 2), Z(zn.z + zn.d / 2) - ppm * 0.9);
  }
  // 물체
  g.font = `${Math.round(ppm * 0.45)}px ${FONT}`;
  for (const ob of layout.objects) {
    g.fillStyle = ob.type === 'drums' || ob.type === 'tank' ? '#f6d5d3' : '#dfe5ea';
    g.strokeStyle = '#5a6672'; g.lineWidth = 1.5;
    g.fillRect(X(ob.x - ob.w / 2), Z(ob.z - ob.d / 2), ob.w * ppm, ob.d * ppm);
    g.strokeRect(X(ob.x - ob.w / 2), Z(ob.z - ob.d / 2), ob.w * ppm, ob.d * ppm);
    if (ob.type !== 'column' && ob.w * ppm > 30) {
      g.fillStyle = '#2b3a48';
      g.fillText(ob.name || OBJECT_TYPES[ob.type], X(ob.x), Z(ob.z));
    }
  }
  // 벽
  g.strokeStyle = '#111'; g.lineCap = 'square';
  const openings = [...layout.doors.map((d) => ({ ...d, h: 0.65 })), ...layout.exits.map((e) => ({ ...e, h: 0.95 }))];
  for (const s of layout.walls) {
    const outer = (s.z1 === 0 && s.z2 === 0) || (s.z1 === layout.depth && s.z2 === layout.depth) || (s.x1 === 0 && s.x2 === 0) || (s.x1 === layout.width && s.x2 === layout.width);
    g.lineWidth = outer ? 7 : 4;
    const L = Math.hypot(s.x2 - s.x1, s.z2 - s.z1), ux = (s.x2 - s.x1) / L, uz = (s.z2 - s.z1) / L;
    const cuts = openings.map((o) => {
      const t = (o.x - s.x1) * ux + (o.z - s.z1) * uz, perp = Math.abs((o.x - s.x1) * -uz + (o.z - s.z1) * ux);
      return perp < 0.5 && t > -0.5 && t < L + 0.5 ? [t - o.h, t + o.h] : null;
    }).filter(Boolean).sort((a, b) => a[0] - b[0]);
    let t = 0;
    const line = (a, b) => { if (b - a < 0.05) return; g.beginPath(); g.moveTo(X(s.x1 + ux * a), Z(s.z1 + uz * a)); g.lineTo(X(s.x1 + ux * b), Z(s.z1 + uz * b)); g.stroke(); };
    for (const [a, b] of cuts) { line(t, Math.max(t, a)); t = Math.max(t, b); }
    line(t, L);
  }
  // 문(호)
  g.strokeStyle = '#555'; g.lineWidth = 1.5;
  for (const d of layout.doors) { g.beginPath(); g.arc(X(d.x), Z(d.z), 0.65 * ppm, 0, Math.PI * 2); g.setLineDash([4, 4]); g.stroke(); g.setLineDash([]); }
  // 셔터
  g.strokeStyle = '#777'; g.lineWidth = 6; g.setLineDash([10, 6]);
  for (const sh of layout.shutters) { g.beginPath(); g.moveTo(X(sh.x1), Z(sh.z)); g.lineTo(X(sh.x2), Z(sh.z)); g.stroke(); }
  g.setLineDash([]);
  // 비상구
  for (const e of layout.exits) {
    g.fillStyle = '#16a34a'; g.fillRect(X(e.x) - 26, Z(e.z) - 12, 52, 24);
    g.fillStyle = '#fff'; g.font = `bold 13px ${FONT}`; g.fillText(`비상구 ${e.id}`, X(e.x), Z(e.z));
  }
  // 소방 설비
  for (const s of layout.safety) {
    g.fillStyle = s.type === 'extinguisher' ? '#dc2626' : s.type === 'hydrant' ? '#b91c1c' : '#f97316';
    g.beginPath();
    if (s.type === 'extinguisher') g.arc(X(s.x), Z(s.z), 5, 0, Math.PI * 2);
    else g.rect(X(s.x) - 6, Z(s.z) - 6, 12, 12);
    g.fill();
  }
  // 범례 + 축척
  g.textAlign = 'left'; g.font = `13px ${FONT}`; g.fillStyle = '#333';
  const ly = c.height - 22;
  g.fillStyle = '#dc2626'; g.beginPath(); g.arc(pad + 6, ly, 5, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#333'; g.fillText('소화기', pad + 16, ly);
  g.fillStyle = '#b91c1c'; g.fillRect(pad + 80, ly - 6, 12, 12); g.fillStyle = '#333'; g.fillText('옥내소화전', pad + 98, ly);
  g.fillStyle = '#f97316'; g.fillRect(pad + 190, ly - 6, 12, 12); g.fillStyle = '#333'; g.fillText('발신기', pad + 208, ly);
  g.strokeStyle = '#111'; g.lineWidth = 3;
  const sx = c.width - pad - 10 * ppm;
  g.beginPath(); g.moveTo(sx, ly); g.lineTo(sx + 10 * ppm, ly); g.stroke();
  g.fillStyle = '#111'; g.textAlign = 'center'; g.fillText('10 m', sx + 5 * ppm, ly - 12);
  return c;
}
