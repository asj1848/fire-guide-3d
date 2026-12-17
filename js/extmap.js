// 주제 B · 건물별 소화기 위치·교체일 지도
// 1층 배치도는 주제 C(3D 관제)와 같은 가상 공장(layout.js)을 쓰고, 2층은 여기서 만든 예시 층이다.
// 소화기 정보는 모두 "예시 데이터"이며, 교체일은 오늘 날짜를 기준으로 만들어 언제 열어도 임박 항목이 보이게 했다.
import { defaultLayout, zoneAt } from './layout.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SOON = 30, WARN = 90, LIFE_Y = 10; // 30일 안 = 빨강, 90일 안 = 주황, 분말 소화기 내용연수 10년
const KEY = 'fg.ext.v1';

// ---- 날짜
const DAY = 86400000;
const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const TODAY = midnight(new Date());
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addYears = (d, n) => new Date(d.getFullYear() + n, d.getMonth(), d.getDate());
const ko = (d) => `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
const dleft = (due) => Math.round((midnight(due) - TODAY) / DAY);
const level = (n) => (n <= SOON ? 'red' : n <= WARN ? 'amber' : 'green');
const COLOR = { red: '#dc2626', amber: '#f59e0b', green: '#16a34a' };
const ddayText = (n) => (n < 0 ? `${-n}일 지남` : n === 0 ? '오늘' : n > 365 ? `${(n / 365).toFixed(1)}년 남음` : `D-${n}`);

// ---- 층 배치도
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
  exits: [{ id: 'S1', name: '계단실', x: 29, z: 13.5 }, { id: 'S2', name: '서쪽 비상계단', x: 0, z: 8 }],
};
const FLOORS = [F1, F2];

// ---- 소화기(예시 데이터): [x, z, 교체까지 남은 일수, 종류]
const P33 = '분말 ABC 3.3kg', P20 = '분말 ABC 20kg(대형)', CO2 = '이산화탄소 4.6kg';
const left1 = [-12, 9, 23, 58, 130, 260, 410, 700, 1100, 1500, 2100, 2600, 3000, 3300, 17, 80];
const RAW = [
  ...F1.safety.filter((s) => s.type === 'extinguisher').map((s, k) => [0, s.x, s.z, left1[k % left1.length], null]),
  ...[[7, 6.3, 5], [20, 6.3, 300], [30, 6.3, 75], [37, 5.8, 1900, CO2], [5, 9.7, 28], [38.5, 8, 900]].map(([x, z, n, t]) => [1, x, z, n, t || P33]),
];
let override = {};
try { override = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { override = {}; }

const EXT = RAW.map(([f, x, z, n, type], k) => {
  const fl = FLOORS[f];
  const no = RAW.slice(0, k).filter((r) => r[0] === f).length + 1;
  const id = `${f + 1}F-${String(no).padStart(2, '0')}`;
  const zone = f === 0 ? zoneAt(F1, x, z) : (F2.zones.find((zn) => x >= zn.x && x <= zn.x + zn.w && z >= zn.z && z <= zn.z + zn.d)?.name || '2층');
  const t = type || (zone === '위험물 저장소' ? P20 : P33);
  const due0 = addDays(TODAY, n);
  const made0 = addYears(due0, -LIFE_Y);
  return { id, floor: f, x, z, zone, type: t, made0, installed0: addDays(made0, 45 + (k * 37) % 120), checked: addDays(TODAY, -((k * 11) % 40) - 3), fl };
});
function info(e) {
  const o = override[e.id];
  const made = o ? parse(o.made) : e.made0;
  const installed = o ? parse(o.made) : e.installed0;
  const due = addYears(made, LIFE_Y);
  const n = dleft(due);
  return { made, installed, due, n, lv: level(n), replaced: !!o };
}

// ---- 상태
const S = { floor: 0, filter: 'all', sel: null };
$('floors').innerHTML = FLOORS.map((f, i) => `<button data-floor="${i}">${f.label}</button>`).join('');

function render() {
  document.querySelectorAll('[data-floor]').forEach((b) => b.classList.toggle('on', +b.dataset.floor === S.floor));
  document.querySelectorAll('[data-f]').forEach((b) => b.classList.toggle('on', b.dataset.f === S.filter));
  const all = EXT.map((e) => ({ e, i: info(e) }));
  const soon = all.filter((x) => x.i.n <= SOON), over = all.filter((x) => x.i.n < 0);
  $('stat').innerHTML = `<span class="s">전체<b>${all.length}</b></span><span class="s red">30일 안 교체<b>${soon.length}</b></span><span class="s red">기한 지남<b>${over.length}</b></span>`;
  drawMap(FLOORS[S.floor], all.filter((x) => x.e.floor === S.floor));
  renderDetail();
  renderList(all);
}

function drawMap(L, items) {
  const pad = 2, W = L.width, D = L.depth;
  const fs = Math.max(0.9, Math.min(1.3, W / 50));
  const zones = L.zones.map((z, k) => `<rect x="${z.x}" y="${z.z}" width="${z.w}" height="${z.d}" fill="${k % 2 ? '#f4f6fa' : '#eef2f7'}"/>`).join('');
  // 구역 이름은 설비 위에(가려지지 않게) — 구역 위쪽에 쓴다
  const labels = L.zones.map((z) => `<text x="${z.x + z.w / 2}" y="${z.z + Math.min(1.4, z.d / 2)}" font-size="${Math.min(fs * 1.05, z.w / Math.max(4, z.name.length) * 1.3)}" fill="#7b8898" text-anchor="middle" dominant-baseline="middle" font-weight="800" stroke="#fff" stroke-width=".3" paint-order="stroke">${esc(z.name)}</text>`).join('');
  const objs = (L.objects || []).filter((o) => o.type !== 'column').map((o) => `<rect x="${o.x - o.w / 2}" y="${o.z - o.d / 2}" width="${o.w}" height="${o.d}" rx=".15" fill="#dbe1e9" stroke="#b9c3cf" stroke-width=".08"/>`).join('');
  const walls = L.walls.map((w) => {
    const outer = (w.z1 === 0 && w.z2 === 0) || (w.z1 === D && w.z2 === D) || (w.x1 === 0 && w.x2 === 0) || (w.x1 === W && w.x2 === W);
    return `<line x1="${w.x1}" y1="${w.z1}" x2="${w.x2}" y2="${w.z2}" stroke="#2b3647" stroke-width="${outer ? 0.45 : 0.25}" stroke-linecap="square"/>`;
  }).join('');
  const exits = L.exits.map((e) => `<g><rect x="${e.x - 1}" y="${e.z - 0.8}" width="2" height="1.6" rx=".2" fill="#16a34a"/><text x="${e.x}" y="${e.z + 0.05}" font-size=".8" fill="#fff" text-anchor="middle" dominant-baseline="middle" font-weight="900">${esc(e.id)}</text></g>`).join('');
  const dots = items.filter(({ i }) => S.filter === 'all' || i.n <= SOON).map(({ e, i }) => {
    const c = COLOR[i.lv], sel = S.sel === e.id;
    return `<g class="ext" data-ext="${e.id}">
      ${i.lv === 'red' ? `<circle class="pulse" cx="${e.x}" cy="${e.z}" r="1.1" fill="${c}" opacity=".45"/>` : ''}
      ${sel ? `<circle cx="${e.x}" cy="${e.z}" r="1.6" fill="none" stroke="#1d4ed8" stroke-width=".3"/>` : ''}
      <circle cx="${e.x}" cy="${e.z}" r="1.6" fill="transparent"/>
      <circle class="dot" cx="${e.x}" cy="${e.z}" r=".8" fill="${c}" stroke="#fff" stroke-width=".25"/>
      ${i.lv === 'red' || sel ? `<text x="${e.x}" y="${e.z - 1.5}" font-size="${fs * 0.85}" text-anchor="middle" font-weight="900" fill="${sel ? '#1d4ed8' : c}" stroke="#fff" stroke-width=".35" paint-order="stroke">${e.id}</text>` : ''}
    </g>`;
  }).join('');
  const svg = $('map');
  svg.setAttribute('viewBox', `${-pad} ${-pad} ${W + pad * 2} ${D + pad * 2}`);
  svg.innerHTML = `<rect x="0" y="0" width="${W}" height="${D}" fill="#fff"/>${zones}${objs}${labels}${walls}${exits}${dots}`;
}

function renderDetail() {
  const e = EXT.find((x) => x.id === S.sel);
  if (!e) { $('detail').innerHTML = '<h2>🧯 소화기 정보</h2><p class="muted">지도에서 점을 누르세요.</p>'; return; }
  const i = info(e);
  $('detail').innerHTML = `
    <h2>🧯 ${e.id} <span class="muted" style="font-weight:600">${esc(FLOORS[e.floor].label)}</span></h2>
    <span class="dday ${i.lv}">${ddayText(i.n)}</span> <span class="muted">교체 예정 ${ko(i.due)}</span>
    <dl>
      <dt>위치</dt><dd>${esc(e.zone)}</dd>
      <dt>종류</dt><dd>${esc(e.type)}</dd>
      <dt>제조일</dt><dd>${ko(i.made)}</dd>
      <dt>설치일</dt><dd>${ko(i.installed)}</dd>
      <dt>교체 예정일</dt><dd>${ko(i.due)} <span class="muted">(제조 후 ${LIFE_Y}년)</span></dd>
      <dt>마지막 점검</dt><dd>${ko(e.checked)}</dd>
    </dl>
    ${i.replaced
      ? `<div class="row"><span class="tag green">✓ 새 소화기로 교체됨</span><button class="btn small" data-undo="${e.id}">되돌리기</button></div>`
      : `<button class="btn ${i.lv === 'red' ? 'primary' : ''} block" data-replace="${e.id}">🔄 교체 완료로 기록</button>`}`;
}

function renderList(all) {
  const list = all.filter((x) => x.i.n <= WARN).sort((a, b) => a.i.n - b.i.n);
  $('soonList').innerHTML = list.length ? list.map(({ e, i }) => `
    <div class="li ${S.sel === e.id ? 'on' : ''}" data-ext="${e.id}">
      <i style="background:${COLOR[i.lv]}"></i>
      <div><div class="nm">${e.id} · ${esc(e.zone)}</div><div class="sub2">${esc(e.type)} · 교체 ${ko(i.due)}</div></div>
      <span class="dday ${i.lv}" style="font-size:13px">${ddayText(i.n)}</span>
    </div>`).join('') : '<div class="empty">90일 안에 교체할 소화기가 없습니다 👍</div>';
}

function select(id) {
  const e = EXT.find((x) => x.id === id);
  if (!e) return;
  S.sel = id; S.floor = e.floor;
  render();
}
document.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-ext],[data-floor],[data-f],[data-replace],[data-undo]');
  if (!t) return;
  if (t.dataset.ext) select(t.dataset.ext);
  else if (t.dataset.floor) { S.floor = +t.dataset.floor; render(); }
  else if (t.dataset.f) { S.filter = t.dataset.f; render(); }
  else if (t.dataset.replace) {
    override[t.dataset.replace] = { made: iso(TODAY) };
    store(); toast(`${t.dataset.replace} 교체 완료 — 다음 교체는 ${ko(addYears(TODAY, LIFE_Y))}`); render();
  } else if (t.dataset.undo) { delete override[t.dataset.undo]; store(); render(); }
});
function store() { try { localStorage.setItem(KEY, JSON.stringify(override)); } catch { /* 저장 못 해도 화면은 동작 */ } }
function toast(msg) {
  const el = $('toast'); el.textContent = msg; el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2600);
}

// 처음에는 가장 급한 소화기를 골라 둔다
S.sel = EXT.map((e) => ({ e, n: info(e).n })).sort((a, b) => a.n - b.n)[0].e.id;
S.floor = EXT.find((e) => e.id === S.sel).floor;
render();
