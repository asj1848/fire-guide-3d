// 주제 A · 소방시설 자체점검 체크리스트 — 점검 → 이상 항목 사진·메모 → 날짜별 기록 + 조치 목록
// 저장은 이 기기(localStorage)에만 한다.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// 점검 항목 15개(공개된 소방시설 점검 안내를 참고해 쉬운 말로 다시 씀)
const GROUPS = [
  { name: '소화기', ic: '🧯', items: [
    ['e1', '정해진 자리에 있고, 앞을 물건이 가리지 않는다', '소화기 표지 아래, 손이 바로 닿는 곳'],
    ['e2', '압력 게이지 바늘이 초록색 칸에 있다', '빨간 칸(낮음·높음)이면 교체·충전'],
    ['e3', '안전핀·호스·몸통에 파손·녹이 없고, 만든 지 10년이 안 됐다', '몸통 라벨의 제조 연월 확인'],
  ] },
  { name: '감지기·수신기', ic: '📡', items: [
    ['d1', '천장 감지기가 떨어지거나 덮개·테이프로 가려지지 않았다', '공사 후 씌운 덮개를 벗겼는지'],
    ['d2', '수신기(화재 표시반)의 화재·고장 표시등이 꺼져 있다', '평상시엔 "교류전원"등만 켜짐'],
  ] },
  { name: '발신기·경보', ic: '🔔', items: [
    ['a1', '발신기(빨간 버튼) 앞이 비어 있고, 위치 표시등이 켜져 있다', '버튼 위 빨간 등'],
    ['a2', '수신기 시험으로 경종(벨)이 울리는 것을 확인했다', '근무자에게 미리 알리고 시험'],
  ] },
  { name: '유도등', ic: '🟩', items: [
    ['g1', '피난구 유도등(초록 사람 그림)이 모두 켜져 있다', '출입구·비상구 위'],
    ['g2', '통로 유도등 화살표가 켜져 있고 가려지지 않았다', '복도 벽 아래쪽'],
    ['g3', '점검 버튼(줄)을 당기면 예비 전원으로 켜진다', '정전 때 20분 이상 켜져야 함'],
  ] },
  { name: '스프링클러', ic: '💧', items: [
    ['s1', '헤드 아래 60cm 안에 물건이 없고, 헤드에 페인트·파손이 없다', '천장까지 쌓은 짐 주의'],
    ['s2', '알람밸브실 압력계가 정상 범위에 있다', '1차·2차 압력계 모두'],
    ['s3', '제어밸브가 "열림"이고 잠금 장치가 걸려 있다', '닫혀 있으면 물이 안 나옴'],
  ] },
  { name: '피난·방화', ic: '🚪', items: [
    ['p1', '비상구·계단·피난 통로에 물건이 쌓여 있지 않다', '문 앞 1m는 항상 비우기'],
    ['p2', '방화문이 닫혀 있고, 열었다 놓으면 스스로 닫힌다', '고임목·끈으로 열어 두지 않기'],
  ] },
];
const ITEMS = GROUPS.flatMap((g) => g.items.map(([id, t, h]) => ({ id, t, h, g: g.name, ic: g.ic })));
const ITEM = Object.fromEntries(ITEMS.map((x) => [x.id, x]));
const KEY_REC = 'fg.check.records', KEY_DRAFT = 'fg.check.draft';

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
function save(k, v) {
  try { localStorage.setItem(k, JSON.stringify(v)); return true; }
  catch { toast('저장 공간이 부족합니다. 오래된 기록이나 사진을 지워 주세요'); return false; }
}
const todayStr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateKo = (s) => { const [y, m, d] = s.split('-'); return `${y}년 ${+m}월 ${+d}일`; };

let records = load(KEY_REC, []);
let draft = load(KEY_DRAFT, null) || { bld: '동양하이테크 1공장(예시)', who: '', date: todayStr(), answers: {} };
if (!Object.values(draft.answers).some((a) => a.v)) draft.date = todayStr(); // 시작 안 한 점검은 오늘 날짜로

// ---------------- 점검하기 ----------------
function renderCheck() {
  $('bld').value = draft.bld; $('who').value = draft.who; $('date').value = draft.date;
  $('groups').innerHTML = GROUPS.map((g) => `
    <div class="grp"><div class="grp-h">${g.ic} ${g.name}</div>
      ${g.items.map(([id]) => itemHTML(id)).join('')}
    </div>`).join('');
  renderProgress();
}
function itemHTML(id) {
  const it = ITEM[id], a = draft.answers[id] || {};
  const n = ITEMS.indexOf(it) + 1;
  return `<div class="item ${a.v === 'bad' ? 'bad' : a.v === 'ok' ? 'ok' : ''}" id="it-${id}">
    <div class="q"><span class="no">${n}</span><div class="txt"><b>${esc(it.t)}</b><small>${esc(it.h)}</small></div></div>
    <div class="tri">
      <button data-id="${id}" data-v="ok" class="${a.v === 'ok' ? 'on' : ''}">✓ 정상</button>
      <button data-id="${id}" data-v="bad" class="${a.v === 'bad' ? 'on' : ''}">✕ 이상</button>
      <button data-id="${id}" data-v="na" class="${a.v === 'na' ? 'on' : ''}">해당 없음</button>
    </div>
    ${a.v === 'bad' ? `<div class="extra">
      <label class="photo ${a.photo ? 'has' : ''}" style="${a.photo ? `background-image:url(${a.photo})` : ''}">📷<br>사진 찍기
        <input type="file" accept="image/*" capture="environment" data-photo="${id}"></label>
      <textarea class="input" data-memo="${id}" placeholder="무엇이 문제인지 적어 주세요 (예: 2층 복도 소화기 게이지 빨간 칸)">${esc(a.memo || '')}</textarea>
    </div>` : ''}
  </div>`;
}
function renderProgress() {
  const vals = Object.values(draft.answers).filter((a) => a.v);
  const done = vals.length, bad = vals.filter((a) => a.v === 'bad').length;
  $('progBar').style.width = `${(done / ITEMS.length) * 100}%`;
  $('progTxt').textContent = `${done} / ${ITEMS.length} 확인`;
  $('progBad').innerHTML = bad ? `<span class="tag red">이상 ${bad}건</span>` : done === ITEMS.length ? '<span class="tag green">모두 확인</span>' : '';
}
const saveDraft = () => save(KEY_DRAFT, draft);

document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.v && b.dataset.id) {
    const id = b.dataset.id, a = draft.answers[id] || (draft.answers[id] = {});
    a.v = a.v === b.dataset.v ? undefined : b.dataset.v; // 같은 걸 다시 누르면 취소
    $(`it-${id}`).outerHTML = itemHTML(id);
    renderProgress(); saveDraft();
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

$('btnSave').onclick = () => {
  const left = ITEMS.filter((it) => !draft.answers[it.id]?.v);
  if (left.length) {
    toast(`아직 ${left.length}개 항목이 남았습니다`);
    $(`it-${left[0].id}`).scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  const rec = { id: `R${Date.now()}`, bld: draft.bld.trim() || '건물', who: draft.who.trim(), date: draft.date || todayStr(), savedAt: Date.now(), answers: draft.answers };
  const next = [rec, ...records];
  if (!save(KEY_REC, next)) return;
  records = next;
  draft = { bld: draft.bld, who: draft.who, date: todayStr(), answers: {} };
  saveDraft();
  renderCheck(); renderAll();
  const bad = Object.values(rec.answers).filter((a) => a.v === 'bad').length;
  toast(bad ? `저장했습니다 · 조치 필요 ${bad}건이 목록에 올라갔어요` : '저장했습니다 · 이상 없음 👍');
  showTab(bad ? 'todo' : 'log');
};

// ---------------- 기록 · 조치 목록 ----------------
const sorted = () => [...records].sort((a, b) => (b.date.localeCompare(a.date)) || (b.savedAt - a.savedAt));
function counts(r) {
  const v = Object.values(r.answers);
  return { ok: v.filter((a) => a.v === 'ok').length, bad: v.filter((a) => a.v === 'bad').length, na: v.filter((a) => a.v === 'na').length };
}
function renderLogs() {
  const list = sorted();
  $('btnSample').hidden = list.length > 0;
  $('logs').innerHTML = list.length ? list.map((r) => {
    const c = counts(r);
    const bads = ITEMS.filter((it) => r.answers[it.id]?.v === 'bad');
    return `<details class="rec">
      <summary><span class="d">${dateKo(r.date)}</span><span class="muted">${esc(r.bld)}${r.who ? ` · ${esc(r.who)}` : ''}</span>
        <span style="margin-left:auto" class="row"><span class="tag green">정상 ${c.ok}</span>${c.bad ? `<span class="tag red">이상 ${c.bad}</span>` : ''}${c.na ? `<span class="tag">해당 없음 ${c.na}</span>` : ''}</span></summary>
      <div class="body">
        ${bads.length ? `<b style="font-size:14px">이상 항목</b><ul style="padding-left:18px;margin:6px 0 10px">${bads.map((it) => {
          const a = r.answers[it.id];
          return `<li>${a.photo ? `<img class="thumb" src="${a.photo}" alt=""> ` : ''}<b>${it.ic} ${esc(it.t)}</b>${a.memo ? ` — ${esc(a.memo)}` : ''} ${a.fixedAt ? `<span class="tag green">조치 완료 ${dateKo(a.fixedAt)}</span>` : '<span class="tag red">조치 필요</span>'}</li>`;
        }).join('')}</ul>` : '<p class="muted">이상 항목 없음</p>'}
        <button class="btn small" data-del="${r.id}">🗑 이 기록 지우기</button>
      </div></details>`;
  }).join('') : '<div class="empty">아직 저장된 점검 기록이 없습니다.<br>점검을 마치고 저장하거나, 예시 기록을 넣어 보세요.</div>';
}
function todoList() {
  const out = [];
  for (const r of sorted()) for (const it of ITEMS) {
    const a = r.answers[it.id];
    if (a?.v === 'bad') out.push({ r, it, a });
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
      <div><b>${esc(it.t)}</b><div class="muted">${dateKo(r.date)} 점검 · ${esc(r.bld)}${a.memo ? ` · ${esc(a.memo)}` : ''}</div>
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
  save(KEY_REC, records); renderAll();
}
function delRecord(id) {
  const r = records.find((x) => x.id === id);
  if (!r || !confirm(`${dateKo(r.date)} 점검 기록을 지울까요? 되돌릴 수 없습니다.`)) return;
  records = records.filter((x) => x.id !== id);
  save(KEY_REC, records); renderAll();
}
function renderAll() { renderLogs(); renderTodos(); }
function showTab(t) {
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  for (const k of ['check', 'log', 'todo']) $(`tab-${k}`).hidden = k !== t;
  scrollTo({ top: 0 });
}

// 시연용 예시 기록(지난달·지난주)
$('btnSample').onclick = () => {
  const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return todayStr(d); };
  const all = (bad) => Object.fromEntries(ITEMS.map((it) => [it.id, bad[it.id] ? { v: 'bad', memo: bad[it.id] } : { v: it.id === 's2' ? 'na' : 'ok' }]));
  const r1 = { id: 'R1', bld: '동양하이테크 1공장(예시)', who: '시설팀 김민수', date: day(31), savedAt: 1, answers: all({ g1: '창고 비상구 위 유도등 꺼짐', p1: '출하장 셔터 앞 팔레트 적치' }) };
  r1.answers.p1.fixedAt = day(29);
  const r2 = { id: 'R2', bld: '동양하이테크 1공장(예시)', who: '시설팀 김민수', date: day(6), savedAt: 2, answers: all({ e2: 'B라인 소화기 게이지 빨간 칸', p2: '계단 방화문 고임목으로 열려 있음', g3: '사무동 복도 유도등 예비전원 불량' }) };
  records = [r2, r1, ...records];
  save(KEY_REC, records); renderAll();
  toast('예시 기록 2건을 넣었습니다');
};

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2600);
}

renderCheck(); renderAll();
