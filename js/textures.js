// 캔버스로 그리는 텍스처(그림 파일 없이): 바닥, 벽 패널, 표지판, QR, 화살표, 불꽃
import * as THREE from 'three';

const FONT = '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c, { repeat, srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
function noise(g, w, h, amount, alpha = 0.06) {
  for (let i = 0; i < amount; i++) {
    const v = Math.random() > 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${Math.random() * alpha})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
}

/** 땅(마당) + 건물 바닥 전체를 한 장으로 그린다 */
export function groundTexture(layout, yard) {
  const W = layout.width + yard * 2, D = layout.depth + yard * 2;
  const ppm = Math.min(28, Math.floor(4096 / Math.max(W, D)));
  const [c, g] = canvas(Math.round(W * ppm), Math.round(D * ppm));
  const X = (x) => (x + yard) * ppm, Z = (z) => (z + yard) * ppm, S = (m) => m * ppm;

  // 아스팔트 마당
  g.fillStyle = '#3b3f44'; g.fillRect(0, 0, c.width, c.height);
  noise(g, c.width, c.height, 60000, 0.08);
  // 주차선
  g.strokeStyle = 'rgba(240,240,240,0.75)'; g.lineWidth = S(0.12);
  for (let x = 2; x < layout.width - 2; x += 2.5) {
    g.beginPath(); g.moveTo(X(x), Z(layout.depth + yard - 5.5)); g.lineTo(X(x), Z(layout.depth + yard - 0.5)); g.stroke();
  }
  // 건물 바닥: 에폭시
  g.fillStyle = '#8f9a97'; g.fillRect(X(0), Z(0), S(layout.width), S(layout.depth));
  noise(g, c.width, c.height, 0);
  const grd = g.createRadialGradient(X(layout.width / 2), Z(layout.depth / 2), S(5), X(layout.width / 2), Z(layout.depth / 2), S(layout.width * 0.7));
  grd.addColorStop(0, 'rgba(255,255,255,0.10)'); grd.addColorStop(1, 'rgba(0,0,0,0.10)');
  g.fillStyle = grd; g.fillRect(X(0), Z(0), S(layout.width), S(layout.depth));
  // 사무 공간 바닥(타일)
  for (const zn of layout.zones) {
    if (/사무|회의|탈의|office/i.test(zn.name)) {
      g.fillStyle = '#b9ad98'; g.fillRect(X(zn.x), Z(zn.z), S(zn.w), S(zn.d));
      g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 1;
      for (let x = zn.x; x <= zn.x + zn.w; x += 0.6) { g.beginPath(); g.moveTo(X(x), Z(zn.z)); g.lineTo(X(x), Z(zn.z + zn.d)); g.stroke(); }
      for (let z = zn.z; z <= zn.z + zn.d; z += 0.6) { g.beginPath(); g.moveTo(X(zn.x), Z(z)); g.lineTo(X(zn.x + zn.w), Z(z)); g.stroke(); }
    }
    if (/위험/.test(zn.name)) {
      g.fillStyle = '#7d8580'; g.fillRect(X(zn.x), Z(zn.z), S(zn.w), S(zn.d));
      hatch(g, X(zn.x) + S(0.2), Z(zn.z) + S(0.2), S(zn.w) - S(0.4), S(zn.d) - S(0.4), S(0.35), '#c0392b', true);
    }
  }
  // 줄눈(6m 간격)
  g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 1.5;
  for (let x = 6; x < layout.width; x += 6) { g.beginPath(); g.moveTo(X(x), Z(0)); g.lineTo(X(x), Z(layout.depth)); g.stroke(); }
  for (let z = 6; z < layout.depth; z += 6) { g.beginPath(); g.moveTo(X(0), Z(z)); g.lineTo(X(layout.width), Z(z)); g.stroke(); }
  noise(g, c.width, c.height, 30000, 0.05);

  // 보행 통로(초록) + 노란 테두리
  for (const ln of layout.lanes) {
    const w = 2.2;
    g.save();
    g.lineCap = 'butt';
    g.strokeStyle = '#2f7d4f'; g.lineWidth = S(w);
    g.beginPath(); g.moveTo(X(ln.x1), Z(ln.z1)); g.lineTo(X(ln.x2), Z(ln.z2)); g.stroke();
    g.restore();
  }
  for (const ln of layout.lanes) {
    const dx = ln.x2 - ln.x1, dz = ln.z2 - ln.z1, L = Math.hypot(dx, dz) || 1;
    const nx = -dz / L, nz = dx / L;
    g.strokeStyle = '#f2c230'; g.lineWidth = S(0.1);
    for (const s of [-1.1, 1.1]) {
      g.beginPath(); g.moveTo(X(ln.x1 + nx * s), Z(ln.z1 + nz * s)); g.lineTo(X(ln.x2 + nx * s), Z(ln.z2 + nz * s)); g.stroke();
    }
    // 발자국 표시
    g.fillStyle = 'rgba(255,255,255,0.55)';
    for (let t = 2; t < L - 1; t += 4) {
      const px = ln.x1 + (dx / L) * t, pz = ln.z1 + (dz / L) * t;
      g.save(); g.translate(X(px), Z(pz)); g.rotate(Math.atan2(dz, dx) + Math.PI / 2);
      g.beginPath(); g.ellipse(-S(0.12), 0, S(0.07), S(0.14), 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(S(0.12), -S(0.3), S(0.07), S(0.14), 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  }
  // 설비 안전구획선(노란 선)
  g.strokeStyle = '#f2c230'; g.lineWidth = S(0.08);
  for (const ob of layout.objects) {
    if (['desk', 'table', 'locker', 'column', 'forklift'].includes(ob.type)) continue;
    const m = 0.5;
    g.strokeRect(X(ob.x - ob.w / 2 - m), Z(ob.z - ob.d / 2 - m), S(ob.w + m * 2), S(ob.d + m * 2));
  }
  // 비상구 앞 적치 금지(노랑·검정 빗금)
  for (const e of layout.exits) {
    const inward = exitInward(layout, e);
    const cx = e.x + inward[0] * 1.3, cz = e.z + inward[1] * 1.3;
    const ww = inward[0] ? 2.4 : 2.6, dd = inward[0] ? 2.6 : 2.4;
    hatch(g, X(cx - ww / 2), Z(cz - dd / 2), S(ww), S(dd), S(0.3), '#f2c230');
    g.save(); g.translate(X(cx), Z(cz));
    g.fillStyle = 'rgba(20,20,20,0.85)'; g.fillRect(-S(1), -S(0.3), S(2), S(0.6));
    g.fillStyle = '#fff'; g.font = `bold ${S(0.32)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('적치 금지', 0, 0); g.restore();
  }
  // 구역 이름(바닥 글씨)
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const zn of layout.zones) {
    const size = Math.min(S(1.4), S(zn.w) / Math.max(4, zn.name.length) * 1.2);
    g.font = `900 ${size}px ${FONT}`;
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.fillText(zn.name, X(zn.x + zn.w / 2), Z(zn.z + zn.d / 2));
  }
  // 집결지
  for (const a of layout.assembly) {
    g.fillStyle = '#1f9d55'; g.fillRect(X(a.x - 4), Z(a.z - 2.5), S(8), S(5));
    g.strokeStyle = '#fff'; g.lineWidth = S(0.15); g.strokeRect(X(a.x - 4), Z(a.z - 2.5), S(8), S(5));
    g.fillStyle = '#fff'; g.font = `900 ${S(1.1)}px ${FONT}`;
    g.fillText('집결지', X(a.x), Z(a.z - 0.6));
    g.font = `bold ${S(0.55)}px ${FONT}`; g.fillText('ASSEMBLY POINT', X(a.x), Z(a.z + 1));
  }
  const t = tex(c);
  t.anisotropy = 16;
  return { texture: t, width: W, depth: D };
}

export function exitInward(layout, e) {
  if (e.z <= 0.01) return [0, 1];
  if (e.z >= layout.depth - 0.01) return [0, -1];
  if (e.x <= 0.01) return [1, 0];
  return [-1, 0];
}

function hatch(g, x, y, w, h, step, color, outlineOnly = false) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  if (!outlineOnly) { g.fillStyle = '#151515'; g.fillRect(x, y, w, h); }
  g.strokeStyle = color; g.lineWidth = step * 0.5;
  for (let k = -h; k < w + h; k += step) { g.beginPath(); g.moveTo(x + k, y); g.lineTo(x + k + h, y + h); g.stroke(); }
  g.restore();
  if (outlineOnly) {
    g.save(); g.fillStyle = 'rgba(125,133,128,1)'; g.fillRect(x + step, y + step, w - step * 2, h - step * 2); g.restore();
  }
}

/** 샌드위치 패널 벽 */
export function panelTexture() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#d9dde0'; g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    const gr = g.createLinearGradient(x, 0, x + 32, 0);
    gr.addColorStop(0, 'rgba(0,0,0,0.10)'); gr.addColorStop(0.15, 'rgba(255,255,255,0.15)');
    gr.addColorStop(0.5, 'rgba(0,0,0,0.0)'); gr.addColorStop(1, 'rgba(0,0,0,0.06)');
    g.fillStyle = gr; g.fillRect(x, 0, 32, 256);
  }
  noise(g, 256, 256, 3000, 0.04);
  return tex(c, { repeat: [1, 1] });
}

export function concreteTexture() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#9b9d9b'; g.fillRect(0, 0, 256, 256);
  noise(g, 256, 256, 12000, 0.12);
  return tex(c, { repeat: [1, 1] });
}

export function stripeTexture(a = '#f2c230', b = '#161616', n = 6) {
  const [c, g] = canvas(128, 128);
  g.fillStyle = b; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = a; g.lineWidth = 128 / n / 2;
  for (let k = -128; k < 256; k += 128 / n) { g.beginPath(); g.moveTo(k, 128); g.lineTo(k + 128, 0); g.stroke(); }
  return tex(c, { repeat: [2, 1] });
}

export function shutterTexture() {
  const [c, g] = canvas(64, 256);
  g.fillStyle = '#a9b0b5'; g.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 8) {
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(0, y, 64, 2);
    g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(0, y + 2, 64, 1);
  }
  return tex(c, { repeat: [4, 2] });
}

/** 글씨 판(표지판) */
export function labelTexture(lines, { bg = '#1f9d55', fg = '#fff', w = 512, h = 160, border = null, icon = null } = {}) {
  const [c, g] = canvas(w, h);
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  if (border) { g.strokeStyle = border; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10); }
  let x0 = 0;
  if (icon === 'run') { drawRunner(g, h * 0.12, h * 0.1, h * 0.8, fg); x0 = h * 0.85; }
  const arr = Array.isArray(lines) ? lines : [lines];
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lh = (h * 0.8) / arr.length;
  arr.forEach((ln, k) => {
    let size = lh * (k === 0 ? 0.78 : 0.6);
    g.font = `900 ${size}px ${FONT}`;
    while (g.measureText(ln).width > (w - x0) * 0.9 && size > 8) { size -= 2; g.font = `900 ${size}px ${FONT}`; }
    g.fillText(ln, x0 + (w - x0) / 2, h * 0.1 + lh * (k + 0.5));
  });
  return tex(c);
}

/** 비상구 픽토그램(달리는 사람 + 문) — 직접 그린 단순 도형 */
function drawRunner(g, x, y, s, color) {
  g.save(); g.translate(x, y); g.scale(s / 100, s / 100);
  g.fillStyle = color; g.strokeStyle = color; g.lineCap = 'round'; g.lineJoin = 'round';
  // 문
  g.lineWidth = 6; g.strokeRect(58, 8, 36, 84);
  // 사람
  g.beginPath(); g.arc(40, 18, 9, 0, Math.PI * 2); g.fill();
  g.lineWidth = 11;
  g.beginPath(); g.moveTo(36, 32); g.lineTo(28, 58); g.stroke(); // 몸
  g.beginPath(); g.moveTo(34, 36); g.lineTo(52, 44); g.lineTo(62, 36); g.stroke(); // 팔(앞)
  g.beginPath(); g.moveTo(34, 38); g.lineTo(18, 46); g.stroke(); // 팔(뒤)
  g.beginPath(); g.moveTo(28, 58); g.lineTo(44, 70); g.lineTo(40, 90); g.stroke(); // 다리(앞)
  g.beginPath(); g.moveTo(28, 58); g.lineTo(16, 74); g.lineTo(4, 74); g.stroke(); // 다리(뒤)
  g.restore();
}

/** QR 코드 → 텍스처 (qrcode-generator는 index.html에서 전역으로 불러온다) */
export function qrCanvas(text, px = 6, label = null) {
  const qr = window.qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const quiet = 3;
  const size = (n + quiet * 2) * px;
  const top = label ? Math.round(size * 0.24) : 0;
  const [c, g] = canvas(size, size + top);
  g.fillStyle = '#fff'; g.fillRect(0, 0, size, size + top);
  if (label) {
    g.fillStyle = '#1f9d55'; g.fillRect(0, 0, size, top);
    g.fillStyle = '#fff'; g.font = `900 ${top * 0.5}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(label, size / 2, top / 2);
  }
  g.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (qr.isDark(r, col)) g.fillRect((col + quiet) * px, top + (r + quiet) * px, px, px);
  return c;
}
export const qrTexture = (text, label) => {
  const t = tex(qrCanvas(text, 6, label));
  t.magFilter = THREE.NearestFilter;
  return t;
};

/** 경로 화살표(⟩⟩) — 반복해서 흐르게 */
export function chevronTexture(color = '#38ff8c') {
  const [c, g] = canvas(128, 128);
  g.clearRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(40,255,140,0.28)'; g.fillRect(0, 18, 128, 92);
  g.strokeStyle = color; g.lineWidth = 18; g.lineJoin = 'miter'; g.lineCap = 'butt';
  g.beginPath(); g.moveTo(30, 24); g.lineTo(84, 64); g.lineTo(30, 104); g.stroke();
  const t = tex(c);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** 둥근 빛 점(불꽃·연기 입자용) */
export function softDot(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const [c, g] = canvas(64, 64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, inner); gr.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.6)')); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return tex(c, { srgb: false });
}
export function smokePuff() {
  const [c, g] = canvas(128, 128);
  for (let k = 0; k < 14; k++) {
    const x = 34 + Math.random() * 60, y = 34 + Math.random() * 60, r = 18 + Math.random() * 22;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  return tex(c, { srgb: false });
}

/** 위험물 마름모 표지 */
export function hazardDiamond() {
  const [c, g] = canvas(128, 128);
  g.clearRect(0, 0, 128, 128);
  g.save(); g.translate(64, 64); g.rotate(Math.PI / 4);
  g.fillStyle = '#d7261e'; g.fillRect(-42, -42, 84, 84);
  g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(-36, -36, 72, 72);
  g.restore();
  g.fillStyle = '#fff'; g.beginPath();
  g.moveTo(64, 30); g.quadraticCurveTo(84, 60, 72, 84); g.quadraticCurveTo(64, 92, 56, 84); g.quadraticCurveTo(46, 66, 64, 30); g.fill();
  return tex(c);
}

/** 화면 작은 모니터 */
export function screenTexture(kind = 'cnc') {
  const [c, g] = canvas(128, 96);
  g.fillStyle = '#04121c'; g.fillRect(0, 0, 128, 96);
  g.strokeStyle = '#38d1ff'; g.lineWidth = 2;
  if (kind === 'cnc') {
    g.fillStyle = '#38d1ff'; g.font = `bold 11px monospace`;
    ['X  124.500', 'Y  -32.180', 'Z   12.004', 'S  8000 rpm', 'F   1200'].forEach((t, k) => g.fillText(t, 8, 16 + k * 15));
    g.fillStyle = '#2ecc71'; g.fillRect(96, 70, 24, 16);
  } else {
    g.beginPath();
    for (let x = 0; x < 128; x += 4) g.lineTo(x, 60 - Math.sin(x / 9) * 14 - Math.random() * 6);
    g.stroke();
    g.fillStyle = '#9fd8ff'; g.fillRect(10, 10, 50, 8); g.fillRect(10, 24, 80, 6);
  }
  return tex(c);
}

export function lockerTexture() {
  const [c, g] = canvas(256, 128);
  g.fillStyle = '#7f95a8'; g.fillRect(0, 0, 256, 128);
  for (let x = 0; x < 256; x += 32) {
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 2; g.strokeRect(x + 1, 1, 30, 126);
    g.fillStyle = 'rgba(0,0,0,0.35)'; for (let y = 10; y < 30; y += 4) g.fillRect(x + 8, y, 16, 2);
    g.fillStyle = '#ddd'; g.fillRect(x + 24, 60, 3, 12);
  }
  return tex(c);
}

export function drawerTexture(color = '#c0392b') {
  const [c, g] = canvas(128, 128);
  g.fillStyle = color; g.fillRect(0, 0, 128, 128);
  for (let y = 8; y < 128; y += 20) {
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 2; g.strokeRect(6, y, 116, 16);
    g.fillStyle = '#ddd'; g.fillRect(44, y + 6, 40, 4);
  }
  return tex(c);
}

export function fenceTexture() {
  const [c, g] = canvas(64, 64);
  g.clearRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(40,40,40,0.95)'; g.lineWidth = 2;
  for (let k = 0; k <= 64; k += 8) {
    g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 64); g.stroke();
    g.beginPath(); g.moveTo(0, k); g.lineTo(64, k); g.stroke();
  }
  const t = tex(c, { repeat: [1, 1] });
  return t;
}
