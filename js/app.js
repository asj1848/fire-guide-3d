// 관제 화면: 도면 인식 → 3D 생성 → 감지기·QR 배치 → 안전 점검 → [화재 감지 → AI 판단 → 직원 앱 알림 → 위치별 AI 대피 안내]
import * as THREE from 'three';
import { defaultLayout, validateLayout, buildGrid, autoPlaceQR, zoneAt } from './layout.js?v=a4f75908';
import { computeField, findRoute, assemblyFor, outdoorPath, inspectMetrics, WALK_MPS } from './route.js?v=a4f75908';
import { buildSmokeGrid, predictSmoke, draftNear, routeSmokeRisk, smokeAt } from './smoke.js?v=a4f75908';
import { ruleGuide, ruleAnnounce, ruleInspect, ruleDrill, guideInput, RULES, LANGS, SPEECH_LANG } from './guide.js?v=a4f75908';
import { autoPlaceSensors, readSensors, estimateFires, detectInput, ruleDetect } from './sensors.js?v=a4f75908';
import { callAI, onAILog, reasonKo, shrinkImage, checkAI } from './ai.js?v=a4f75908';
import { createViewer } from './viewer.js?v=a4f75908';
import { buildFactory } from './factory3d.js?v=a4f75908';
import { FireFX, RouteFX, Walkers, SensorFX, FirePointFX, UserFX, SmokeForecastFX } from './fx.js?v=a4f75908';
import { drawPlan } from './plan2d.js?v=a4f75908';
import { qrCanvas } from './textures.js?v=a4f75908';
import { zoneById } from './site.js?v=a4f75908';

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const S = {
  layout: null, grid: null, field: null,
  trueFires: [], // 진짜 불(시뮬레이션) — 시스템은 모르고 감지기만 반응
  fires: [], // 감지기로 추정한 불(경로 계산·앱 표시에 씀)
  faults: [], readings: [], verdict: null, alert: null,
  start: null, route: null, lang: 'ko', mode: 'select',
  factory: null, fireFX: null, routeFX: null, walkers: null, sensorFX: null, pointFX: null, userFX: null,
  smokeGrid: null, smoke: null, smokeFX: null, showSmoke: true, // 연기 이동 예측
  cutaway: true, showAll: false, aiOn: false, base: location.origin, drill: null, evac: null, announce: null, metrics: null, users: [],
};
const viewer = createViewer($('stage'), { quality: new URLSearchParams(location.search).get('q') || 'auto' });

// ---------------- 공통 UI ----------------
function toast(msg, ms = 3200) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, ms);
}
function busy(text) { $('busy').hidden = !text; if (text) $('busyText').textContent = text; }
function stepState(n, cls, html) {
  const el = document.querySelector(`.step[data-step="${n}"]`);
  el.classList.remove('run', 'done', 'warn');
  if (cls) el.classList.add(cls);
  if (html !== undefined) $(`r${n}`).innerHTML = html;
}
const srcTag = (r) => (r.source === 'ai' ? '<span class="tag ai">AI</span>' : `<span class="tag rule" title="${esc(reasonKo(r.reason))}">예비</span>`);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

onAILog((e) => {
  const li = document.createElement('li');
  const time = new Date().toLocaleTimeString('ko-KR', { hour12: false });
  li.innerHTML = `${time} <span class="${e.source}">${e.task}</span> → ${e.source === 'ai' ? 'AI 완료' : `예비 사용(${esc(reasonKo(e.reason))})`} · ${(e.ms / 1000).toFixed(1)}초`;
  $('aiLog').prepend(li);
  while ($('aiLog').children.length > 40) $('aiLog').lastChild.remove();
});
setInterval(() => { $('chipClock').textContent = new Date().toLocaleTimeString('ko-KR', { hour12: false }); }, 1000);

// ---------------- 시작 ----------------
async function init() {
  // 서버(npm start)가 있는지 확인. 웹 링크(정적 호스팅)로 열면 서버 없이 예비 모드로 동작
  // (웹 링크에서도 config.js에 AI 서버 주소가 있으면 Claude를 쓴다)
  const h = await checkAI();
  S.server = h.server; S.aiOn = h.ai;
  // 서버가 있어야 되는 기능(휴대폰 앱 연동·QR 인쇄)은 숨긴다
  for (const id of ['btnPrint', 'btnApp', 'btnPhone']) $(id).hidden = !S.server;
  $('chipAI').textContent = S.aiOn ? '● Claude AI 연결' : '○ AI 예비 모드';
  $('chipAI').className = `chip ${S.aiOn ? 'ai' : 'warn'}`;
  $('chipAI').title = S.aiOn ? 'Claude가 도면 인식·화재 판단·안내문·방송·점검을 맡습니다'
    : S.server ? '키·로그인이 없어 미리 만든 규칙으로 동작합니다' : '웹 시연판: 서버 없이 미리 만든 규칙으로 동작합니다(휴대폰 앱 연동 제외)';
  if (S.server) try {
    const lan = await (await fetch('/api/lan')).json();
    const ip = lan.addresses?.[0]?.ip;
    if (ip && /^(localhost|127\.)/.test(location.hostname)) S.base = `http://${ip}:${lan.port}`;
  } catch { /* 그대로 */ }
  for (const [k, v] of Object.entries(LANGS)) {
    const b = document.createElement('button');
    b.textContent = v; b.dataset.lang = k; if (k === S.lang) b.classList.add('on');
    b.onclick = () => { S.lang = k; document.querySelectorAll('#langs button').forEach((x) => x.classList.toggle('on', x === b)); renderRules(); updateGuide(); renderAnnounce(); };
    $('langs').append(b);
  }
  renderRules();
  await loadLayout(defaultLayout(), { source: '내장 예시 배치도', fly: true });
  stepState(1, 'done', '내장 예시 배치도');
  selectQR(startQRFromURL() || S.layout.qr[Math.min(6, S.layout.qr.length - 1)]?.id);
  setInterval(sensorTick, 1000);
  if (S.server) setInterval(pollUsers, 1500);
}

/** 구역 QR(fire.html?zone=Z1-05)로 들어왔으면 그 구역에 있는(없으면 가장 가까운) 안내판에서 출발 */
function startQRFromURL() {
  const z = zoneById(new URLSearchParams(location.search).get('zone') || '');
  if (!z || z.floor !== 0 || !S.layout.qr.length) return null;
  const cx = z.x + z.w / 2, cz = z.z + z.d / 2;
  const inZone = S.layout.qr.filter((q) => q.zone === z.name);
  const pool = inZone.length ? inZone : S.layout.qr;
  return pool.reduce((b, q) => (Math.hypot(q.x - cx, q.z - cz) < Math.hypot(b.x - cx, b.z - cz) ? q : b)).id;
}

// ---------------- ②③ 배치도 → 3D + 감지기 + QR ----------------
async function loadLayout(layout, { source = '', fly = false } = {}) {
  stepState(2, 'run', '3D 공장을 만드는 중…');
  await sleep(30);
  S.layout = layout;
  S.grid = buildGrid(layout);
  let qrNote = '도면의 QR 위치';
  if (!layout.qr.length) { layout.qr = autoPlaceQR(layout, S.grid); qrNote = '14m 안에 하나씩 자동'; }
  if (!layout.sensors?.length) layout.sensors = autoPlaceSensors(layout);
  resetIncident();
  if (S.factory) viewer.scene.remove(S.factory.root);
  const f = buildFactory(layout, { quality: viewer.quality, qrUrl: (id) => `${S.base}/phone.html?loc=${id}` });
  viewer.scene.add(f.root);
  S.factory = f;
  S.fireFX = new FireFX(f.root, layout.height);
  S.routeFX = new RouteFX(f.root);
  S.walkers = new Walkers(f.root);
  S.sensorFX = new SensorFX(f.root, layout.sensors, layout.height);
  S.pointFX = new FirePointFX(f.root);
  S.userFX = new UserFX(f.root);
  S.smokeGrid = buildSmokeGrid(layout);
  S.smokeFX = new SmokeForecastFX(f.root, layout.width, layout.depth, layout.height);
  S.smokeFX.setVisible(S.showSmoke);
  updateSmoke();
  $('bldName').textContent = `${layout.name} · 3D 관제`;
  stepState(2, 'done', `<b>${layout.width}×${layout.depth}m</b> · 비상구 <b>${layout.exits.length}</b>`);
  $('r2').title = `설비 ${layout.objects.length}개 · 비상구 ${layout.exits.length}곳 · 소방설비 ${layout.safety.length}개 · ${source}`;
  stepState(3, 'done', `감지기 <b>${layout.sensors.length}</b> · QR <b>${layout.qr.length}</b>`);
  $('r3').title = `천장 감지기 ${layout.sensors.length}개(약 7m 간격) · QR 안내판 ${layout.qr.length}곳(${qrNote})`;
  $('sensorBars').style.gridTemplateColumns = `repeat(${Math.min(12, Math.round(layout.width / 7))}, 1fr)`;
  renderQRChips();
  await postState({ layout, fires: [], drill: null, announce: null, alert: null, sensors: null });
  recompute();
  if (fly) view('overview');
  $('grade').textContent = ''; $('issues').innerHTML = ''; stepState(4, null, '-');
}

// 출발 위치 고르기(드롭다운). 3D 바닥을 클릭하면 "직접 고른 위치"가 맨 위에 생긴다
function renderQRChips() {
  const sel = $('qrChips');
  sel.innerHTML = '<option value="" hidden>바닥을 클릭해 고른 위치</option>'
    + S.layout.qr.map((q) => `<option value="${esc(q.id)}">${esc(q.id)} ${esc(q.zone)}</option>`).join('');
  sel.onchange = () => sel.value && selectQR(sel.value, true);
}
function setStartPick(id) {
  const sel = $('qrChips');
  sel.options[0].textContent = id ? '바닥을 클릭해 고른 위치' : `📍 ${S.start?.label || '직접 고른 위치'}`;
  sel.value = id || '';
}
function selectQR(id, fly = false) {
  const q = S.layout.qr.find((x) => x.id === id);
  if (!q) return;
  S.start = { x: q.x, z: q.z, qr: q.id, label: `${q.id} · ${q.zone}` };
  for (const qb of S.factory.qrBoards) qb.highlight = qb.q.id === id;
  setStartPick(id);
  recompute();
  if (fly) flyToPoint(q.x, q.z, 16);
}

// ---------------- 경로 ----------------
function recompute() {
  const sm = S.smoke;
  S.field = computeField(S.grid, S.layout, S.fires, { smokeT: sm ? (x, z) => smokeAt(sm, x, z) : null });
  if (S.start) {
    S.route = findRoute(S.grid, S.layout, S.field, S.start.x, S.start.z);
    const asm = S.route.ok ? assemblyFor(S.layout, S.route.exit) : null;
    S.routeFX.setRoute(S.route, asm && { ...asm, path: outdoorPath(S.layout, S.route.exit, asm) }, [S.start.x, S.start.z]);
    for (const ex of S.factory.exits) ex.highlight = S.route.ok && ex.exit.id === S.route.exit.id;
  }
  S.routeFX.setAll(S.showAll ? S.layout.qr.map((q) => findRoute(S.grid, S.layout, S.field, q.x, q.z)) : []);
  updateGuide();
  renderSmoke();
}

// ---------------- 연기 이동 예측 ----------------
// 감지기로 추정한 불(S.fires)만 보고 계산한다(진짜 불 위치는 모름).
function updateSmoke() {
  S.smoke = S.fires.length && S.smokeGrid ? predictSmoke(S.smokeGrid, S.layout, S.fires) : null;
  S.smokeFX?.set(S.smoke);
  renderSmoke();
}
function renderSmoke() {
  const p = S.smoke;
  $('smokeCard').hidden = !p;
  if (!p) return;
  const f = p.fires[0];
  $('smArrow').textContent = f.arrow;
  $('smMain').textContent = `연기 ${f.compass}쪽 · ${f.speed} m/s`;
  $('smSub').textContent = `${f.towardVent || f.towardZone} 쪽 · 1분 ${Math.round(f.reach[60])}m · 2분 ${Math.round(f.reach[120])}m`;
  // 2분 안에 연기가 닿는 비상구만
  const soon = p.exits.filter((e) => e.t < 120);
  $('smExits').innerHTML = soon.length ? '<span style="background:none;padding-left:0">연기 도착</span>' + soon.map((e) =>
    `<span class="${e.t < 60 ? 'hot' : 'warm'}" title="${esc(e.name)}">${esc(e.id)} ${e.t < 60 ? `${e.t}초` : `${Math.floor(e.t / 60)}분 ${e.t % 60}초`}</span>`).join('') : '';
  const risk = S.route?.ok ? routeSmokeRisk(p, S.route.points, WALK_MPS) : null;
  const el = $('smRisk');
  el.hidden = !S.route?.ok;
  el.className = `sm-risk${risk ? ' bad' : ''}`;
  el.textContent = risk
    ? risk.meters < 1
      ? `⚠ 지금 위치에 ${risk.smokeT}초 안에 연기가 찹니다 — 바로 낮은 자세로 출발하세요.`
      : `⚠ 경로 ${risk.meters}m 지점에 연기가 먼저 올 수 있어요(${risk.smokeT}초 뒤) — 낮은 자세로 빠르게.`
    : '✓ 내 경로는 연기보다 먼저 빠져나갈 수 있습니다(예상).';
}

let guideSeq = 0;
const guideCache = new Map();
async function updateGuide() {
  const r = S.route;
  $('where').textContent = S.start ? `출발: ${S.start.label}` : 'QR 위치를 고르거나 바닥을 클릭하세요';
  if (!S.start) return;
  $('routeCard').classList.toggle('danger', !r?.ok || S.fires.length > 0);
  const asm = r?.ok ? assemblyFor(S.layout, r.exit) : null;
  const rule = ruleGuide(r, S.lang, asm?.name);
  renderGuide(rule, r);
  if (!r?.ok) return;
  const key = `${S.lang}|${r.exit.id}|${r.steps.map((s) => s.turn + s.meters).join(',')}|${r.closedExits.join()}|${r.smokeOnPath > 0.05}`;
  if (guideCache.has(key)) { renderGuide(guideCache.get(key), r); return; }
  if (!S.aiOn) return;
  const seq = ++guideSeq;
  $('guideSrc').textContent = 'AI 작성 중…'; $('guideSrc').className = 'src ai';
  const out = await callAI('guide', guideInput(r, S.lang, asm), () => rule);
  if (seq !== guideSeq) return;
  const data = { ...out.data, source: out.source, reason: out.reason };
  if (out.source === 'ai') guideCache.set(key, data);
  renderGuide(data, r);
}
const TURN_ICON = { start: '↑', straight: '↑', left: '↰', right: '↱', 'slight-left': '↖', 'slight-right': '↗', back: '↶', exit: '🚪', outside: '⛳' };
function renderGuide(g, r) {
  $('routeTitle').textContent = g.title;
  $('routeDist').textContent = r?.ok ? `📏 ${Math.round(r.length)}m` : '';
  $('routeTime').textContent = r?.ok ? `⏱ 약 ${Math.max(1, Math.round(r.seconds))}초` : '';
  $('guideSrc').textContent = g.source === 'ai' ? 'Claude AI' : '예비 안내';
  $('guideSrc').className = `src ${g.source === 'ai' ? 'ai' : ''}`;
  $('guideSrc').title = g.reason ? reasonKo(g.reason) : '';
  const ol = $('steps'); ol.innerHTML = '';
  const turns = r?.ok ? [...r.steps.map((s) => s.turn), 'outside'] : [];
  g.steps.forEach((text, k) => {
    const li = document.createElement('li');
    const turn = turns[k] || 'straight';
    if (turn === 'exit') li.className = 'exit';
    li.innerHTML = `<span class="ic">${TURN_ICON[turn] || '•'}</span><span>${esc(text)}</span>`;
    ol.append(li);
  });
  $('caution').hidden = !g.caution || !S.fires.length; // 평상시 일반 주의 문구는 숨긴다
  $('caution').textContent = `⚠ ${g.caution || ''}`;
}
function renderRules() { $('rules').innerHTML = RULES[S.lang].map((r) => `<li>${esc(r)}</li>`).join(''); }

// ---------------- ⑤ 화재 감지 (1초마다) ----------------
let simT = 0, detectPending = false, lastSig = '', lastDetectAt = 0, quietSince = 0;
async function sensorTick() {
  if (!S.layout) return;
  simT += 1;
  for (const f of S.trueFires) {
    f.age += 1;
    if (S.spread && f.r < S.spread.max) f.r = Math.min(S.spread.max, f.r + S.spread.rate);
  }
  if (S.trueFires.length) S.fireFX.setFires(S.trueFires);
  S.readings = readSensors(S.layout.sensors, S.trueFires, simT, S.faults);
  S.sensorFX.setReadings(S.readings);
  renderSensors();
  const flagged = S.readings.filter((r) => r.status !== 'normal');
  if (simT % 2 === 0) postState({ sensors: flagged.map(({ id, x, z, zone, tempC, smokePct, status }) => ({ id, x, z, zone, tempC, smokePct, status })) });

  // 경보 중인데 감지기가 모두 정상으로 돌아오면 진화 확인
  if (!flagged.length) {
    if (S.alert && !S.alert.cleared && Date.now() - quietSince > 6000) clearAlert();
    lastSig = '';
    return;
  }
  quietSince = Date.now();
  // 이미 화재로 판단했으면 AI를 다시 부르지 않고 위치만 갱신
  if (S.alert && !S.alert.cleared) { updateEstimate(); return; }
  const sig = flagged.map((r) => `${r.id}${r.status[0]}`).join(',');
  if (detectPending || (sig === lastSig && Date.now() - lastDetectAt < 8000) || Date.now() - lastDetectAt < 3000) return;
  lastSig = sig; lastDetectAt = Date.now(); detectPending = true;
  const input = detectInput(S.readings, S.layout.name);
  stepState(5, 'run');
  const out = await callAI('detect', input, () => ruleDetect(input));
  detectPending = false;
  const v = { ...out.data, source: out.source, reason: out.reason, aiReason: out.data.reason };
  S.verdict = v;
  renderVerdict(v);
  if (v.verdict === 'fire') raiseAlert(v);
}

function renderSensors() {
  const bars = $('sensorBars');
  if (bars.children.length !== S.readings.length) bars.innerHTML = S.readings.map(() => '<i></i>').join('');
  S.readings.forEach((r, k) => {
    const el = bars.children[k];
    el.className = r.status === 'normal' ? '' : r.status;
    el.title = `${r.id} ${r.zone}\n온도 ${r.tempC}℃ · 연기 ${r.smokePct}%/m`;
  });
  const a = S.readings.filter((r) => r.status === 'alarm').length, w = S.readings.filter((r) => r.status === 'warn').length;
  $('sensSum').textContent = a ? `경보 ${a}` : w ? `경고 ${w}` : `정상 ${S.readings.length}`;
  $('sensSum').className = `sens ${a ? 'alarm' : w ? 'warn' : ''}`;
}
function renderVerdict(v) {
  const label = { fire: '🔥 진짜 화재로 판단', false_alarm: '🔧 오작동으로 판단 — 대피 알림 보류', watch: '👀 지켜보는 중' }[v.verdict];
  stepState(5, v.verdict === 'fire' ? 'warn' : v.verdict === 'false_alarm' ? 'done' : 'run',
    `${srcTag(v)} <b>${label}</b> (확신 ${Math.round(v.confidence * 100)}%)<div class="verdict ${v.verdict}">근거: ${esc(v.aiReason)}<br>조치: ${esc(v.action)}</div>`);
  if (v.verdict === 'false_alarm') toast(`AI: ${v.sensorIds.join(', ')} 오작동 가능성 — 직원 대피 알림은 보내지 않습니다`, 5000);
}

function updateEstimate() {
  const est = estimateFires(S.readings).map((f) => ({ ...f, zone: zoneAt(S.layout, f.x, f.z) }));
  if (!est.length) return;
  const changed = JSON.stringify(est.map((e) => [e.x, e.z, e.r])) !== JSON.stringify(S.fires.map((e) => [e.x, e.z, e.r]));
  if (!changed) return;
  S.fires = est;
  S.pointFX.set(est);
  updateSmoke();
  recompute();
  postState({ fires: est });
  if (S.evac) rerouteWalkers();
}

// ---------------- ⑥ 앱 알림 ----------------
async function raiseAlert(v) {
  S.fires = [];
  updateEstimate();
  if (!S.fires.length) return;
  S.alert = { id: `A${Date.now()}`, time: Date.now(), zone: S.fires[0].zone, confidence: v.confidence, reason: v.aiReason, source: v.source, cleared: false };
  S.factory.setAlarm(true); viewer.setAlarm(true); sirenUpdate();
  setFireChip();
  showBanner();
  setFold('guidePanel', false); // 불이 나면 대피 안내는 항상 펼친다
  await postState({ alert: S.alert, fires: S.fires });
  checkItem(0);
  stepState(6, 'run', `📲 직원 앱에 화재 알림을 보냈습니다. 앱이 각자 위치에서 경로를 계산합니다.`);
  makeAnnounce();
  // 가상 직원(시뮬레이션) 대피 시작
  if (!S.evac) startEvac();
  checkItem(1);
  flyToPoint(S.fires[0].x, S.fires[0].z, 30);
}
function clearAlert() {
  S.alert = { ...S.alert, cleared: true };
  S.fires = []; S.pointFX.set([]); updateSmoke();
  S.factory.setAlarm(false); viewer.setAlarm(false); sirenUpdate();
  setFireChip(); $('alertBanner').hidden = true; $('announce').hidden = true;
  recompute();
  postState({ alert: S.alert, fires: [], announce: null });
  stepState(5, 'done', '감지기가 모두 정상으로 돌아왔습니다(진화 확인).');
  toast('✅ 감지기 정상 복귀 — 경보 해제 알림을 보냈습니다', 5000);
}
function showBanner() {
  const b = $('alertBanner');
  const tag = S.alert.source === 'ai' ? 'Claude AI 판단' : '규칙 판단';
  b.innerHTML = `<b>🔥 화재 경보 — ${esc(S.alert.zone)}</b><div class="sub">${tag} · 확신 ${Math.round(S.alert.confidence * 100)}% · 직원 앱 알림 발송됨 · 앱 사용자 <span id="userCount">${S.users.length}</span>명</div>`;
  b.hidden = false;
}
function setFireChip() {
  const on = S.alert && !S.alert.cleared;
  $('chipFire').textContent = on ? `🔥 화재 경보 · ${S.alert.zone}` : '평상시';
  $('chipFire').className = `chip ${on ? 'fire' : 'ok'}`;
}

async function makeAnnounce() {
  const plan = [];
  const seen = new Set();
  for (const q of S.layout.qr) {
    if (seen.has(q.zone)) continue;
    seen.add(q.zone);
    const r = findRoute(S.grid, S.layout, S.field, q.x, q.z);
    if (r.ok) plan.push({ zone: q.zone, exitId: r.exit.id, exitName: r.exit.name });
  }
  const closed = S.field.closedExits.map((k) => ({ id: S.layout.exits[k].id, name: S.layout.exits[k].name }));
  const input = { fires: S.fires.map((f) => ({ zone: f.zone, cause: S.drill?.cause || '' })), closedExits: closed, plan };
  $('announce').hidden = false;
  $('annSrc').textContent = S.aiOn ? 'AI 작성 중…' : '';
  const out = await callAI('announce', input, () => ruleAnnounce(input));
  S.announce = { ...out.data, source: out.source };
  renderAnnounce();
  postState({ announce: S.announce });
  checkItem(2);
  speak(S.announce[S.lang], S.lang);
}
function renderAnnounce() {
  if (!S.announce) return;
  $('annText').textContent = S.announce[S.lang] || S.announce.ko;
  $('annSrc').textContent = S.announce.source === 'ai' ? 'Claude AI' : '예비 방송';
  $('annSrc').className = `src ${S.announce.source === 'ai' ? 'ai' : ''}`;
}

// 앱 사용자(실제 휴대폰) 위치
async function pollUsers() {
  try {
    const st = await (await fetch('/api/state')).json();
    S.users = st.users || [];
    S.userFX?.set(S.users);
    const uc = $('userCount'); if (uc) uc.textContent = S.users.length;
    if (S.alert && !S.alert.cleared) {
      const safe = S.users.filter((u) => u.status === 'safe').length;
      const ack = S.users.filter((u) => u.ackAlert === S.alert.id).length;
      $('r6').innerHTML = `📲 알림 발송 완료 · 실제 앱 사용자 <b>${S.users.length}</b>명(확인 ${ack}, 대피 완료 ${safe})${S.evac ? ` · 가상 직원 ${S.walkers.arrived}/${S.evac.total}명 대피` : ''}`;
    }
  } catch { /* 무시 */ }
}

// ---------------- 음성·경보음 ----------------
function speak(text, lang) {
  if (!('speechSynthesis' in window) || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = SPEECH_LANG[lang] || 'ko-KR';
  const v = speechSynthesis.getVoices().find((x) => x.lang?.startsWith(u.lang.slice(0, 2)));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}
let audio = null, sirenOsc = null, sirenWanted = false;
function sirenUpdate() {
  const on = sirenWanted && S.alert && !S.alert.cleared;
  if (on && !sirenOsc) {
    audio = audio || new AudioContext();
    sirenOsc = audio.createOscillator();
    const gain = audio.createGain();
    sirenOsc.type = 'square'; gain.gain.value = 0.05;
    const lfo = audio.createOscillator(); const lg = audio.createGain();
    lfo.frequency.value = 1.4; lg.gain.value = 260; lfo.connect(lg); lg.connect(sirenOsc.frequency);
    sirenOsc.frequency.value = 880;
    sirenOsc.connect(gain).connect(audio.destination);
    sirenOsc.start(); lfo.start(); sirenOsc.lfo = lfo;
  } else if (!on && sirenOsc) { sirenOsc.stop(); sirenOsc.lfo.stop(); sirenOsc = null; }
}

// ---------------- 카메라 ----------------
const W0 = () => S.layout.width, D0 = () => S.layout.depth;
function flyToPoint(x, z, dist = 18) {
  viewer.setFollow(null);
  const wx = x - W0() / 2, wz = z - D0() / 2;
  viewer.flyTo([wx + dist * 0.55, dist * 0.85, wz + dist * 0.9], [wx, 0, wz]);
}
function view(kind) {
  const M = Math.max(W0(), D0());
  if (kind === 'overview') { viewer.setFollow(null); viewer.flyTo([W0() * 0.42, M * 0.78, D0() * 1.25], [0, 0, 2]); }
  if (kind === 'top') { viewer.setFollow(null); viewer.flyTo([0, M * 1.25, 0.01], [0, 0, 0]); }
  if (kind === 'follow' || kind === 'first') {
    let w = S.walkers.list.find((x) => !x.done && x.delay <= 0) || S.walkers.list[0];
    if (!w) { walkRoute(); w = S.walkers.list[0]; }
    if (w) viewer.setFollow(w, kind === 'first' ? 'first' : 'third');
  }
}

// ---------------- 가상 직원 대피 ----------------
function walkRoute() {
  if (!S.route?.ok) { toast('먼저 출발 위치를 고르세요'); return; }
  S.walkers.clear();
  const asm = assemblyFor(S.layout, S.route.exit);
  S.walkers.add([...S.route.points, ...outdoorPath(S.layout, S.route.exit, asm).slice(1)], { speed: 1.5, color: '#3fa9ff' });
  viewer.setFollow(S.walkers.list[0], 'third');
}
function evacPath(x, z) {
  const r = findRoute(S.grid, S.layout, S.field, x, z);
  if (!r.ok) return null;
  const asm = assemblyFor(S.layout, r.exit);
  const j = () => (Math.random() - 0.5) * 3;
  const out = outdoorPath(S.layout, r.exit, asm).slice(1);
  out[out.length - 1] = [asm.x + j(), asm.z + j()]; // 집결지에서 한 점에 겹치지 않게
  return [[x, z], ...r.points.slice(1), ...out];
}
function startEvac() {
  stopEvac();
  S.walkers.clear();
  const spots = S.layout.qr.map((q) => [q.x, q.z]);
  for (const zn of S.layout.zones) for (let k = 0; k < 2; k++) spots.push([zn.x + zn.w * (0.25 + Math.random() * 0.5), zn.z + zn.d * (0.25 + Math.random() * 0.5)]);
  const colors = ['#ff7a1a', '#ffd21a', '#ff7a1a', '#9be15d'];
  let n = 0;
  for (const [x, z] of spots) {
    if (S.fires.some((f) => Math.hypot(f.x - x, f.z - z) < f.r)) continue;
    const p = evacPath(x, z);
    if (!p) continue;
    S.walkers.add(p, { speed: 1.25, delay: 1 + Math.random() * 2, color: colors[n % colors.length] });
    n++;
  }
  S.evac = { t: 0, total: n, done: false };
  $('evacHud').hidden = false; $('evacHud').classList.remove('done');
  $('btnEvac').classList.add('on');
}
function stopEvac() { S.evac = null; $('evacHud').hidden = true; $('btnEvac')?.classList.remove('on'); }
function rerouteWalkers() {
  for (const w of S.walkers.list) {
    if (w.done) continue;
    const p = w.mesh.position;
    if (p.x < 0 || p.z < 0 || p.x > W0() || p.z > D0()) continue;
    const np = evacPath(p.x, p.z);
    if (!np) continue;
    w.path = np; w.s = 0; w.lens = []; w.total = 0;
    for (let i = 1; i < np.length; i++) { const l = Math.hypot(np[i][0] - np[i - 1][0], np[i][1] - np[i - 1][1]); w.lens.push(l); w.total += l; }
  }
}

// ---------------- 가상 화재·초기화 ----------------
function addTrueFire(x, z, r = 1.6, cause = '') {
  if (x < 0 || z < 0 || x > W0() || z > D0()) { toast('건물 안을 클릭하세요'); return; }
  // drift: 실제(시뮬레이션) 연기 입자가 통풍 쪽으로 끌려가는 방향
  S.trueFires.push({ x, z, r, age: 0, cause, zone: zoneAt(S.layout, x, z), drift: draftNear(S.smokeGrid, x, z) });
  S.fireFX.setFires(S.trueFires);
  S.spread = S.spread || { rate: 0.05, max: 5.5 };
  toast(`🔥 ${zoneAt(S.layout, x, z)}에 가상 화재 — 감지기가 감지할 때까지 기다리세요`, 4000);
}
function removeFireNear(x, z) {
  let best = -1, bd = 8;
  S.trueFires.forEach((f, k) => { const d = Math.hypot(f.x - x, f.z - z) - f.r; if (d < bd) { bd = d; best = k; } });
  if (best < 0) { toast('가까운 곳에 불이 없습니다'); return; }
  S.trueFires.splice(best, 1);
  S.fireFX.setFires(S.trueFires);
  toast('🧯 불을 껐습니다 — 감지기가 정상으로 돌아오면 경보가 풀립니다');
}
function resetIncident() {
  S.trueFires = []; S.fires = []; S.faults = []; S.spread = null; S.alert = null; S.verdict = null; S.drill = null; S.announce = null;
  stopEvac(); S.walkers?.clear(); S.fireFX?.setFires([]); S.pointFX?.set([]); S.smoke = null; S.smokeFX?.set(null);
  if ($('smokeCard')) $('smokeCard').hidden = true;
  S.factory?.setAlarm(false); viewer.setAlarm(false); sirenUpdate();
  $('alertBanner').hidden = true; $('announce').hidden = true; $('checks').innerHTML = '';
  lastSig = ''; detectPending = false;
  if (S.factory) setFireChip();
  stepState(5, null, '천장 감지기를 1초마다 읽습니다.');
  stepState(6, null, '화재로 판단되면 직원 앱에 알리고 대피를 안내합니다.');
}
const CHECKS = ['직원 앱에 화재 알림 발송', '가상 직원 대피 시작(위치별 경로)', 'AI 안내 방송(4개 언어)', '전원 집결지 도착'];
function prepareChecks() { $('checks').innerHTML = CHECKS.map((x) => `<li>${x}</li>`).join(''); }
function checkItem(k) { const li = $('checks').children[k]; if (li) li.classList.add('ok'); }

// ---------------- ① AI 도면 인식 ----------------
async function recognizePlan(dataUrl, fallbackLayout, label) {
  stepState(1, 'run', `${esc(label)} — AI가 도면을 읽는 중…`);
  $('planThumb').src = dataUrl; $('planThumb').hidden = false;
  busy('AI가 도면에서 벽·설비·비상구를 찾는 중…');
  const out = await callAI('floorplan', { hint: '공장 1층 평면도. 단위 m.' }, null, { image: dataUrl, timeoutMs: 100000 });
  busy(null);
  if (out.source === 'ai') {
    const v = validateLayout(out.data);
    if (v.ok) {
      stepState(1, 'done', `${srcTag(out)} 도면 인식 완료: 벽 ${v.layout.walls.length} · 설비 ${v.layout.objects.length} · 비상구 ${v.layout.exits.length}${v.warnings.length ? `<br>⚠ ${esc(v.warnings.slice(0, 2).join(' / '))}` : ''}${out.data.notes ? `<br>메모: ${esc(String(out.data.notes).slice(0, 120))}` : ''}`);
      await loadLayout(v.layout, { source: 'AI가 도면에서 읽음', fly: true });
      return true;
    }
    stepState(1, 'warn', `AI 결과를 쓸 수 없음(${esc(v.errors.join(', '))}) → ${fallbackLayout ? '예시 배치도 사용' : '지금 배치도 유지'}`);
  } else {
    stepState(1, 'warn', `${srcTag(out)} AI 도면 인식 불가(${esc(reasonKo(out.reason))}) → ${fallbackLayout ? '예시 배치도 사용' : '지금 배치도 유지'}`);
  }
  if (fallbackLayout) await loadLayout(fallbackLayout, { source: '예비: 내장 예시 배치도', fly: true });
  return false;
}
$('btnSample').onclick = async () => {
  const lay = defaultLayout();
  await recognizePlan(await shrinkImage(drawPlan(lay)), lay, '샘플 도면');
};
$('fileMap').onchange = async (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  try { await recognizePlan(await shrinkImage(f), null, f.name); } catch (err) { toast(err.message); }
  e.target.value = '';
};

// ---------------- ④ AI 안전 점검 ----------------
async function runInspect() {
  stepState(4, 'run', '통로·비상구·소화기 거리를 계산하는 중…');
  await sleep(30);
  const m = inspectMetrics(S.grid, S.layout);
  S.metrics = m;
  stepState(4, 'run', `계산 완료(가장 먼 곳 ${m.maxWalkToExitM}m) → AI가 보고서를 쓰는 중…`);
  const out = await callAI('inspect', { metrics: m }, () => ruleInspect(m));
  const rep = out.data;
  $('grade').textContent = rep.grade; $('grade').className = `grade ${rep.grade}`;
  stepState(4, rep.grade === 'A' || rep.grade === 'B' ? 'done' : 'warn', `${srcTag(out)} ${esc(rep.summary)}<br><small>${esc(rep.note)}</small>`);
  $('issues').innerHTML = '';
  for (const is of rep.issues) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="lv ${esc(is.level)}">[${esc(is.level)}]</span><b>${esc(is.title)}</b> — ${esc(is.detail)}<span class="act">→ ${esc(is.action)}</span>`;
    li.onclick = () => focusIssue(is);
    $('issues').append(li);
  }
}
$('grade').parentElement.parentElement.addEventListener('dblclick', runInspect);
function focusIssue(is) {
  const text = `${is.title} ${is.detail}`;
  const e = S.layout.exits.find((x) => text.includes(x.id) || text.includes(x.name));
  if (e) { flyToPoint(e.x, e.z, 14); return; }
  const zn = S.layout.zones.find((z) => text.includes(z.name));
  if (zn) { flyToPoint(zn.x + zn.w / 2, zn.z + zn.d / 2, 22); return; }
  if (S.metrics?.maxWalkAt) flyToPoint(S.metrics.maxWalkAt.x, S.metrics.maxWalkAt.z, 18);
}

// ---------------- 가상 화재 시나리오(AI가 발화 지점 선택) ----------------
const CAUSE = { press: '유압유 누유·과열', cnc: '절삭유 미스트 발화', drums: '인화성 물질 누출', tank: '용제 증기 착화', robot: '용접 불티', forklift: '배터리 과열', rack: '전선 합선', pallet: '부주의(담배꽁초)', workbench: '그라인더 불티', conveyor: '모터 과열', cabinet: '전기 합선' };
async function runDrill() {
  resetIncident();
  prepareChecks();
  stepState(5, 'run', 'AI가 불이 날 만한 설비를 골라 시나리오를 만드는 중…');
  const candidates = S.layout.objects.map((o, k) => ({ id: `O${k}`, name: o.name, type: o.type, zone: zoneAt(S.layout, o.x, o.z), cause: CAUSE[o.type] })).filter((c) => CAUSE[c.type]);
  const input = { building: S.layout.name, candidates: candidates.slice(0, 60) };
  const out = await callAI('drill', input, () => ruleDrill(input));
  const d = out.data;
  const c = candidates.find((x) => x.id === d.fireId) || candidates[0];
  const ob = S.layout.objects[Number(c.id.slice(1))];
  S.drill = { ...d, source: out.source, object: ob.name };
  postState({ drill: S.drill });
  stepState(5, 'run', `${srcTag(out)} <b>${esc(d.title)}</b><br>${esc(d.briefing)}<br><small>지금부터 감지기가 반응할 때까지 기다립니다…</small>`);
  flyToPoint(ob.x, ob.z, 22);
  await sleep(1200);
  // 설비 옆 통로 쪽에서 발화
  S.spread = { rate: { slow: 0.03, normal: 0.06, fast: 0.1 }[d.spread] || 0.06, max: 6 };
  addTrueFire(ob.x, Math.min(S.layout.depth - 0.5, ob.z + ob.d / 2 + 0.3), 1.4, d.cause);
}

// ---------------- AI 자동 운영 ----------------
let autoRunning = false;
$('btnAuto').onclick = async () => {
  if (autoRunning) return;
  autoRunning = true;
  $('btnAuto').disabled = true; $('btnAuto').textContent = '⏳ AI 자동 운영 중…';
  try {
    const lay = defaultLayout();
    await recognizePlan(await shrinkImage(drawPlan(lay)), lay, '샘플 도면');
    await sleep(600);
    toast('③ 천장 감지기와 QR 안내판이 자동으로 배치되었습니다');
    view('top');
    S.showAll = true; $('btnAllRoutes').classList.add('on'); recompute();
    await sleep(2500);
    S.showAll = false; $('btnAllRoutes').classList.remove('on'); recompute();
    await runInspect();
    await sleep(1500);
    view('overview');
    await sleep(1000);
    await runDrill();
  } finally {
    autoRunning = false;
    $('btnAuto').disabled = false; $('btnAuto').textContent = '▶ AI 자동 운영 다시 시작';
  }
};
$('btnDrill').onclick = () => runDrill();
$('btnFault').onclick = () => {
  resetIncident();
  const s = S.layout.sensors[Math.floor(S.layout.sensors.length / 2)];
  S.faults = [{ id: s.id, smoke: 14 }];
  flyToPoint(s.x, s.z, 18);
  toast(`🔧 ${s.id}(${s.zone}) 감지기에 수증기·먼지가 들어간 상황 — AI가 어떻게 판단할까요?`, 5000);
  setTimeout(() => { S.faults = []; }, 15000);
};
$('btnReset').onclick = () => { resetIncident(); postState({ fires: [], alert: null, announce: null, drill: null }); view('overview'); };

// ---------------- 버튼·클릭 ----------------
$('btnAllRoutes').onclick = () => { S.showAll = !S.showAll; $('btnAllRoutes').classList.toggle('on', S.showAll); recompute(); if (S.showAll) view('top'); };
$('btnPrint').onclick = () => window.open('print.html', '_blank');
$('btnSpeak').onclick = () => {
  const items = [...document.querySelectorAll('#steps li span:last-child')].map((s) => s.textContent);
  speak([$('routeTitle').textContent, ...items, $('caution').hidden ? '' : $('caution').textContent.replace('⚠', '')].join('. '), S.lang);
};
$('btnAnnounce').onclick = () => S.announce && speak(S.announce[S.lang], S.lang);
$('btnWalk').onclick = () => walkRoute();
function showQR(url, label, note) {
  const c = qrCanvas(url, 8, label);
  $('modalBody').innerHTML = '<h3 style="margin:0 0 10px">휴대폰 카메라로 찍으세요</h3>';
  $('modalBody').append(c);
  $('modalBody').insertAdjacentHTML('beforeend', `<p><code>${esc(url)}</code></p><p style="font-size:12px;color:#555">${esc(note)}</p>`);
  $('modal').hidden = false;
}
$('btnPhone').onclick = () => {
  const id = S.start?.qr || S.layout.qr[0].id;
  showQR(`${S.base}/phone.html?loc=${id}`, `${id} 대피 안내`, '휴대폰과 이 컴퓨터가 같은 와이파이에 있어야 열립니다.');
};
$('btnApp').onclick = () => showQR(`${S.base}/phone.html`, '직원 안전 앱', '여러 대가 동시에 접속할 수 있습니다. 화재가 감지되면 모든 휴대폰에 알림이 갑니다.');
$('modalClose').onclick = () => { $('modal').hidden = true; };
$('btnEvac').onclick = () => { if (S.evac) { stopEvac(); S.walkers.clear(); viewer.setFollow(null); } else startEvac(); };
$('btnCut').onclick = () => { S.cutaway = !S.cutaway; $('btnCut').classList.toggle('on', S.cutaway); };
// 패널 접기/펴기 — 좁은 화면에서는 왼쪽(AI 단계)을 접은 채로 시작
function setFold(id, folded) {
  const p = $(id), b = p.querySelector('.fold');
  p.classList.toggle('folded', folded);
  b.textContent = folded ? `${b.dataset.label} ▸` : '—';
}
document.querySelectorAll('.fold').forEach((b) => { b.onclick = () => setFold(b.dataset.fold, !$(b.dataset.fold).classList.contains('folded')); });
if (window.innerWidth < 1100) setFold('pipeline', true);
$('btnSmoke').onclick =() => { S.showSmoke = !S.showSmoke; $('btnSmoke').classList.toggle('on', S.showSmoke); S.smokeFX?.setVisible(S.showSmoke); };
$('btnSiren').onclick = () => { sirenWanted = !sirenWanted; $('btnSiren').classList.toggle('on', sirenWanted); sirenUpdate(); };
document.querySelectorAll('[data-mode]').forEach((b) => {
  b.onclick = () => { S.mode = b.dataset.mode; document.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('on', x === b)); };
});
document.querySelectorAll('[data-view]').forEach((b) => { b.onclick = () => view(b.dataset.view); });

let down = null;
const cv = viewer.renderer.domElement;
cv.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
cv.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  down = null;
  if (viewer.following) viewer.setFollow(null);
  if (S.mode === 'select') {
    const hit = viewer.pick(e.clientX, e.clientY, S.factory.qrBoards.map((q) => q.group));
    if (hit?.object?.userData?.qrId) { selectQR(hit.object.userData.qrId); return; }
  }
  const p = viewer.floorAt(e.clientX, e.clientY);
  if (!p) return;
  const x = p.x + W0() / 2, z = p.z + D0() / 2;
  if (S.mode === 'fire') { if (!$('checks').children.length) prepareChecks(); addTrueFire(x, z, 1.8); }
  else if (S.mode === 'water') removeFireNear(x, z);
  else if (x >= 0 && z >= 0 && x <= W0() && z <= D0()) {
    S.start = { x, z, qr: null, label: `직접 고른 위치 · ${zoneAt(S.layout, x, z)}` };
    for (const qb of S.factory.qrBoards) qb.highlight = false;
    setStartPick(null);
    recompute();
  }
});

// ---------------- 매 프레임 ----------------
viewer.onFrame((dt, t) => {
  if (!S.factory) return;
  S.factory.update(dt, t);
  S.factory.fadeTowards(viewer.camera, S.cutaway);
  S.fireFX.update(dt, t);
  S.routeFX.update(dt, t);
  S.sensorFX.update(dt, t);
  S.pointFX.update(dt, t);
  S.userFX.update(dt);
  S.smokeFX.update(dt, t);
  S.walkers.update(dt);
  if (S.evac) {
    if (!S.evac.done) S.evac.t += dt;
    const n = S.walkers.arrived;
    $('evacCount').textContent = `${n}/${S.evac.total}`;
    const sec = Math.floor(S.evac.t);
    $('evacTime').textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    if (!S.evac.done && n >= S.evac.total && S.evac.total > 0) {
      S.evac.done = true;
      $('evacHud').classList.add('done');
      toast(`✅ 가상 직원 ${S.evac.total}명 전원 집결지 도착 — ${sec}초 (보행 속도 가정 1.1~1.4 m/s)`, 6000);
      checkItem(3);
      stepState(6, 'done');
    }
  }
});

async function postState(patch) {
  if (!S.server) return; // 서버 없음(웹 링크) — 휴대폰 공유만 안 됨
  try { await fetch('/api/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) }); } catch { /* 휴대폰 공유만 안 됨 */ }
}

window.__app = { S, viewer, THREE };
init();
