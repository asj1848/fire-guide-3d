// 주제 B · 건물별 소화기 위치·교체일 지도
// 층 배치도·소화기 대장은 site.js(현장 대장, 예시 데이터)를 쓴다. 교체일은 오늘 기준으로 만들어 언제 열어도 임박 항목이 보인다.
// 구역 QR(extmap.html?zone=Z1-03)로 들어오면 그 층·구역을 바로 보여 주고, 주제 A 점검에서 '이상'으로 찍힌 소화기는 ⚠ 표시한다.
import { FLOORS, EXT, ZONES, extInfo, extOverrides, EXT_KEY, LIFE_Y, SOON, WARN, TODAY, iso, addYears, zoneFromURL } from './site.js?v=a4f75908';
import { openIssues } from './checklist.js?v=a4f75908';
import { getMe, mountMeChip } from './me.js?v=a4f75908';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KEY = EXT_KEY;
const ko = (d) => `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
const COLOR = { red: '#dc2626', amber: '#f59e0b', green: '#16a34a' };
const ddayText = (n) => (n < 0 ? `${-n}일 지남` : n === 0 ? '오늘' : n > 365 ? `${(n / 365).toFixed(1)}년 남음` : `D-${n}`);

const override = extOverrides();
const info = (e) => extInfo(e, override);

// 주제 A 점검에서 '이상'으로 기록된 소화기(조치 전) → { '1F-03': [{item, a, rec}] }
const ISSUES = {};
for (const x of openIssues()) {
  if (x.item.gk !== 'ext') continue;
  const units = x.a.units?.length ? x.a.units : (ZONES.find((z) => z.id === x.rec.zoneId)?.ext || []);
  for (const u of units) (ISSUES[u] ||= []).push(x);
}

// ---- 상태
const S = { floor: 0, filter: 'all', sel: null, zone: zoneFromURL() };
$('floors').innerHTML = FLOORS.map((f, i) => `<button data-floor="${i}">${f.label}</button>`).join('');
if (S.zone) {
  const z = S.zone;
  $('zoneBand').hidden = false;
  $('zoneBand').innerHTML = `<span class="qr">QR ${z.id}</span><span class="zn">📍 ${esc(z.name)}</span>
    <span>${esc(z.floorLabel)} · 이 구역 소화기 <b>${z.ext.length}</b>대</span><span id="meChip"></span>
    <a class="muted" href="zone.html?z=${z.id}">구역 화면</a> <a class="muted" href="extmap.html">전체 보기</a>`;
  mountMeChip($('meChip'));
}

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
  const zf = S.zone && FLOORS[S.zone.floor] === L ? S.zone : null;
  const focus = zf ? `<rect x="${zf.x}" y="${zf.z}" width="${zf.w}" height="${zf.d}" fill="rgba(194,65,12,.08)" stroke="#c2410c" stroke-width=".35" stroke-dasharray="1 .6"/>` : '';
  const exits = L.exits.map((e) => `<g><rect x="${e.x - 1}" y="${e.z - 0.8}" width="2" height="1.6" rx=".2" fill="#16a34a"/><text x="${e.x}" y="${e.z + 0.05}" font-size=".8" fill="#fff" text-anchor="middle" dominant-baseline="middle" font-weight="900">${esc(e.id)}</text></g>`).join('');
  const dots = items.filter(({ i }) => S.filter === 'all' || i.n <= SOON).map(({ e, i }) => {
    const c = COLOR[i.lv], sel = S.sel === e.id;
    return `<g class="ext" data-ext="${e.id}">
      ${i.lv === 'red' ? `<circle class="pulse" cx="${e.x}" cy="${e.z}" r="1.1" fill="${c}" opacity=".45"/>` : ''}
      ${sel ? `<circle cx="${e.x}" cy="${e.z}" r="1.6" fill="none" stroke="#1d4ed8" stroke-width=".3"/>` : ''}
      <circle cx="${e.x}" cy="${e.z}" r="1.6" fill="transparent"/>
      <circle class="dot" cx="${e.x}" cy="${e.z}" r=".8" fill="${c}" stroke="#fff" stroke-width=".25"/>
      ${ISSUES[e.id] ? `<g><circle cx="${e.x + 0.85}" cy="${e.z - 0.85}" r=".62" fill="#7c3aed" stroke="#fff" stroke-width=".15"/><text x="${e.x + 0.85}" y="${e.z - 0.82}" font-size=".8" fill="#fff" text-anchor="middle" dominant-baseline="middle" font-weight="900">!</text></g>` : ''}
      ${i.lv === 'red' || sel ?`<text x="${e.x}" y="${e.z - 1.5}" font-size="${fs * 0.85}" text-anchor="middle" font-weight="900" fill="${sel ? '#1d4ed8' : c}" stroke="#fff" stroke-width=".35" paint-order="stroke">${e.id}</text>` : ''}
    </g>`;
  }).join('');
  const svg = $('map');
  svg.setAttribute('viewBox', `${-pad} ${-pad} ${W + pad * 2} ${D + pad * 2}`);
  svg.innerHTML = `<rect x="0" y="0" width="${W}" height="${D}" fill="#fff"/>${zones}${focus}${objs}${labels}${walls}${exits}${dots}`;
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
    ${(ISSUES[e.id] || []).map((x) => `<p class="warn-box" style="margin:0 0 10px;background:#f3ecff;border-color:#d7c4fb;color:#4c1d95">⚠ <b>점검에서 이상 발견</b>${x.a.memo ? `: ${esc(x.a.memo)}` : ''}<br><span class="muted">항목 "${esc(x.item.t)}" · ${esc(x.rec.date)} · ${esc(x.rec.who || '')} · <a href="check.html?zone=${x.rec.zoneId}">점검 기록 보기</a></span></p>`).join('')}
    ${i.replaced
      ? `<div class="row"><span class="tag green">✓ 새 소화기로 교체됨</span>${override[e.id]?.by ? `<span class="muted">${esc(override[e.id].by)}</span>` : ''}<button class="btn small" data-undo="${e.id}">되돌리기</button></div>`
      : `<button class="btn ${i.lv === 'red' ? 'primary' : ''} block" data-replace="${e.id}">🔄 교체 완료로 기록</button>`}`;
}

function renderList(all) {
  const row = ({ e, i }) => `
    <div class="li ${S.sel === e.id ? 'on' : ''}" data-ext="${e.id}">
      <i style="background:${COLOR[i.lv]}"></i>
      <div><div class="nm">${e.id} · ${esc(e.zone)}${ISSUES[e.id] ? ' <span class="tag" style="background:#f3ecff;color:#6d28d9">⚠ 점검 이상</span>' : ''}</div><div class="sub2">${esc(e.type)} · 교체 ${ko(i.due)}</div></div>
      <span class="dday ${i.lv}" style="font-size:13px">${ddayText(i.n)}</span>
    </div>`;
  const mine = S.zone ? all.filter((x) => x.e.zoneId === S.zone.id).sort((a, b) => a.i.n - b.i.n) : [];
  const list = all.filter((x) => (x.i.n <= WARN || ISSUES[x.e.id]) && !mine.includes(x)).sort((a, b) => a.i.n - b.i.n);
  $('soonList').innerHTML = (S.zone ? `<div class="muted" style="padding:2px 8px 4px;font-weight:800">📍 ${esc(S.zone.name)} (${mine.length}대)</div>${mine.length ? mine.map(row).join('') : '<div class="empty" style="padding:8px">이 구역에는 소화기가 없습니다</div>'}<div class="muted" style="padding:10px 8px 4px;font-weight:800">건물 전체 · 교체 임박·점검 이상</div>` : '')
    + (list.length ? list.map(row).join('') : '<div class="empty">90일 안에 교체할 소화기가 없습니다 👍</div>');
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
    const me = getMe();
    override[t.dataset.replace] = { made: iso(TODAY), by: me ? `${me.name} 기록` : '' };
    store(); toast(`${t.dataset.replace} 교체 완료 — 다음 교체는 ${ko(addYears(TODAY, LIFE_Y))}`); render();
  } else if (t.dataset.undo) { delete override[t.dataset.undo]; store(); render(); }
});
function store() { try { localStorage.setItem(KEY, JSON.stringify(override)); } catch { /* 저장 못 해도 화면은 동작 */ } }
function toast(msg) {
  const el = $('toast'); el.textContent = msg; el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2600);
}

// 처음에는 가장 급한 소화기를 골라 둔다(구역 QR이면 그 구역 안에서)
const pool = S.zone && S.zone.ext.length ? EXT.filter((e) => e.zoneId === S.zone.id) : EXT;
S.sel = pool.map((e) => ({ e, n: info(e).n })).sort((a, b) => a.n - b.n)[0].e.id;
S.floor = S.zone ? S.zone.floor : EXT.find((e) => e.id === S.sel).floor;
render();
