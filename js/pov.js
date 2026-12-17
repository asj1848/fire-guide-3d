// 1인칭 시점 연출: 작업자 눈높이로 따라가며 손에 든 휴대폰 화면(QR 찍기 → 대피 안내)을 함께 보여 주고,
// 비상구를 나서면 3인칭으로 천천히 물러나 건물 전체와 집결지까지 걷는 모습을 보여 준다.
// 시연(나)과 NPC(가상 직원) 시점에 같이 쓴다.
import * as THREE from 'three';
import { qrCanvas } from './textures.js?v=b4607783';
import { makeLabel } from './fx.js?v=b4607783';

const TURN_ICON = { start: '↑', straight: '↑', left: '↰', right: '↱', 'slight-left': '↖', 'slight-right': '↗', back: '↶', exit: '🚪', outside: '⛳' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ease = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const SCAN_FIND = 0.55; // QR 찍는 시간 중 이 비율이 지나면 "인식됨" → 안내 화면

/**
 * @param {object} o viewer, getS: () => 앱 상태(S), qrUrl: (id) => QR 주소
 */
export function createPOV({ viewer, getS, qrUrl }) {
  const cam = viewer.camera;
  // ---- 화면 요소(자막 띠 + 휴대폰)
  const cap = document.createElement('div');
  cap.className = 'pov-cap'; cap.hidden = true;
  cap.innerHTML = '<span class="pc-step"></span><span class="pc-text"></span><button class="pc-next" hidden>다음 작업자 ▸</button><button class="pc-end">✕ 끝내기</button>';
  const phone = document.createElement('div');
  phone.className = 'pov-phone'; phone.hidden = true;
  phone.innerHTML = '<div class="pp-bar"><span class="pp-time">--:--</span><span>📶 🔋</span></div><div class="pp-screen"></div>';
  document.body.append(cap, phone);
  const screen = phone.querySelector('.pp-screen');
  const $c = (sel) => cap.querySelector(sel);

  let cur = null; // { w, walkers, demo, label, τ, walkT, mode, screen, from, out }
  const look = new THREE.Vector3();
  const v = new THREE.Vector3(), eye = new THREE.Vector3(), aim = new THREE.Vector3();
  let onStop = null, onNext = null;
  $c('.pc-end').onclick = () => stop();
  $c('.pc-next').onclick = () => onNext?.();
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && (cur || !cap.hidden)) stop(); });

  const S = () => getS();
  const root = () => S().factory.root;
  const world = (x, y, z) => root().localToWorld(new THREE.Vector3(x, y, z));

  /** 자막만 띄우기(시점 시작 전 장면). opt.onStop: ✕를 누르면 부를 함수 */
  function caption(step, text, opt = {}) {
    if (opt.onStop) onStop = opt.onStop;
    $c('.pc-next').hidden = true;
    cap.hidden = false;
    document.body.classList.add('pov-on');
    $c('.pc-step').textContent = step || '';
    $c('.pc-step').hidden = !step;
    $c('.pc-text').textContent = text;
  }

  /** 시점 시작. opt: {demo, label, onStop, onNext} */
  function start(w, walkers, opt = {}) {
    if (cur) release();
    onStop = opt.onStop || null; onNext = opt.onNext || null;
    cur = { w, walkers, demo: !!opt.demo, label: opt.label || '', τ: 0, walkT: 0, screen: '', from: { pos: cam.position.clone(), look: viewer.controls.target.clone() }, out: null, doneT: 0 };
    look.copy(viewer.controls.target);
    // 멀리서도 누구인지 보이게 머리 위 이름표
    cur.tag = makeLabel(cur.demo ? '📱 나' : '📱 이 직원', cur.demo ? '#1d4ed8' : '#7c3aed', '#fff', 1.3);
    cur.tag.position.y = 3; cur.tag.visible = false;
    w.mesh.add(cur.tag);
    $c('.pc-next').hidden = cur.demo;
    phone.hidden = false;
    document.body.classList.add('pov-on');
    viewer.setFollow(null);
    viewer.setDirector(direct);
  }
  function release() {
    if (!cur) return;
    cur.w.mesh.visible = true;
    if (cur.tag) cur.w.mesh.remove(cur.tag);
    const pin = S().routeFX?.pin?.pin;
    if (pin) pin.visible = true;
    viewer.setDirector(null);
    viewer.controls.target.copy(look);
    cam.fov = 45; cam.updateProjectionMatrix();
    cur = null;
  }
  /** 끝내기(✕·Esc): 시점을 풀고 화면 요소를 숨긴다 */
  function stop() {
    release();
    cap.hidden = true; phone.hidden = true; screen.innerHTML = '';
    document.body.classList.remove('pov-on');
    const f = onStop; onStop = null; onNext = null;
    f?.();
  }

  // ---- 매 프레임 카메라
  function direct(dt) {
    const c = cur;
    if (!c) return;
    const S_ = S();
    const w = c.w, st = c.walkers.state(w);
    c.τ += dt;
    if (st !== 'wait' && st !== 'done') c.walkT += dt;
    const p = new THREE.Vector3(); w.mesh.getWorldPosition(p);
    const h = w.heading;
    const fwd = new THREE.Vector3(Math.cos(h), 0, -Math.sin(h));
    const inside = st !== 'out' && st !== 'done';
    const pin = S_.routeFX?.pin?.pin;
    if (pin) pin.visible = !inside; // 출발점 기둥이 1인칭 시야를 가리지 않게
    if (c.tag) c.tag.visible = !inside && cam.position.distanceTo(p) > 16; // 가까이서는 가리니 멀어졌을 때만

    if (inside) {
      // 1인칭: 눈높이, 걸을 때 살짝 흔들림
      w.mesh.visible = false;
      const walking = st === 'walk' || st === 'pre';
      eye.copy(p).add(v.set(0, 1.62 + (walking ? Math.sin(w.phase * 2) * 0.035 : 0), 0)).addScaledVector(fwd, 0.12);
      const q = w.info?.qr;
      if ((st === 'scan' || st === 'wait' || st === 'pre') && q) aim.copy(world(q.x, 1.7, q.z));
      else aim.copy(eye).addScaledVector(fwd, 4).add(v.set(0, -0.3, 0));
      const k0 = ease(Math.min(1, c.τ / 1.8)); // 시작할 때 지금 카메라에서 눈높이로 부드럽게
      if (k0 < 1) {
        cam.position.lerpVectors(c.from.pos, eye, k0);
        look.lerpVectors(c.from.look, aim, k0);
      } else {
        cam.position.lerp(eye, Math.min(1, dt * 12));
        look.lerp(aim, Math.min(1, dt * 4));
      }
      cam.fov += (62 - cam.fov) * Math.min(1, dt * 3);
    } else {
      // 3인칭으로 물러나며 건물 전체가 보이게
      w.mesh.visible = true;
      if (!c.out) c.out = { t: 0, pos: cam.position.clone(), look: look.clone() };
      c.out.t += dt;
      const L = S_.layout, M = Math.max(L.width, L.depth);
      const asm = w.info?.asm;
      const asmW = asm ? world(asm.x, 0, asm.z) : new THREE.Vector3();
      const center = world(L.width / 2, 0, L.depth / 2);
      // 나간 방향: 비상구가 붙은 바깥벽의 바깥쪽
      if (!c.out.fwd) { const e = w.info?.route?.exit; c.out.fwd = e ? outward(L, e) : fwd.clone(); }
      const of = c.out.fwd;
      // 바로 위로 솟아올라(벽에 가리지 않게) 내려다본 뒤, 건물 전체가 보이게 물러난다
      const chase = p.clone().addScaledVector(of, 4).add(v.set(0, 10, 0));
      const k1 = ease(Math.min(1, c.out.t / 1.3));
      const k2 = ease(Math.min(1, Math.max(0, (c.out.t - 0.6) / 7)));
      // 마지막 화면: 집결지 쪽에서 건물을 내려다본다(집결지와 건물이 함께 보이게)
      const dir = asmW.clone().sub(center).setY(0);
      if (dir.lengthSq() < 1) dir.set(0, 0, 1);
      dir.normalize();
      const side = new THREE.Vector3(-dir.z, 0, dir.x);
      const endLook = center.clone().lerp(asmW, 0.3);
      const endPos = endLook.clone().addScaledVector(dir, M * 0.95).addScaledVector(side, M * 0.35).add(v.set(0, M * 0.72, 0));
      const pos = c.out.pos.clone().lerp(chase, k1).lerp(endPos, k2);
      // 물러나는 동안 이 사람을 화면 가운데에 두다가 마지막에만 건물 쪽으로 살짝 옮긴다
      const lk = c.out.look.clone().lerp(p.clone().add(v.set(0, 1, 0)), k1).lerp(endLook.clone().lerp(p, 0.55), k2 * k2);
      cam.position.copy(pos); look.copy(lk);
      cam.fov += (45 - cam.fov) * Math.min(1, dt * 1.5);
    }
    cam.updateProjectionMatrix();
    cam.lookAt(look);
    hud(st, dt);
    if (st === 'done') {
      c.doneT += dt;
      if (!c.demo && c.doneT > 5) stop(); // NPC 시점은 도착하고 잠시 뒤 저절로 끝
    }
  }

  // ---- 휴대폰 화면
  let mapCv = null, tick = 0;
  function setScreen(name, html) {
    if (cur.screen === name) return false;
    cur.screen = name;
    screen.innerHTML = html;
    screen.className = `pp-screen s-${name}`;
    mapCv = screen.querySelector('canvas');
    return true;
  }
  function hud(st, dt) {
    const c = cur, w = c.w, info = w.info || {};
    phone.querySelector('.pp-time').textContent = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
    const fire = S().fires[0];
    const who = c.demo ? '' : `${c.label} · `;
    const r = info.route, asm = info.asm;
    const qLabel = info.qr ? `${info.qr.id} ${info.qr.zone}` : info.zone || '';
    const scanP = w.scan ? w.scan.t / Math.max(0.1, w.scan.sec) : 1;

    if (st === 'wait' || st === 'pre') {
      setScreen('push', `<div class="pp-lock"><div class="pp-clock">${new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })}</div>
        <div class="pp-push"><div class="pp-app">⛑ 화재 대피 도우미 · 지금</div><b>🔥 화재 경보</b>
        <p>${fire ? `${esc(fire.zone)}에서 화재가 감지되었습니다. ` : ''}가까운 QR 안내판을 찍어 내 위치의 대피 경로를 확인하세요.</p></div></div>`);
      step(c.demo ? '②' : '', `${who}휴대폰에 화재 알림이 왔습니다 — ${st === 'pre' ? '가까운 QR 안내판으로 갑니다' : 'QR 안내판을 찍으려고 합니다'}`);
      return;
    }
    if (st === 'scan' && scanP < SCAN_FIND) {
      if (setScreen('scan', `<div class="pp-cam"><div class="pp-vf"><i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i><div class="pp-qr"></div><div class="pp-line"></div></div><div class="pp-camtxt">QR 안내판을 화면 안에 맞추세요</div></div>`)) {
        const qc = qrCanvas(qrUrl(info.qr?.id || 'Q1'), 3);
        screen.querySelector('.pp-qr').append(qc);
      }
      step(c.demo ? '③' : '', `${who}${info.qr ? `${info.qr.id} QR 안내판` : '구역 QR'}을 휴대폰 카메라로 찍습니다`);
      return;
    }
    if (st === 'scan' || st === 'walk') {
      if (!r) return;
      const fresh = setScreen('route', `<div class="pp-ok">✓ ${esc(qLabel)} 인식</div>
        <div class="pp-h">⛑ 대피 안내 <span>${esc(qLabel)}</span></div>
        <div class="pp-title">${esc(r.exit.id)} ${esc(r.exit.name)}</div>
        <div class="pp-meta"><b class="pp-left">-</b> 남음 · <span class="pp-sec">-</span></div>
        <canvas class="pp-map"></canvas>
        <div class="pp-ins"><span class="pp-ic">↑</span><span class="pp-tx">-</span></div>
        <div class="pp-nx"></div>
        <div class="pp-warn" ${fire ? '' : 'hidden'}>⚠ ${fire ? `${esc(fire.zone)} 화재 — 불·연기를 피해 안내합니다` : ''}</div>`);
      if (fresh) sizeMap();
      const left = Math.max(0, w.exitS - w.s);
      screen.querySelector('.pp-left').textContent = `${Math.round(left)}m`;
      screen.querySelector('.pp-sec').textContent = `약 ${Math.max(1, Math.round(left / 1.2))}초`;
      // 지금 몇 번째 안내인지(걸은 거리로)
      const g = info.guide;
      const walked = Math.max(0, w.s - (w.scan?.at || 0));
      let k = 0, cum = 0;
      for (; k < r.steps.length; k++) {
        if (r.steps[k].turn === 'exit') break;
        cum += r.steps[k].meters || 0;
        if (walked < cum - 0.6) break;
      }
      const turn = r.steps[k]?.turn || 'exit';
      screen.querySelector('.pp-ic').textContent = TURN_ICON[turn] || '↑';
      screen.querySelector('.pp-tx').textContent = g?.steps[k] || '';
      screen.querySelector('.pp-nx').textContent = g?.steps[k + 1] ? `다음: ${g.steps[k + 1]}` : '';
      if (fresh) c.okT = 0;
      c.okT = (c.okT || 0) + dt;
      screen.querySelector('.pp-ok').hidden = c.okT > 2.5;
      drawMap(dt);
      step(c.demo ? (st === 'scan' ? '③' : '④') : '', st === 'scan' ? `${who}인식 완료 — 휴대폰에 내 위치에서 가장 안전한 비상구가 뜹니다` : `${who}휴대폰 안내를 보며 ${r.exit.id} ${r.exit.name}(으)로 이동합니다`);
      return;
    }
    if (st === 'out') {
      const fresh = setScreen('out', `<div class="pp-big">✅ 건물 밖으로 나왔습니다</div>
        <div class="pp-meta">⛳ <b>${esc(asm?.name || '집결지')}</b>까지 <b class="pp-left">-</b></div>
        <canvas class="pp-map"></canvas>
        <div class="pp-ins"><span class="pp-ic">⛳</span><span class="pp-tx">다시 들어가지 말고 집결지에서 인원 확인을 받으세요</span></div>`);
      if (fresh) sizeMap();
      screen.querySelector('.pp-left').textContent = `${Math.round(Math.max(0, w.total - w.s))}m`;
      drawMap(dt);
      step(c.demo ? '⑤' : '', `${who}건물 밖 — ${asm?.name || '집결지'}로 이동합니다`);
      return;
    }
    if (st === 'done') {
      setScreen('done', `<div class="pp-done"><div class="pp-check">✅</div><b>집결지 도착</b><p>${esc(asm?.name || '')}</p>
        <div class="pp-time2">대피 시간 ${mmss(c.walkT)}</div><p class="pp-small">관리자에게 인원 확인을 받으세요.<br>관제 화면에 '대피 완료'로 표시됩니다.</p></div>`);
      step(c.demo ? '⑥' : '', `${who}집결지 도착 · 인원 확인 (대피 시간 ${mmss(c.walkT)})`);
    }
  }
  function step(n, text) {
    $c('.pc-step').textContent = n; $c('.pc-step').hidden = !n;
    $c('.pc-text').textContent = text;
  }
  function sizeMap() {
    if (!mapCv) return;
    const L = S().layout, asm = cur.w.info?.asm;
    const zs = [0, L.depth, ...(L.assembly || []).map((a) => a.z)];
    const b = { x0: -5, x1: L.width + 5, z0: Math.min(...zs) - 3, z1: Math.max(...zs) + 3 };
    const cssW = mapCv.clientWidth || 220;
    const cssH = Math.round(cssW * (b.z1 - b.z0) / (b.x1 - b.x0));
    const pr = Math.min(2, devicePixelRatio || 1);
    mapCv.style.height = `${cssH}px`;
    mapCv.width = Math.round(cssW * pr); mapCv.height = Math.round(cssH * pr);
    mapCv._b = b; mapCv._s = (cssW * pr) / (b.x1 - b.x0);
    void asm;
  }
  function drawMap(dt) {
    tick += dt;
    if (!mapCv?._b) return;
    const g = mapCv.getContext('2d'), b = mapCv._b, s = mapCv._s;
    const X = (x) => (x - b.x0) * s, Z = (z) => (z - b.z0) * s;
    const L = S().layout, w = cur.w;
    g.fillStyle = '#0c1219'; g.fillRect(0, 0, mapCv.width, mapCv.height);
    g.fillStyle = '#1b2733'; g.fillRect(X(0), Z(0), L.width * s, L.depth * s);
    g.strokeStyle = '#5b6b7c'; g.lineWidth = Math.max(1, s * 0.25);
    g.beginPath(); for (const ww of L.walls) { g.moveTo(X(ww.x1), Z(ww.z1)); g.lineTo(X(ww.x2), Z(ww.z2)); } g.stroke();
    // 불
    for (const f of S().fires) {
      const gr = g.createRadialGradient(X(f.x), Z(f.z), 0, X(f.x), Z(f.z), (f.r + 2) * s);
      gr.addColorStop(0, 'rgba(255,80,20,.95)'); gr.addColorStop(1, 'rgba(255,80,20,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(X(f.x), Z(f.z), (f.r + 2) * s, 0, Math.PI * 2); g.fill();
    }
    // 비상구·집결지
    for (const e of L.exits) { g.fillStyle = e.id === w.info?.route?.exit.id ? '#22e07a' : '#2f8f5a'; g.fillRect(X(e.x) - 1.4 * s, Z(e.z) - 1.4 * s, 2.8 * s, 2.8 * s); }
    for (const a of L.assembly || []) {
      g.fillStyle = a.id === w.info?.asm?.id ? '#22e07a' : '#2f6f4f';
      g.beginPath(); g.arc(X(a.x), Z(a.z), 2 * s, 0, Math.PI * 2); g.fill();
    }
    // 남은 경로(건물 안 = 실선, 밖 = 점선)
    const pos = w.mesh.position;
    let acc = 0, i = 0;
    for (; i < w.lens.length; i++) { if (acc + w.lens[i] > w.s) break; acc += w.lens[i]; }
    const pts = [[pos.x, pos.z], ...w.path.slice(i + 1)];
    let accS = w.s;
    g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = Math.max(2, s * 0.9);
    for (let k = 1; k < pts.length; k++) {
      const seg = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
      const outside = accS >= w.exitS - 0.2;
      g.strokeStyle = outside ? '#22e07a' : '#3fa9ff';
      g.setLineDash(outside ? [s * 1.2, s * 1.2] : []);
      g.beginPath(); g.moveTo(X(pts[k - 1][0]), Z(pts[k - 1][1])); g.lineTo(X(pts[k][0]), Z(pts[k][1])); g.stroke();
      accS += seg;
    }
    g.setLineDash([]);
    // 나
    const pulse = 1 + Math.sin(tick * 6) * 0.25;
    g.fillStyle = 'rgba(63,169,255,.3)'; g.beginPath(); g.arc(X(pos.x), Z(pos.z), 2.6 * s * pulse, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(X(pos.x), Z(pos.z), 1.2 * s, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3fa9ff'; g.beginPath(); g.arc(X(pos.x), Z(pos.z), 0.8 * s, 0, Math.PI * 2); g.fill();
  }

  return {
    start, stop, caption,
    get active() { return !!cur; },
    get shown() { return !cap.hidden; },
    get demo() { return !!cur?.demo; },
    get walker() { return cur?.w || null; },
  };
}

/** 비상구가 붙은 바깥벽의 바깥쪽 방향(세계 좌표의 x·z) */
function outward(L, e) {
  const d = [[e.x, -1, 0], [L.width - e.x, 1, 0], [e.z, 0, -1], [L.depth - e.z, 0, 1]].sort((a, b) => a[0] - b[0])[0];
  return new THREE.Vector3(d[1], 0, d[2]);
}
