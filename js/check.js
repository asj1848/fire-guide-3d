// 주제 A · 소방시설 자체점검 체크리스트
// 구역 QR(check.html?zone=Z1-05)로 들어오면: 구역·건물·점검자·날짜가 자동으로 채워지고,
// 그 구역에 실제로 있는 설비 항목만(대상 소화기 번호·비상구까지) 자동으로 나온다.
// 점검 → 이상 항목 사진·메모 → 날짜별 기록 + 조치 목록 + 구역별 이번 달 점검 현황. 저장은 이 기기에만.
import { GROUPS, ITEMS, ITEM, itemsFor, REC_KEY } from './checklist.js?v=385f9b1a';
import { SITE_NAME, ZONES, zoneById, zoneFromURL, TODAY, iso } from './site.js?v=385f9b1a';
import { getMe, ensureMe, mountMeChip, onMeChange } from './me.js?v=385f9b1a';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KEY_DRAFT = 'fg.check.draft2';

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
function save(k, v) {
  try { localStorage.setItem(k, JSON.stringify(v)); return true; }
  catch { toast('저장 공간이 부족합니다. 오래된 기록이나 사진을 지워 주세요'); return false; }
}
const todayStr = () => iso(TODAY);
const dateKo = (s) => { const [y, m, d] = s.split('-'); return `${y}년 ${+m}월 ${+d}일`; };

const zone = zoneFromURL(); // QR로 들어온 구역(없으면 건물 전체 15개 항목)
const ITEMS_NOW = itemsFor(zone);
const dKey = zone?.id || 'all';
let records = load(REC_KEY, []);
const drafts = load(KEY_DRAFT, {});
let draft = drafts[dKey] || { bld: zone ? `${SITE_NAME} · ${zone.name}` : SITE_NAME, who: '', date: todayStr(), answers: {} };
if (!Object.values(draft.answers).some((a) => a.v)) draft.date = todayStr(); // 시작 안 한 점검은 오늘 날짜로
const saveDraft = () => { drafts[dKey] = draft; save(KEY_DRAFT, drafts); };

// ---------------- 머리 부분: 구역·점검자 자동 ----------------
function renderHead() {
  const me = getMe();
  if (me) draft.who = `${me.team ? `${me.team} ` : ''}${me.name}`;
  if (zone) {
    draft.bld = `${SITE_NAME} · ${zone.name}`;
    $('zoneBand').hidden = false;
    $('zoneBand').innerHTML = `<span class="qr">QR ${zone.id}</span><span class="zn">📍 ${esc(zone.name)}</span>
      <span>${esc(zone.floorLabel)} · ${esc(SITE_NAME)}</span><span id="meChip"></span>
      <span class="muted">📅 ${dateKo(draft.date)}</span><a class="muted" href="zone.html?z=${zone.id}">구역 화면</a>`;
    mountMeChip($('meChip'));
    $('manualFields').hidden = true; $('dateField').hidden = true;
  } else {
    $('zonePick').hidden = false;
    $('zoneSel').innerHTML = '<option value="">건물 전체 (15개 항목)</option>'
      + ZONES.map((z) => `<option value="${z.id}">${esc(z.floorLabel.split(' · ')[0])} · ${esc(z.name)} (${itemsFor(z).length}개)</option>`).join('');
    $('zoneSel').onchange = (e) => { if (e.target.value) location.href = `check.html?zone=${e.target.value}`; };
  }
  $('bld').value = draft.bld; $('who').value = draft.who; $('date').value = draft.date;
}
onMeChange(() => { renderHead(); saveDraft(); });

// ---------------- 점검하기 ----------------
function renderCheck() {
  renderHead();
  $('groups').innerHTML = GROUPS.map((g) => {
    const its = g.items.filter((it) => ITEMS_NOW.some((x) => x.id === it.id));
    if (!its.length) return '';
    return `<div class="grp"><div class="grp-h">${g.ic} ${g.name}</div>${its.map((it) => itemHTML(it.id)).join('')}</div>`;
  }).join('');
  if (zone) {
    const skipped = ITEMS.length - ITEMS_NOW.length;
    if (skipped) $('groups').insertAdjacentHTML('afterbegin', `<p class="note" style="margin:0 0 12px">이 구역에 없는 설비 항목 ${skipped}개는 자동으로 뺐습니다 (설비 대장 기준).</p>`);
  }
  renderProgress();
}
function itemHTML(id) {
  const it = ITEM[id], a = draft.answers[id] || {};
  const n = ITEMS_NOW.findIndex((x) => x.id === id) + 1;
  const units = zone && it.gk === 'ext' ? zone.ext : [];
  return `<div class="item ${a.v === 'bad' ? 'bad' : a.v === 'ok' ? 'ok' : ''}" id="it-${id}">
    <div class="q"><span class="no">${n}</span><div class="txt"><b>${esc(it.t)}</b><small>${esc(it.h)}</small>
      ${zone ? `<br><span class="tgt">🎯 ${esc(it.target(zone))}</span>` : ''}</div></div>
    <div class="tri">
      <button data-id="${id}" data-v="ok" class="${a.v === 'ok' ? 'on' : ''}">✓ 정상</button>
      <button data-id="${id}" data-v="bad" class="${a.v === 'bad' ? 'on' : ''}">✕ 이상</button>
      <button data-id="${id}" data-v="na" class="${a.v === 'na' ? 'on' : ''}">해당 없음</button>
    </div>
    ${a.v === 'bad' ? `<div class="extra">
      ${units.length > 1 ? `<div class="units">어느 소화기? ${units.map((u) => `<button data-unit="${id}|${u}" class="${a.units?.includes(u) ? 'on' : ''}">${u}</button>`).join('')}</div>` : ''}
      <label class="photo ${a.photo ? 'has' : ''}" style="${a.photo ? `background-image:url(${a.photo})` : ''}">📷<br>사진 찍기
        <input type="file" accept="image/*" capture="environment" data-photo="${id}"></label>
      <textarea class="input" data-memo="${id}" placeholder="무엇이 문제인지 적어 주세요 (예: 게이지 빨간 칸)">${esc(a.memo || '')}</textarea>
    </div>` : ''}
  </div>`;
}
function renderProgress() {
  const vals = ITEMS_NOW.map((it) => draft.answers[it.id]).filter((a) => a?.v);
  const done = vals.length, bad = vals.filter((a) => a.v === 'bad').length;
  $('progBar').style.width = `${(done / ITEMS_NOW.length) * 100}%`;
  $('progTxt').textContent = `${done} / ${ITEMS_NOW.length} 확인`;
  $('progBad').innerHTML = bad ? `<span class="tag red">이상 ${bad}건</span>` : done === ITEMS_NOW.length ? '<span class="tag green">모두 확인</span>' : '';
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.v && b.dataset.id) {
    const id = b.dataset.id, a = draft.answers[id] || (draft.answers[id] = {});
    a.v = a.v === b.dataset.v ? undefined : b.dataset.v; // 같은 걸 다시 누르면 취소
    if (a.v === 'bad' && zone && ITEM[id].gk === 'ext' && zone.ext.length === 1) a.units = [...zone.ext]; // 소화기가 1대면 자동 지정
    $(`it-${id}`).outerHTML = itemHTML(id);
    renderProgress(); saveDraft();
  } else if (b.dataset.unit) {
    const [id, u] = b.dataset.unit.split('|');
    const a = draft.answers[id];
    a.units = a.units?.includes(u) ? a.units.filter((x) => x !== u) : [...(a.units || []), u];
    $(`it-${id}`).outerHTML = itemHTML(id); saveDraft();
  } else if (b.dataset.tab) showTab(b.dataset.tab);
  else if (b.dataset.fix) toggleFix(b.dataset.fix);
  else if (b.dataset.del) delRecord(b.dataset.del);
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.memo) { draft.answers[t.dataset.memo].memo = t.value; saveDraft(); }
  else if (t.id === 'bld' || t.id === 'who' || t.id === 'date') { draft[t.id] = t.value; saveDraft(); }
});
document.addEventListener('change', async (e) => {
  const t = e.target;
  if (!t.dataset.photo || !t.files?.[0]) return;
  const id = t.dataset.photo;
  try {
    draft.answers[id].photo = await shrink(t.files[0], 640);
    $(`it-${id}`).outerHTML = itemHTML(id);
    saveDraft();
  } catch { toast('사진을 읽지 못했습니다'); }
});
/** 사진을 줄여서(가로·세로 최대 max px, JPEG) 저장 공간을 아낀다 */
function shrink(file, max) {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      ok(c.toDataURL('image/jpeg', 0.6));
    };
    img.onerror = fail;
    img.src = URL.createObjectURL(file);
  });
}

$('btnSave').onclick = async () => {
  const left = ITEMS_NOW.filter((it) => !draft.answers[it.id]?.v);
  if (left.length) {
    toast(`아직 ${left.length}개 항목이 남았습니다`);
    $(`it-${left[0].id}`).scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  if (zone && !getMe()) await ensureMe({ reason: '점검자를 기록하려면 이름이 필요합니다. 이 휴대폰에서 한 번만 적으면 됩니다.' });
  renderHead();
  const answers = Object.fromEntries(ITEMS_NOW.map((it) => [it.id, draft.answers[it.id]]));
  const rec = {
    id: `R${Date.now()}`, bld: (draft.bld || SITE_NAME).trim(), who: (draft.who || '').trim(), date: draft.date || todayStr(), savedAt: Date.now(),
    zoneId: zone?.id || null, zoneName: zone?.name || null, items: ITEMS_NOW.map((it) => it.id), answers,
  };
  const next = [rec, ...records];
  if (!save(REC_KEY, next)) return;
  records = next;
  draft = { bld: draft.bld, who: draft.who, date: todayStr(), answers: {} };
  saveDraft();
  renderCheck(); renderAll();
  const bad = Object.values(rec.answers).filter((a) => a?.v === 'bad').length;
  toast(bad ? `저장했습니다 · 조치 필요 ${bad}건이 목록에 올라갔어요` : '저장했습니다 · 이상 없음 👍');
  showTab(bad ? 'todo' : 'log');
};

// ---------------- 기록 · 조치 목록 · 구역 현황 ----------------
const sorted = () => [...records].sort((a, b) => (b.date.localeCompare(a.date)) || (b.savedAt - a.savedAt));
function counts(r) {
  const v = Object.values(r.answers).filter(Boolean);
  return { ok: v.filter((a) => a.v === 'ok').length, bad: v.filter((a) => a.v === 'bad').length, na: v.filter((a) => a.v === 'na').length };
}
const recItems = (r) => (r.items || ITEMS.map((x) => x.id)).map((id) => ITEM[id]).filter(Boolean);
function renderZoneStat() {
  const month = todayStr().slice(0, 7);
  const list = zone ? [zone] : ZONES;
  $('zstatTitle').textContent = zone ? `🗓 ${zone.name} 이번 달 점검` : `🗓 이번 달 구역별 점검 현황 (${ZONES.filter((z) => records.some((r) => r.zoneId === z.id && r.date.startsWith(month))).length} / ${ZONES.length} 구역 완료)`;
  $('zstat').innerHTML = list.map((z) => {
    const r = sorted().find((x) => x.zoneId === z.id && x.date.startsWith(month));
    return `<a class="${r ? 'done' : 'todo'}" href="check.html?zone=${z.id}">${esc(z.name)}<small>${r ? `✓ ${+r.date.slice(8)}일 · ${esc(r.who || '')}` : '미점검 → 눌러서 점검'}</small></a>`;
  }).join('');
}
function renderLogs() {
  const list = sorted().filter((r) => !zone || r.zoneId === zone.id);
  $('btnSample').hidden = records.length > 0;
  $('logs').innerHTML = list.length ? list.map((r) => {
    const c = counts(r);
    const bads = recItems(r).filter((it) => r.answers[it.id]?.v === 'bad');
    return `<details class="rec">
      <summary><span class="d">${dateKo(r.date)}</span>${r.zoneName ? `<span class="tag accent">${esc(r.zoneName)}</span>` : ''}<span class="muted">${r.who ? esc(r.who) : esc(r.bld)}</span>
        <span style="margin-left:auto" class="row"><span class="tag green">정상 ${c.ok}</span>${c.bad ? `<span class="tag red">이상 ${c.bad}</span>` : ''}${c.na ? `<span class="tag">해당 없음 ${c.na}</span>` : ''}</span></summary>
      <div class="body">
        ${bads.length ? `<b style="font-size:14px">이상 항목</b><ul style="padding-left:18px;margin:6px 0 10px">${bads.map((it) => {
          const a = r.answers[it.id];
          return `<li>${a.photo ? `<img class="thumb" src="${a.photo}" alt=""> ` : ''}<b>${it.ic} ${esc(it.t)}</b>${a.units?.length ? ` <span class="tag">${a.units.join(', ')}</span>` : ''}${a.memo ? ` — ${esc(a.memo)}` : ''} ${a.fixedAt ? `<span class="tag green">조치 완료 ${dateKo(a.fixedAt)}</span>` : '<span class="tag red">조치 필요</span>'}</li>`;
        }).join('')}</ul>` : '<p class="muted">이상 항목 없음</p>'}
        <p class="muted" style="margin:0 0 8px">점검 항목 ${recItems(r).length}개 · ${esc(r.bld)}</p>
        <button class="btn small" data-del="${r.id}">🗑 이 기록 지우기</button>
      </div></details>`;
  }).join('') : '<div class="empty">아직 저장된 점검 기록이 없습니다.<br>점검을 마치고 저장하거나, 예시 기록을 넣어 보세요.</div>';
}
function todoList() {
  const out = [];
  for (const r of sorted()) {
    if (zone && r.zoneId !== zone.id) continue;
    for (const it of recItems(r)) {
      const a = r.answers[it.id];
      if (a?.v === 'bad') out.push({ r, it, a });
    }
  }
  return out.sort((x, y) => (!!x.a.fixedAt - !!y.a.fixedAt));
}
function renderTodos() {
  const list = todoList();
  const open = list.filter((x) => !x.a.fixedAt).length;
  $('todoCnt').hidden = !open; $('todoCnt').textContent = open;
  $('todos').innerHTML = list.length ? list.map(({ r, it, a }) => `
    <div class="act ${a.fixedAt ? 'done' : ''}">
      ${a.photo ? `<img class="thumb" src="${a.photo}" alt="">` : `<div class="noimg">${it.ic}</div>`}
      <div><b>${esc(it.t)}</b><div class="muted">📍 ${esc(r.zoneName || r.bld)}${a.units?.length ? ` · ${a.units.join(', ')}` : ''} · ${dateKo(r.date)} ${esc(r.who || '')}${a.memo ? ` · ${esc(a.memo)}` : ''}</div>
        ${a.fixedAt ? `<span class="tag green">✓ ${dateKo(a.fixedAt)} 조치 완료</span>` : ''}</div>
      <button class="btn small ${a.fixedAt ? '' : 'primary'}" data-fix="${r.id}|${it.id}">${a.fixedAt ? '되돌리기' : '조치 완료'}</button>
    </div>`).join('') : '<div class="empty">조치가 필요한 항목이 없습니다 👍</div>';
}
function toggleFix(key) {
  const [rid, iid] = key.split('|');
  const r = records.find((x) => x.id === rid);
  const a = r?.answers[iid];
  if (!a) return;
  a.fixedAt = a.fixedAt ? undefined : todayStr();
  save(REC_KEY, records); renderAll();
}
function delRecord(id) {
  const r = records.find((x) => x.id === id);
  if (!r || !confirm(`${dateKo(r.date)} 점검 기록을 지울까요? 되돌릴 수 없습니다.`)) return;
  records = records.filter((x) => x.id !== id);
  save(REC_KEY, records); renderAll();
}
function renderAll() { renderZoneStat(); renderLogs(); renderTodos(); }
function showTab(t) {
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  for (const k of ['check', 'log', 'todo']) $(`tab-${k}`).hidden = k !== t;
  scrollTo({ top: 0 });
}

// 시연용 예시 기록(지난달·지난주, 구역 QR로 점검한 것처럼)
$('btnSample').onclick = () => {
  const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
  const mk = (zid, n, who, bad, units = {}) => {
    const z = zoneById(zid), its = itemsFor(z);
    const answers = Object.fromEntries(its.map((it) => [it.id, bad[it.id] ? { v: 'bad', memo: bad[it.id], units: units[it.id] } : { v: 'ok' }]));
    return { id: `R-${zid}-${n}`, bld: `${SITE_NAME} · ${z.name}`, who, date: day(n), savedAt: n, zoneId: zid, zoneName: z.name, items: its.map((x) => x.id), answers };
  };
  const zA = zoneById('Z1-03');
  const r1 = mk('Z1-07', 31, '시설팀 김민수', { g1: 'E5 창고 비상구 유도등 꺼짐', p1: '창고 비상구 앞 팔레트 적치' });
  r1.answers.p1.fixedAt = day(29);
  const r2 = mk('Z1-03', 6, '시설팀 김민수', { e2: '게이지 빨간 칸(압력 낮음)', g2: '통로 유도등 화살표 깨짐' }, { e2: zA.ext.slice(1, 2) });
  const r3 = mk('Z1-10', 3, '안전팀 박지현', { p2: '방화문 고임목으로 열려 있음' });
  records = [r3, r2, r1, ...records];
  save(REC_KEY, records); renderAll();
  toast('예시 기록 3건을 넣었습니다');
};

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2600);
}

renderCheck(); renderAll();
if (zone) ensureMe(); // QR로 처음 들어온 휴대폰이면 작업자 등록
