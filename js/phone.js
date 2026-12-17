// 직원 안전 앱(휴대폰): 경보 받기 → 도면에 불빛점 → 내 위치 → AI가 가까운 비상구·집결지로 안내
// 서버(관제 PC)가 있으면 관제 화면과 실시간으로 주고받고, 없으면(웹 링크) 이 휴대폰에서 혼자 계산한다:
//   phone.html?loc=Q7 (안내판 QR) · ?zone=Z1-05 (구역 QR) · &fire=x_z_r~… (관제 화면이 QR에 담아 보낸 화재)
import { buildGrid, nearestFree, cellCenter, zoneAt, defaultLayout, autoPlaceQR } from './layout.js?v=7e5cd36e';
import { computeField, findRoute, assemblyFor, outdoorPath, WALK_MPS } from './route.js?v=7e5cd36e';
import { ruleGuide, guideInput, RULES, LANGS, SPEECH_LANG } from './guide.js?v=7e5cd36e';
import { callAI, checkAI } from './ai.js?v=7e5cd36e';
import { buildSmokeGrid, predictSmoke, smokeAt } from './smoke.js?v=7e5cd36e';
import { zoneById, zoneQR } from './site.js?v=7e5cd36e';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(`fg_${k}`)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(`fg_${k}`, JSON.stringify(v)); } catch { /* 저장 못 해도 동작 */ } },
};

const P = {
  id: store.get('id') || `u${Math.random().toString(36).slice(2, 9)}`,
  name: store.get('name') || `직원${Math.floor(100 + Math.random() * 900)}`,
  lang: store.get('lang') || 'ko',
  layout: null, layoutVersion: -1, grid: null, field: null, me: null, route: null,
  fires: [], sensors: [], alert: null, ackAlert: store.get('ack') || '', announce: null,
  status: 'normal', zoom: false, pickMode: false, walk: null, guide: null, firesKey: '', started: false,
};
store.set('id', P.id);

function toast(msg, ms = 3000) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, ms); }

// ---------- 시작 ----------
$('name').value = P.name;
for (const [k, v] of Object.entries(LANGS)) $('lang').insertAdjacentHTML('beforeend', `<option value="${k}" ${k === P.lang ? 'selected' : ''}>${v}</option>`);
$('name').onchange = () => { P.name = $('name').value.trim().slice(0, 8) || P.name; store.set('name', P.name); sendMe(); };
$('lang').onchange = () => { P.lang = $('lang').value; store.set('lang', P.lang); renderRules(); P.guideKey = ''; updateRoute(); renderAnnounce(); };
renderRules();
$('btnStart').onclick = () => {
  P.started = true;
  $('start').hidden = true;
  unlockAudio();
  startCompass(); // 아이폰은 이 버튼을 누를 때만 방향 센서 허락을 물을 수 있다
  if (P.alert && !P.alert.cleared && P.ackAlert !== P.alert.id) showAlarm();
};

// ---------- 나침반: 휴대폰을 든 방향(동서남북)을 읽어 "가야 할 쪽" 화살표를 돌린다 ----------
// 도면 좌표: x = 동쪽, z = 남쪽(지도 위쪽이 북쪽). 방위각은 북쪽 0°, 시계 방향.
const CMP = { on: false, heading: null, hx: 0, hy: 0, last: 0, tried: false };
const DIR8 = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
const dirName = (deg) => DIR8[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
const wrap180 = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
function onOrient(e) {
  let h = null;
  if (typeof e.webkitCompassHeading === 'number' && !Number.isNaN(e.webkitCompassHeading)) h = e.webkitCompassHeading; // 아이폰
  else if (e.absolute && typeof e.alpha === 'number') h = 360 - e.alpha; // 안드로이드(절대 방위)
  if (h == null) return;
  h += (screen.orientation?.angle ?? window.orientation ?? 0); // 휴대폰을 가로로 들었을 때 보정
  // 흔들림 줄이기(단위 벡터로 평균)
  const r = h * Math.PI / 180;
  if (CMP.heading == null) { CMP.hx = Math.sin(r); CMP.hy = Math.cos(r); }
  else { CMP.hx += (Math.sin(r) - CMP.hx) * 0.25; CMP.hy += (Math.cos(r) - CMP.hy) * 0.25; }
  CMP.heading = (Math.atan2(CMP.hx, CMP.hy) * 180 / Math.PI + 360) % 360;
  CMP.last = performance.now();
  if (!CMP.on) { CMP.on = true; $('compass').classList.add('live'); $('btnCompass').hidden = true; }
}
async function startCompass() {
  if (CMP.tried) return; CMP.tried = true;
  // 듣기는 먼저 붙여 둔다(허락이 필요 없는 기기는 바로 들어온다)
  if (!CMP.listening) {
    CMP.listening = true;
    if ('ondeviceorientationabsolute' in window) window.addEventListener('deviceorientationabsolute', onOrient);
    window.addEventListener('deviceorientation', onOrient); // 아이폰(webkitCompassHeading)·절대 방위를 주는 기기
  }
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const ok = await DeviceOrientationEvent.requestPermission();
      if (ok !== 'granted') CMP.tried = false; // "방향 켜기"로 다시 물을 수 있게
    }
  } catch { CMP.tried = false; }
  setTimeout(() => { if (!CMP.on) CMP.msg = '방향 센서 없음 · 지도 위쪽 = 북쪽'; }, 2500);
}
$('btnCompass').onclick = () => { CMP.tried = false; startCompass(); };

/** 지금 가야 할 방향: 남은 경로에서 처음 꺾는 곳까지 */
function nextLeg() {
  if (!P.me || !P.route?.ok) return null;
  const path = P.walk ? [[P.me.x, P.me.z], ...P.walk.path.slice(P.walk.i)] : [...P.route.points, ...outdoorPath(P.layout, P.route.exit, assemblyFor(P.layout, P.route.exit)).slice(1)];
  let k = 1;
  while (k < path.length && Math.hypot(path[k][0] - P.me.x, path[k][1] - P.me.z) < 1.2) k++;
  if (k >= path.length) return null;
  // 살짝 휘는 곳(20° 미만)은 꺾는 곳으로 치지 않는다
  const brg = (a, b) => Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180 / Math.PI;
  const b0 = brg([P.me.x, P.me.z], path[k]);
  const ex = P.route.exit, atExit = (p) => Math.hypot(p[0] - ex.x, p[1] - ex.z) < 1.5;
  while (k + 1 < path.length && !atExit(path[k]) && Math.abs(wrap180(brg(path[k], path[k + 1]) - b0)) < 20) k++;
  const [tx, tz] = path[k];
  const d = Math.hypot(tx - P.me.x, tz - P.me.z);
  const inside = (x, z) => x >= 0 && z >= 0 && x <= P.layout.width && z <= P.layout.depth;
  const e = P.route.exit;
  const toExit = inside(P.me.x, P.me.z) && Math.hypot(tx - e.x, tz - e.z) < 1.5;
  return { bearing: (Math.atan2(tx - P.me.x, -(tz - P.me.z)) * 180 / Math.PI + 360) % 360, d, toExit, outside: !inside(P.me.x, P.me.z), last: k === path.length - 1 };
}
function renderCompass() {
  const leg = nextLeg();
  const live = CMP.on && performance.now() - CMP.last < 3000;
  const head = live ? CMP.heading : 0; // 센서가 없으면 지도처럼 위쪽 = 북쪽
  $('cmpN').style.transform = `rotate(${-head}deg) translateY(-30px) rotate(${head}deg)`;
  if (!leg) {
    $('cmpArrow').style.transform = 'rotate(0deg)';
    $('cmpMain').textContent = P.walk || $('safe').hidden ? '경로 계산 중' : '⛳ 도착';
    return;
  }
  const rel = wrap180(leg.bearing - head);
  $('cmpArrow').style.transform = `rotate(${rel}deg)`;
  const where = `${dirName(leg.bearing)}쪽`;
  let main;
  if (!live) main = `${where}으로`;
  else {
    const a = Math.abs(rel), side = rel > 0 ? '오른쪽' : '왼쪽';
    main = a < 22 ? '↑ 앞으로 가세요' : a < 67 ? `${side} 앞으로` : a < 135 ? `${side}으로 도세요` : '뒤로 도세요';
  }
  $('cmpMain').textContent = main;
  const what = leg.toExit ? `🚪 ${P.route.exit.id} 비상구까지` : leg.outside && leg.last ? '⛳ 집결지까지' : '다음 꺾는 곳까지';
  $('cmpSub').textContent = `${where} · ${what} ${Math.max(1, Math.round(leg.d))}m${live ? '' : ` · ${CMP.msg || '지도 위쪽 = 북쪽'}`}`;
}

async function loadLayout() {
  const j = await (await fetch('/api/layout')).json();
  if (!j.layout) { $('bld').textContent = '관제 화면이 아직 켜지지 않았습니다'; return false; }
  P.layout = j.layout; P.layoutVersion = j.layoutVersion;
  P.grid = buildGrid(P.layout);
  P.smokeGrid = buildSmokeGrid(P.layout);
  $('bld').textContent = `${P.layout.name} · 감지기 ${P.layout.sensors?.length || 0}개 연결`;
  placeMe();
  drawBase();
  return true;
}

function placeMe() {
  const prm = new URLSearchParams(location.search);
  const zq = zoneById(prm.get('zone') || '');
  const qr = P.layout.qr.find((x) => x.id === prm.get('loc')) || (zq?.floor === 0 ? zoneQR(zq, P.layout.qr) : null);
  const saved = store.get('pos');
  let x, z;
  if (qr) { x = qr.x; z = qr.z; }
  else if (saved && saved.v === P.layoutVersion) { x = saved.x; z = saved.z; }
  else {
    // 생산·창고 구역 아무 곳(실내 측위 결과라고 가정)
    const zs = P.layout.zones.filter((zn) => !/사무|회의|탈의|위험/.test(zn.name));
    const zn = zs[Math.floor(Math.random() * zs.length)] || P.layout.zones[0];
    x = zn.x + zn.w * (0.2 + Math.random() * 0.6); z = zn.z + zn.d * (0.2 + Math.random() * 0.6);
  }
  setMe(x, z, qr ? `QR ${qr.id}` : '실내 측위');
  if (qr) $('startLoc').innerHTML = `📍 <b>${esc(qr.id)} ${esc(qr.zone)}</b> QR을 찍었습니다`;
}
function setMe(x, z, how) {
  const f = nearestFree(P.grid, x, z);
  if (f) [x, z] = cellCenter(P.grid, f[0], f[1]);
  P.me = { x, z, how };
  store.set('pos', { x, z, v: P.layoutVersion });
  $('loc').innerHTML = `📍 내 위치: <b>${esc(zoneAt(P.layout, x, z))}</b> <small>(${esc(how)} · 위치 동의 가정)</small>`;
  updateRoute();
  sendMe();
}

// ---------- 서버와 주고받기 ----------
async function poll() {
  try {
    const st = await (await fetch('/api/state')).json();
    if (st.layoutVersion !== P.layoutVersion || !P.layout) { if (!(await loadLayout())) return; }
    P.sensors = st.sensors || [];
    applyState(st);
  } catch { $('bld').textContent = '서버 연결 끊김 — 다시 연결하는 중…'; }
}
/** 화재·경보 상태 반영(서버에서 받았거나, 웹 링크에서 이 휴대폰이 만든 것) */
function applyState(st) {
  {
    const fk = JSON.stringify(st.fires || []);
    if (fk !== P.firesKey) { P.firesKey = fk; P.fires = st.fires || []; updateRoute(); }
    P.announce = st.announce; renderAnnounce();
    const a = st.alert;
    const prev = P.alert;
    P.alert = a;
    const on = a && !a.cleared;
    $('pill').textContent = on ? `🔥 화재 경보` : '평상시';
    $('pill').className = `pill ${on ? 'fire' : ''}`;
    $('guide').classList.toggle('danger', !!on);
    $('guideHead').textContent = on ? `🔥 ${a.zone} 화재 — 지금 바로 대피하세요` : '평상시에도 가장 가까운 비상구를 미리 확인해 두세요';
    if (on && P.ackAlert !== a.id && P.started && $('alarm').hidden) showAlarm();
    if (a?.cleared && prev && !prev.cleared) { $('alarm').hidden = true; toast('✅ 경보 해제 — 감지기가 정상으로 돌아왔습니다', 5000); stopBeep(); }
    if (!on && P.status === 'evacuating') { P.status = 'normal'; sendMe(); }
  }
}
async function sendMe() {
  if (!P.me || P.local) return;
  try {
    await fetch('/api/user', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: P.id, name: P.name, x: P.me.x, z: P.me.z, lang: P.lang, status: P.status, ackAlert: P.ackAlert }) });
  } catch { /* 다음에 다시 */ }
}
function startLocal() {
  P.local = true;
  const L = defaultLayout();
  P.layout = L; P.layoutVersion = 0;
  P.grid = buildGrid(L);
  L.qr = autoPlaceQR(L, P.grid); // 3D 관제 화면과 같은 방법 → 같은 Q 번호
  P.smokeGrid = buildSmokeGrid(L);
  $('bld').textContent = `${L.name} · 웹 시연판(이 휴대폰에서 계산)`;
  $('safe').textContent = '✅ 집결지 도착 — 관리자에게 인원 확인을 받으세요';
  $('drillRow').hidden = false;
  placeMe();
  drawBase();
  // 관제 화면 QR로 들어왔으면 그 화재 상황을 그대로
  const fires = String(new URLSearchParams(location.search).get('fire') || '').split('~')
    .map((s) => s.split('_').map(Number)).filter((a) => a.length === 3 && a.every(Number.isFinite))
    .map(([x, z, r]) => ({ x, z, r: Math.min(8, Math.max(0.5, r)), zone: zoneAt(L, x, z) })).slice(0, 5);
  if (fires.length) localFire(fires, '관제 화면에서 보낸 화재 상황입니다.');
  else applyState({ fires: [], alert: null });
}
/** 웹 링크용 화재 상황 만들기/끄기 */
function localFire(fires, reason) {
  const key = fires.map((f) => `${f.x},${f.z}`).join('|');
  applyState({
    fires,
    alert: fires.length
      ? { id: `L${key}`, zone: fires[0].zone, confidence: 0.92, source: 'rule', reason, cleared: false }
      : P.alert && { ...P.alert, cleared: true },
  });
  $('btnDrill').textContent = fires.length ? '✅ 연습 끝내기' : '🔥 화재 연습';
  $('btnDrill').classList.toggle('on', fires.length > 0);
}
// 화재 연습: 지금 내 대피 경로 중간에 불이 났다고 가정 → 다른 길로 바뀌는 것을 보여 준다
$('btnDrill').onclick = () => {
  if (P.fires.length) { localFire([], ''); return; }
  if (!P.route?.ok) { toast('먼저 위치를 정하세요'); return; }
  const pts = P.route.points;
  let total = 0; const segs = [];
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(l); total += l; }
  let target = Math.max(4.5, total * 0.55), pick = null;
  if (total - target < 3) target = total * 0.5;
  for (let i = 0, acc = 0; i < segs.length; acc += segs[i], i++) {
    if (acc + segs[i] >= target) { const t = (target - acc) / segs[i]; pick = [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]; break; }
  }
  if (!pick || total < 6) { // 비상구가 아주 가까우면 비상구 바로 앞
    const e = P.route.exit; pick = [e.x + (P.me.x - e.x) * 0.25, e.z + (P.me.z - e.z) * 0.25];
  }
  const f = { x: Math.round(pick[0] * 10) / 10, z: Math.round(pick[1] * 10) / 10, r: 2, zone: zoneAt(P.layout, pick[0], pick[1]) };
  P.ackAlert = ''; P.walk = null; $('btnWalk').classList.remove('on'); $('safe').hidden = true;
  localFire([f], '연습용 가상 화재입니다 — 원래 가려던 길 중간에 불이 났다고 가정했습니다.');
};

// ---------- 경보 ----------
function showAlarm() {
  const a = P.alert;
  $('alarmZone').textContent = `${a.zone}`;
  $('alarmWhy').innerHTML = `천장 화재감지기가 이상을 감지했고 ${a.source === 'ai' ? 'AI가' : '시스템이'} 화재로 판단했습니다(확신 ${Math.round(a.confidence * 100)}%).<br>${esc(a.reason || '')}`;
  $('alarm').hidden = false;
  navigator.vibrate?.([600, 200, 600, 200, 600]);
  startBeep();
}
$('btnAck').onclick = () => {
  P.ackAlert = P.alert?.id || ''; store.set('ack', P.ackAlert);
  $('alarm').hidden = true;
  stopBeep();
  P.status = 'evacuating'; sendMe();
  $('compass').scrollIntoView({ behavior: 'smooth', block: 'start' }); // 방향 화살표·지도(불·새 경로)부터 보이게
  speakGuide();
};

let ac = null, beepTimer = 0;
function unlockAudio() { try { ac = ac || new AudioContext(); ac.resume(); speechSynthesis?.getVoices(); } catch { /* 소리 없음 */ } }
function startBeep() {
  if (!ac) return;
  stopBeep();
  const beep = () => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'square'; o.frequency.value = 960; g.gain.value = 0.07;
    o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.35);
  };
  beep(); beepTimer = setInterval(beep, 700);
}
function stopBeep() { clearInterval(beepTimer); }

// ---------- 경로 + AI 안내 ----------
function updateRoute() {
  if (!P.grid || !P.me) return;
  // 관제 화면과 같은 방식으로 연기 이동을 예측해, 연기가 곧 올 곳을 피한다
  const sm = P.fires.length && P.smokeGrid ? predictSmoke(P.smokeGrid, P.layout, P.fires) : null;
  P.field = computeField(P.grid, P.layout, P.fires, { smokeT: sm ? (x, z) => smokeAt(sm, x, z) : null });
  P.route = findRoute(P.grid, P.layout, P.field, P.me.x, P.me.z);
  renderGuide();
}
let gseq = 0;
async function renderGuide() {
  const r = P.route;
  const asm = r?.ok ? assemblyFor(P.layout, r.exit) : null;
  const rule = ruleGuide(r, P.lang, asm?.name);
  show(rule);
  if (!r?.ok) return;
  const key = `${P.lang}|${r.exit.id}|${r.steps.map((s) => s.turn + s.meters).join(',')}|${r.closedExits.join()}`;
  if (key === P.guideKey && P.guide) { show(P.guide); return; }
  P.guideKey = key;
  const seq = ++gseq;
  $('src').textContent = 'AI 작성 중…'; $('src').className = 'src ai';
  const out = await callAI('guide', guideInput(r, P.lang, asm), () => rule, { timeoutMs: 20000 });
  if (seq !== gseq) return;
  P.guide = { ...out.data, source: out.source };
  show(P.guide);
}
const ICON = { start: '↑', straight: '↑', left: '↰', right: '↱', 'slight-left': '↖', 'slight-right': '↗', back: '↶', exit: '🚪', outside: '⛳' };
function show(g) {
  const r = P.route;
  $('title').textContent = g.title;
  $('dist').textContent = r?.ok ? `📏 ${Math.round(r.length)}m` : '';
  $('time').textContent = r?.ok ? `⏱ 약 ${Math.max(1, Math.round(r.length / WALK_MPS))}초` : '';
  $('src').textContent = g.source === 'ai' ? 'Claude AI' : '예비 안내';
  $('src').className = `src ${g.source === 'ai' ? 'ai' : ''}`;
  const turns = r?.ok ? [...r.steps.map((s) => s.turn), 'outside'] : [];
  $('steps').innerHTML = g.steps.map((t, k) => `<li class="${turns[k] === 'exit' ? 'exit' : ''} ${k === 0 && P.status === 'evacuating' ? 'now' : ''}"><span class="ic">${ICON[turns[k]] || '•'}</span><span>${esc(t)}</span></li>`).join('');
  $('caution').hidden = !g.caution;
  $('caution').textContent = `⚠ ${g.caution || ''}`;
}
function speakGuide() {
  const g = P.guide || ruleGuide(P.route, P.lang);
  speak([g.title, ...g.steps, g.caution].filter(Boolean).join('. '));
}
$('btnSpeak').onclick = () => { unlockAudio(); speakGuide(); };
function speak(text) {
  if (!('speechSynthesis' in window) || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = SPEECH_LANG[P.lang] || 'ko-KR';
  const v = speechSynthesis.getVoices().find((x) => x.lang?.startsWith(u.lang.slice(0, 2)));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}
function renderAnnounce() {
  const a = P.announce;
  $('annCard').hidden = !a;
  if (!a) return;
  $('ann').textContent = a[P.lang] || a.ko;
  $('annSrc').textContent = a.source === 'ai' ? 'Claude AI' : '예비 방송';
  $('annSrc').className = `src ${a.source === 'ai' ? 'ai' : ''}`;
}
function renderRules() { $('rules').innerHTML = RULES[P.lang].map((r) => `<li>${esc(r)}</li>`).join(''); }

// ---------- 이동 시뮬레이션(실제로 걷는 대신 점이 움직임) ----------
$('btnWalk').onclick = () => {
  if (P.walk) { P.walk = null; $('btnWalk').classList.remove('on'); return; }
  if (!P.route?.ok) { toast('갈 수 있는 경로가 없습니다'); return; }
  const asm = assemblyFor(P.layout, P.route.exit);
  P.walk = { path: [...P.route.points, ...outdoorPath(P.layout, P.route.exit, asm).slice(1)], i: 1 };
  P.status = P.alert && !P.alert.cleared ? 'evacuating' : P.status;
  $('btnWalk').classList.add('on');
};
let lastT = performance.now(), sendAcc = 0;
// 화면이 가려져도 걷기는 계속되도록 타이머로 움직임
setInterval(() => { const now = performance.now(); const dt = Math.min(0.5, (now - lastT) / 1000); lastT = now; stepWalk(dt); }, 100);
function stepWalk(dt) {
  const w = P.walk;
  if (!w) return;
  let left = dt * 1.4;
  while (left > 0 && w.i < w.path.length) {
    const [tx, tz] = w.path[w.i];
    const dx = tx - P.me.x, dz = tz - P.me.z, d = Math.hypot(dx, dz);
    if (d <= left) { P.me.x = tx; P.me.z = tz; left -= d; w.i++; } else { P.me.x += dx / d * left; P.me.z += dz / d * left; left = 0; }
  }
  // 걷는 동안 남은 거리(집결지까지) 표시
  let left2 = 0, [px, pz] = [P.me.x, P.me.z];
  for (let i = w.i; i < w.path.length; i++) { left2 += Math.hypot(w.path[i][0] - px, w.path[i][1] - pz); [px, pz] = w.path[i]; }
  $('dist').textContent = `🚶 집결지까지 ${Math.round(left2)}m`;
  $('time').textContent = `⏱ 약 ${Math.max(1, Math.round(left2 / 1.4))}초`;
  sendAcc += dt;
  if (sendAcc > 1) { sendAcc = 0; sendMe(); }
  const inside = P.me.x >= 0 && P.me.z >= 0 && P.me.x <= P.layout.width && P.me.z <= P.layout.depth;
  if (w.i >= w.path.length) {
    P.walk = null; $('btnWalk').classList.remove('on');
    if (P.alert && !P.alert.cleared) { P.status = 'safe'; $('safe').hidden = false; navigator.vibrate?.(200); }
    sendMe();
    toast('⛳ 집결지에 도착했습니다');
  } else if (inside && Math.random() < 0.08) {
    // 걸으면서 경로 다시 계산(불이 번지면 바뀜)
    P.route = findRoute(P.grid, P.layout, P.field, P.me.x, P.me.z);
    if (P.route.ok) { const asm = assemblyFor(P.layout, P.route.exit); w.path = [[P.me.x, P.me.z], ...P.route.points.slice(1), ...outdoorPath(P.layout, P.route.exit, asm).slice(1)]; w.i = 1; }
  }
}

// ---------- 지도 그리기 ----------
const cv = $('map'), g = cv.getContext('2d');
let base = null, view = null; // view: {minX, minZ, ppm}
function bounds() {
  const L = P.layout;
  let minX = 0, minZ = 0, maxX = L.width, maxZ = L.depth;
  for (const a of L.assembly) { minX = Math.min(minX, a.x - 5); maxX = Math.max(maxX, a.x + 5); minZ = Math.min(minZ, a.z - 4); maxZ = Math.max(maxZ, a.z + 4); }
  return { minX: minX - 1, minZ: minZ - 1, maxX: maxX + 1, maxZ: maxZ + 1 };
}
function drawBase() {
  const b = bounds();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssW = cv.clientWidth || 360;
  const ppm = (cssW * dpr) / (b.maxX - b.minX);
  cv.width = Math.round(cssW * dpr);
  cv.height = Math.round((b.maxZ - b.minZ) * ppm);
  view = { ...b, ppm, dpr };
  base = document.createElement('canvas');
  base.width = cv.width; base.height = cv.height;
  const c = base.getContext('2d');
  const X = (x) => (x - b.minX) * ppm, Z = (z) => (z - b.minZ) * ppm;
  const L = P.layout;
  c.fillStyle = '#0b1118'; c.fillRect(0, 0, base.width, base.height);
  // 집결지
  for (const a of L.assembly) {
    c.fillStyle = 'rgba(34,197,94,.25)'; c.fillRect(X(a.x - 4), Z(a.z - 2.5), 8 * ppm, 5 * ppm);
    c.strokeStyle = '#22c55e'; c.lineWidth = 2; c.strokeRect(X(a.x - 4), Z(a.z - 2.5), 8 * ppm, 5 * ppm);
    c.fillStyle = '#86efac'; c.font = `800 ${Math.max(10, ppm * 1.1)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('⛳ 집결지', X(a.x), Z(a.z));
  }
  c.fillStyle = '#1b2632'; c.fillRect(X(0), Z(0), L.width * ppm, L.depth * ppm);
  for (const zn of L.zones) {
    c.fillStyle = 'rgba(148,163,184,.18)'; c.font = `700 ${Math.max(9, ppm * 0.95)}px sans-serif`; c.textAlign = 'center';
    c.fillText(zn.name, X(zn.x + zn.w / 2), Z(zn.z + 1.2));
  }
  for (const ob of L.objects) {
    c.fillStyle = ob.type === 'drums' || ob.type === 'tank' ? '#5b2a2a' : '#334155';
    c.fillRect(X(ob.x - ob.w / 2), Z(ob.z - ob.d / 2), ob.w * ppm, ob.d * ppm);
  }
  c.strokeStyle = '#e2e8f0'; c.lineCap = 'square';
  const opens = [...L.doors.map((d) => ({ ...d, h: 0.65 })), ...L.exits.map((e) => ({ ...e, h: 0.95 }))];
  for (const s of L.walls) {
    const outer = (s.z1 === 0 && s.z2 === 0) || (s.z1 === L.depth && s.z2 === L.depth) || (s.x1 === 0 && s.x2 === 0) || (s.x1 === L.width && s.x2 === L.width);
    c.lineWidth = outer ? Math.max(3, ppm * 0.35) : Math.max(2, ppm * 0.2);
    const len = Math.hypot(s.x2 - s.x1, s.z2 - s.z1), ux = (s.x2 - s.x1) / len, uz = (s.z2 - s.z1) / len;
    const cuts = opens.map((o) => {
      const t = (o.x - s.x1) * ux + (o.z - s.z1) * uz, perp = Math.abs((o.x - s.x1) * -uz + (o.z - s.z1) * ux);
      return perp < 0.5 && t > -0.5 && t < len + 0.5 ? [t - o.h, t + o.h] : null;
    }).filter(Boolean).sort((a, bb) => a[0] - bb[0]);
    let t = 0;
    const line = (a, bb) => { if (bb - a < 0.05) return; c.beginPath(); c.moveTo(X(s.x1 + ux * a), Z(s.z1 + uz * a)); c.lineTo(X(s.x1 + ux * bb), Z(s.z1 + uz * bb)); c.stroke(); };
    for (const [a, bb] of cuts) { line(t, Math.max(t, a)); t = Math.max(t, bb); }
    line(t, len);
  }
  for (const e of L.exits) {
    c.fillStyle = '#16a34a'; const w = Math.max(26, ppm * 2.6), h = Math.max(14, ppm * 1.2);
    c.fillRect(X(e.x) - w / 2, Z(e.z) - h / 2, w, h);
    c.fillStyle = '#fff'; c.font = `800 ${Math.max(9, ppm * 0.8)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(`🚪${e.id}`, X(e.x), Z(e.z));
  }
}
window.addEventListener('resize', () => { if (P.layout) drawBase(); });

let cmpT = 0;
function frame(now) {
  if (P.layout && now - cmpT > 120) { cmpT = now; renderCompass(); }
  if (base && view) {
    const t = now / 1000;
    const { ppm, minX, minZ } = view;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0b1118'; g.fillRect(0, 0, cv.width, cv.height);
    // 확대: 내 위치 중심
    let k = 1, ox = 0, oz = 0;
    if (P.zoom && P.me) {
      k = 2.2;
      ox = cv.width / 2 - (P.me.x - minX) * ppm * k;
      oz = cv.height / 2 - (P.me.z - minZ) * ppm * k;
      ox = Math.min(0, Math.max(cv.width - cv.width * k, ox));
      oz = Math.min(0, Math.max(cv.height - cv.height * k, oz));
    }
    g.setTransform(k, 0, 0, k, ox, oz);
    g.drawImage(base, 0, 0);
    const X = (x) => (x - minX) * ppm, Z = (z) => (z - minZ) * ppm;
    // 감지기
    for (const s of P.sensors) {
      g.fillStyle = s.status === 'alarm' ? (Math.sin(t * 12) > 0 ? '#ff2200' : '#7f1d1d') : '#f59e0b';
      g.beginPath(); g.arc(X(s.x), Z(s.z), Math.max(2.5, ppm * 0.3), 0, Math.PI * 2); g.fill();
    }
    // 불빛점(감지기로 추정한 화재)
    for (const f of P.fires) {
      const R = (f.r + 5) * ppm;
      const pulse = 0.85 + Math.sin(t * 5) * 0.15;
      const gr = g.createRadialGradient(X(f.x), Z(f.z), 0, X(f.x), Z(f.z), R * pulse);
      gr.addColorStop(0, 'rgba(255,240,180,0.95)'); gr.addColorStop(0.15, 'rgba(255,120,30,0.9)');
      gr.addColorStop(f.r / (f.r + 5), 'rgba(239,68,68,0.55)'); gr.addColorStop(1, 'rgba(239,68,68,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(X(f.x), Z(f.z), R * pulse, 0, Math.PI * 2); g.fill();
      const ring = (t * 0.8) % 1;
      g.strokeStyle = `rgba(255,90,40,${1 - ring})`; g.lineWidth = 2 / k * view.dpr;
      g.beginPath(); g.arc(X(f.x), Z(f.z), f.r * ppm * (0.5 + ring), 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#fff'; g.font = `800 ${Math.max(10, ppm * 0.9)}px sans-serif`; g.textAlign = 'center';
      g.fillText('🔥 화재', X(f.x), Z(f.z) - f.r * ppm - 4);
    }
    // 경로
    if (P.route?.ok) {
      const asm = assemblyFor(P.layout, P.route.exit);
      const pts = [...P.route.points, ...outdoorPath(P.layout, P.route.exit, asm).slice(1)];
      g.lineJoin = 'round'; g.lineCap = 'round';
      g.strokeStyle = 'rgba(34,197,94,0.35)'; g.lineWidth = Math.max(6, ppm * 1.1);
      g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.stroke();
      g.setLineDash([ppm * 0.9, ppm * 0.7]); g.lineDashOffset = -t * ppm * 3;
      g.strokeStyle = '#4ade80'; g.lineWidth = Math.max(3, ppm * 0.45);
      g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.stroke();
      g.setLineDash([]);
      const e = P.route.exit;
      g.strokeStyle = '#4ade80'; g.lineWidth = 3;
      g.beginPath(); g.arc(X(e.x), Z(e.z), ppm * (1.8 + Math.sin(t * 6) * 0.4), 0, Math.PI * 2); g.stroke();
    }
    // 나
    if (P.me) {
      // 휴대폰이 향한 쪽(손전등 빛처럼)
      if (CMP.on && performance.now() - CMP.last < 3000) {
        const a = (CMP.heading - 90) * Math.PI / 180, R = ppm * 6, sp = 0.45;
        const gr = g.createRadialGradient(X(P.me.x), Z(P.me.z), 0, X(P.me.x), Z(P.me.z), R);
        gr.addColorStop(0, 'rgba(63,169,255,.55)'); gr.addColorStop(1, 'rgba(63,169,255,0)');
        g.fillStyle = gr; g.beginPath(); g.moveTo(X(P.me.x), Z(P.me.z)); g.arc(X(P.me.x), Z(P.me.z), R, a - sp, a + sp); g.closePath(); g.fill();
      }
      const pr = (t * 1.2) % 1;
      g.fillStyle = `rgba(63,169,255,${0.45 * (1 - pr)})`;
      g.beginPath(); g.arc(X(P.me.x), Z(P.me.z), ppm * (0.8 + pr * 2.2), 0, Math.PI * 2); g.fill();
      g.fillStyle = '#3fa9ff'; g.strokeStyle = '#fff'; g.lineWidth = 2.5;
      g.beginPath(); g.arc(X(P.me.x), Z(P.me.z), Math.max(5, ppm * 0.6), 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.font = `800 ${Math.max(10, ppm * 0.85)}px sans-serif`; g.textAlign = 'center';
      g.fillText('나', X(P.me.x), Z(P.me.z) - Math.max(9, ppm * 1.1));
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

$('btnZoom').onclick = () => { P.zoom = !P.zoom; $('btnZoom').classList.toggle('on', P.zoom); };
$('btnLoc').onclick = () => { P.pickMode = !P.pickMode; $('btnLoc').classList.toggle('on', P.pickMode); $('mapHint').hidden = !P.pickMode; };
cv.addEventListener('click', (e) => {
  if (!P.pickMode || !view) return;
  const r = cv.getBoundingClientRect();
  const px = (e.clientX - r.left) * (cv.width / r.width), pz = (e.clientY - r.top) * (cv.height / r.height);
  const x = px / view.ppm + view.minX, z = pz / view.ppm + view.minZ;
  if (x < 0 || z < 0 || x > P.layout.width || z > P.layout.depth) { toast('건물 안을 눌러 주세요'); return; }
  P.pickMode = false; $('btnLoc').classList.remove('on'); $('mapHint').hidden = true;
  P.zoom = false; $('btnZoom').classList.remove('on');
  P.walk = null; $('safe').hidden = true;
  setMe(x, z, '직접 지정');
});

// ---------- 시작: 서버가 있으면 관제 화면과 연결, 없으면(웹 링크) 이 휴대폰에서 혼자 계산 ----------
const H = await checkAI();
P.aiOn = H.ai;
if (H.server && !new URLSearchParams(location.search).has('solo')) { // ?solo=1: 서버가 있어도 웹 시연판처럼
  setInterval(poll, 1500);
  setInterval(sendMe, 2500);
  poll();
} else startLocal();
