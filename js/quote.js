// 주제 D · 소화설비 견적 도우미 화면
import { USES, PYEONG, estimate, fmtArea, won } from './quote-rules.js?v=34e3a6a2';
import { initAI } from './quote-ai.js?v=34e3a6a2';
import { zoneFromURL, siteSummary, SITE_NAME } from './site.js?v=34e3a6a2';
import { getMe } from './me.js?v=34e3a6a2';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const WHEN = ['1개월 안', '3개월 안', '6개월 안', '아직 미정'];
const PRESETS = [
  { label: '2층 음식점 80평', use: 'food', area: 80, unit: 'py', above: 2, below: 0, exits: 2, kitchens: 1, boilers: 0 },
  { label: '5층 모텔 120평', use: 'lodging', area: 120, unit: 'py', above: 5, below: 1, exits: 2, kitchens: 0, boilers: 1 },
  { label: '7층 사무실 250평', use: 'office', area: 250, unit: 'py', above: 7, below: 1, exits: 2, kitchens: 0, boilers: 1 },
  { label: '공장 1,500㎡', use: 'factory', area: 1500, unit: 'm2', above: 1, below: 0, exits: 3, kitchens: 0, boilers: 1 },
];
const S = { use: 'food', unit: 'py', when: WHEN[1], last: null, ai: null, no: '', date: '' };

// ---- 입력 만들기
$('uses').innerHTML = Object.entries(USES).map(([k, u]) => `<button class="chip" data-use="${k}">${u.name}</button>`).join('');
$('fWhen').innerHTML = WHEN.map((w) => `<button class="chip" data-when="${w}">${w}</button>`).join('');
$('presets').innerHTML = '<span class="muted" style="align-self:center">예시:</span>' + PRESETS.map((p, i) => `<button class="btn small" data-preset="${i}">${p.label}</button>`).join('');

document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.use) { S.use = b.dataset.use; $('kitchens').value = USES[S.use].kitchen; unmark($('uses')); update(); }
  else if (b.dataset.u) setUnit(b.dataset.u);
  else if (b.dataset.when) { S.when = b.dataset.when; update(); }
  else if (b.dataset.step) {
    e.preventDefault();
    const [id, d] = b.dataset.step.split(':');
    const el = $(id);
    el.value = Math.min(+el.max, Math.max(+el.min, (+el.value || 0) + +d));
    unmark(el); update();
  } else if (b.dataset.preset) { clearMarks(); applyPreset(PRESETS[+b.dataset.preset]); }
});
document.querySelectorAll('input, textarea').forEach((el) => el.addEventListener('input', () => { unmark(el); update(); }));

// ---- AI가 채운 칸 표시(손으로 고치면 표시가 사라진다)
const holder = (el) => el.closest('.field, .check');
function mark(el) {
  const h = holder(el);
  if (!h || h.classList.contains('ai-filled')) return;
  h.classList.add('ai-filled');
  const t = h.querySelector('span');
  if (t && !t.querySelector('.ai-badge') && !h.classList.contains('check')) t.insertAdjacentHTML('beforeend', '<span class="ai-badge">AI</span>');
  if (h.classList.contains('check')) h.insertAdjacentHTML('beforeend', '<span class="ai-badge">AI</span>');
}
function unmark(el) {
  const h = holder(el);
  if (!h) return;
  h.classList.remove('ai-filled');
  h.querySelectorAll('.ai-badge').forEach((x) => x.remove());
}
function clearMarks() { document.querySelectorAll('.ai-filled').forEach((h) => unmark(h.querySelector('input, .chips') || h)); S.ai = null; }

/** AI(또는 예시 자료)가 읽은 값을 입력칸에 채우고 견적을 다시 계산한다 */
function applyAI(d, meta) {
  clearMarks();
  if (USES[d.use]) { S.use = d.use; mark($('uses')); }
  if (d.floorArea > 0) { S.unit = 'm2'; $('area').value = Math.round(d.floorArea); mark($('area')); }
  const setNum = (id, v, min) => { if (Number.isFinite(+v)) { $(id).value = Math.max(min, Math.round(+v)); mark($(id)); } };
  setNum('above', d.above, 1); setNum('below', d.below, 0); setNum('exits', d.exits, 1);
  setNum('kitchens', d.kitchens, 0); setNum('boilers', d.boilers, 0); setNum('rooms', d.rooms, 0);
  if (typeof d.windowless === 'boolean') { $('windowless').checked = d.windowless; mark($('windowless')); }
  if (typeof d.fireproof === 'boolean') { $('fireproof').checked = d.fireproof; mark($('fireproof')); }
  if (d.buildingName && !$('fName').value) $('fName').value = d.buildingName;
  S.ai = meta;
  update();
}

function setUnit(u) {
  if (u === S.unit) return;
  const v = +$('area').value || 0;
  $('area').value = u === 'm2' ? Math.round(v * PYEONG) : Math.round(v / PYEONG * 10) / 10;
  S.unit = u;
  update();
}
function applyPreset(p) {
  S.use = p.use; S.unit = p.unit;
  for (const k of ['area', 'above', 'below', 'exits', 'kitchens', 'boilers']) $(k).value = p[k];
  $('rooms').value = 0;
  $('windowless').checked = false; $('fireproof').checked = true;
  update();
}
const areaM2 = () => (+$('area').value || 0) * (S.unit === 'py' ? PYEONG : 1);

// ---- 계산 + 그리기
function update() {
  document.querySelectorAll('[data-use]').forEach((b) => b.classList.toggle('on', b.dataset.use === S.use));
  document.querySelectorAll('[data-u]').forEach((b) => b.classList.toggle('on', b.dataset.u === S.unit));
  document.querySelectorAll('[data-when]').forEach((b) => b.classList.toggle('on', b.dataset.when === S.when));
  const m2 = areaM2();
  $('areaHint').textContent = S.unit === 'py' ? `= 약 ${fmtArea(m2)}` : `= 약 ${(m2 / PYEONG).toFixed(1)}평`;
  const r = estimate({
    use: S.use, floorArea: m2, above: +$('above').value, below: +$('below').value,
    exits: +$('exits').value, kitchens: +$('kitchens').value, boilers: +$('boilers').value, rooms: +$('rooms').value,
    windowless: $('windowless').checked, fireproof: $('fireproof').checked,
  });
  S.last = r;
  $('total').textContent = `${won(r.total.lo)} ~ ${won(r.total.hi)}`;
  $('tArea').textContent = `${fmtArea(r.info.totalArea)} (${r.info.floors}개 층)`;
  $('tKinds').textContent = `${r.items.length}종`;
  const sy = r.systems;
  $('sys').innerHTML = [
    sy.detect ? '<span class="tag red">자동화재탐지설비</span>' : sy.alarm ? '<span class="tag amber">비상경보설비</span>' : '<span class="tag green">단독경보형 감지기</span>',
    sy.hydrant ? '<span class="tag red">옥내소화전</span>' : '',
    sy.sprinkler ? '<span class="tag red">스프링클러</span>' : '',
  ].join('');
  $('items').tBodies[0].innerHTML = r.items.map((it) => `<tr>
      <td><b>${esc(it.name)}</b>${it.need === '권장' ? ' <span class="tag amber">권장</span>' : ''}<span class="why">${esc(it.why)}</span></td>
      <td class="num qty">${it.qty.toLocaleString('ko-KR')}</td>
      <td class="num muted">${won(it.priceLo, false)}~${won(it.priceHi)}</td>
      <td class="num">${won(it.lo)} ~ ${won(it.hi)}</td></tr>`).join('');
  $('tfoot').textContent = `${won(r.total.lo)} ~ ${won(r.total.hi)}`;
  $('notes').innerHTML = r.notes.map((n) => `<p class="warn-box" style="margin:10px 0 0">💡 ${esc(n)}</p>`).join('');
  renderDoc(r);
}

function form() {
  return { name: $('fName').value.trim(), who: $('fWho').value.trim(), tel: $('fTel').value.trim(), addr: $('fAddr').value.trim(), when: S.when, memo: $('fMemo').value.trim() };
}
function reqNo(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `Q-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}
const today = () => new Date().toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });
const blank = (v) => (v ? esc(v) : '<span style="color:#aab">(미입력)</span>');

function renderDoc(r) {
  const f = form(), i = r.info;
  $('doc').innerHTML = `
    <h3>견적 요청서</h3>
    <div class="no">${S.no} · ${S.date}</div>
    <div class="to">수신: 동양하이테크산업(주) 귀중</div>
    <table>
      <tr><th>상호</th><td>${blank(f.name)}</td><th>담당자</th><td>${blank(f.who)}</td></tr>
      <tr><th>연락처</th><td>${blank(f.tel)}</td><th>지역</th><td>${blank(f.addr)}</td></tr>
      <tr><th>용도</th><td>${esc(i.use)}</td><th>희망 시기</th><td>${esc(f.when)}</td></tr>
      <tr><th>규모</th><td colspan="3">한 층 ${fmtArea(i.floorArea)} (약 ${(i.floorArea / PYEONG).toFixed(0)}평) · 지상 ${i.above}층${i.below ? ` · 지하 ${i.below}층` : ''} · 연면적 ${fmtArea(i.totalArea)}</td></tr>
      <tr><th>특이 사항</th><td colspan="3">${[i.fireproof ? '내화 구조' : '비내화 구조', i.windowless ? '창문 없는 층 있음' : '', i.kitchens ? `주방 ${i.kitchens}곳` : '', i.boilers ? `보일러·전기실 ${i.boilers}곳` : '', `층마다 출입구 ${i.exits}곳`, i.rooms ? `한 층 방 ${i.rooms}개` : ''].filter(Boolean).join(' · ')}</td></tr>
      ${S.ai ? `<tr><th>근거 자료</th><td colspan="3">${esc(S.ai.docs.join(', ') || '첨부 자료')} — ${S.ai.source === 'ai' ? 'AI 자동 분석 후 확인' : S.ai.source === 'site' ? '현장 설비 대장(구역 QR)에서 자동 입력' : '예시 자료 값'}</td></tr>` : ''}
      ${S.ai?.missing?.length ? `<tr><th>현장 확인</th><td colspan="3">${S.ai.missing.map(esc).join(' · ')}</td></tr>` : ''}
    </table>
    <table class="items">
      <tr><th style="width:44%">설비(자동 계산)</th><th class="r">수량</th><th class="r">예상 금액</th></tr>
      ${r.items.map((it) => `<tr><td>${esc(it.name)}${it.need === '권장' ? ' (권장)' : ''}</td><td class="r">${it.qty.toLocaleString('ko-KR')}</td><td class="r">${won(it.lo)} ~ ${won(it.hi)}</td></tr>`).join('')}
      <tr class="total"><td colspan="2">합계(어림)</td><td class="r">${won(r.total.lo)} ~ ${won(r.total.hi)}</td></tr>
    </table>
    ${f.memo ? `<table><tr><th>추가 요청</th><td>${esc(f.memo).replace(/\n/g, '<br>')}</td></tr></table>` : ''}
    <div class="foot">※ 위 수량·금액은 입력한 공간 정보로 자동 계산한 <b>예시 견적</b>입니다. 실제 견적은 현장 확인 후 확정됩니다.<br>※ 설치 의무와 기준은 소방시설법·화재안전기준을 따릅니다.</div>`;
}

function docText() {
  const r = S.last, f = form(), i = r.info;
  return [
    `[견적 요청서] ${S.no} · ${S.date}`,
    '수신: 동양하이테크산업(주)',
    `상호: ${f.name || '-'} / 담당자: ${f.who || '-'} / 연락처: ${f.tel || '-'} / 지역: ${f.addr || '-'}`,
    `용도: ${i.use} / 한 층 ${fmtArea(i.floorArea)} · 지상 ${i.above}층${i.below ? ` · 지하 ${i.below}층` : ''} · 연면적 ${fmtArea(i.totalArea)}`,
    `희망 시기: ${f.when}`,
    '',
    '필요 설비(자동 계산):',
    ...r.items.map((it) => `- ${it.name}${it.need === '권장' ? '(권장)' : ''} ${it.qty}개 · ${won(it.lo)}~${won(it.hi)}`),
    `합계(어림): ${won(r.total.lo)} ~ ${won(r.total.hi)}`,
    f.memo ? `\n추가 요청: ${f.memo}` : '',
    '\n※ 예시 견적이며 실제 견적은 현장 확인 후 확정됩니다.',
    `\n요청서 전체 보기: ${shareURL()}`,
  ].join('\n');
}
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2800);
}

// ---------------- 보내기: 메일 · 카톡 공유 · 링크 ----------------
// 서버 없이 동작한다. 요청서 전체를 링크의 # 뒤에 담아서(서버로 가지 않는 부분) 받는 사람이 그대로 열어 본다.
const TO_KEY = 'fg.quote.to';
try { $('fTo').value = localStorage.getItem(TO_KEY) || ''; } catch { /* 저장소를 못 쓰면 매번 적는다 */ }
$('fTo').addEventListener('change', () => { try { localStorage.setItem(TO_KEY, $('fTo').value.trim()); } catch { /* 무시 */ } });

const b64u = (s) => { let bin = ''; for (const b of new TextEncoder().encode(s)) bin += String.fromCharCode(b); return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
const NUMS = ['area', 'above', 'below', 'exits', 'kitchens', 'boilers', 'rooms'];
function snapshot() {
  return {
    v: 1, no: S.no, d: S.date, use: S.use, unit: S.unit, n: NUMS.map((k) => +$(k).value || 0),
    wl: $('windowless').checked, fp: $('fireproof').checked, f: form(),
    ai: S.ai ? { source: S.ai.source, docs: S.ai.docs || [], missing: S.ai.missing || [] } : null,
  };
}
function shareURL() {
  const u = new URL('quote.html', location.href);
  u.search = ''; u.hash = `r=${b64u(JSON.stringify(snapshot()))}`;
  return u.href;
}
function subject() {
  const f = form(), i = S.last.info;
  return `[견적 요청] ${f.name || '소화설비'} · ${i.use} ${fmtArea(i.totalArea)}`;
}
/** 메일 본문: 요약 + 전체 요청서 링크(메일 앱마다 본문 길이 제한이 있어 설비는 이름만) */
function mailBody() {
  const r = S.last, f = form(), i = r.info;
  return [
    '안녕하세요. 소화설비 견적을 요청드립니다.', '',
    '▶ 요청서 전체 보기(설비별 수량·금액):', shareURL(), '',
    `■ 요청 번호: ${S.no} (${S.date})`,
    `■ 상호: ${f.name || '-'} / 담당자: ${f.who || '-'} / 연락처: ${f.tel || '-'}`,
    `■ 지역: ${f.addr || '-'} / 희망 시기: ${f.when}`,
    `■ 건물: ${i.use} · 한 층 ${fmtArea(i.floorArea)} · 지상 ${i.above}층${i.below ? ` · 지하 ${i.below}층` : ''} (연면적 ${fmtArea(i.totalArea)})`,
    `■ 필요 설비: ${r.items.map((it) => it.name).join(', ')}`,
    `■ 예상 금액(어림): ${won(r.total.lo)} ~ ${won(r.total.hi)}`,
    f.memo ? `■ 추가 요청: ${f.memo}` : '',
    '',
    '※ 입력한 건물 정보로 자동 계산한 예시 견적입니다. 현장 확인 후 확정 견적을 부탁드립니다.',
  ].join('\n');
}
function needInfo() {
  if ($('fName').value.trim() || $('fTel').value.trim()) return true;
  toast('상호나 연락처를 적어야 업체가 답할 수 있어요');
  $('fName').focus();
  return false;
}
$('btnMail').onclick = () => {
  if (!needInfo()) return;
  const to = $('fTo').value.trim();
  if (to && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(to)) { toast('받는 메일 주소를 확인해 주세요'); $('fTo').focus(); return; }
  try { localStorage.setItem(TO_KEY, to); } catch { /* 무시 */ }
  location.href = `mailto:${to}?subject=${encodeURIComponent(subject())}&body=${encodeURIComponent(mailBody())}`;
  toast('📧 메일 앱을 열었습니다. 내용을 확인하고 보내기를 누르세요 (안 열리면 "내용 복사" 후 웹메일에 붙여 넣기)');
};
if (navigator.share) $('btnShare').hidden = false;
$('btnShare').onclick = async () => {
  if (!needInfo()) return;
  const f = form(), r = S.last;
  try {
    await navigator.share({ title: subject(), text: `${subject()}\n예상 ${won(r.total.lo)}~${won(r.total.hi)} · 연락처 ${f.tel || '-'}\n요청서 보기:`, url: shareURL() });
  } catch (e) { if (e?.name !== 'AbortError') toast('공유 창을 열지 못했습니다. "요청서 링크 복사"를 써 주세요'); }
};
$('btnLink').onclick = async () => {
  try { await navigator.clipboard.writeText(shareURL()); toast('🔗 요청서 링크를 복사했습니다. 카톡·문자에 붙여 넣으세요'); }
  catch { toast('복사가 막혀 있습니다'); }
};
$('btnPrint').onclick = () => window.print();
$('btnCopy').onclick = async () => {
  try { await navigator.clipboard.writeText(docText()); toast('📋 견적 요청서 내용을 복사했습니다'); }
  catch { toast('복사가 막혀 있습니다. 미리보기를 길게 눌러 복사하세요'); }
};

// ---------------- 받은 요청서 열기(quote.html#r=...) ----------------
function loadReceived() {
  const m = location.hash.match(/^#r=([\w-]+)$/);
  if (!m) return false;
  let d;
  try { d = JSON.parse(unb64u(m[1])); } catch { toast('요청서 링크가 잘렸거나 잘못되었습니다'); return false; }
  if (d?.v !== 1 || !USES[d.use]) return false;
  S.use = d.use; S.unit = d.unit === 'm2' ? 'm2' : 'py';
  NUMS.forEach((k, i) => { if (Number.isFinite(+d.n?.[i])) $(k).value = +d.n[i]; });
  $('windowless').checked = !!d.wl; $('fireproof').checked = d.fp !== false;
  const f = d.f || {};
  $('fName').value = f.name || ''; $('fWho').value = f.who || ''; $('fTel').value = f.tel || ''; $('fAddr').value = f.addr || ''; $('fMemo').value = f.memo || '';
  if (WHEN.includes(f.when)) S.when = f.when;
  S.ai = d.ai && Array.isArray(d.ai.docs) ? d.ai : null;
  S.no = String(d.no || S.no); S.date = String(d.d || S.date);
  document.body.classList.add('received');
  $('recvInfo').textContent = `${S.no} · ${S.date} · 보낸 곳: ${[f.name, f.who].filter(Boolean).join(' ') || '-'}${f.tel ? ` (${f.tel})` : ''}`;
  update();
  return true;
}
$('btnEdit').onclick = () => {
  document.body.classList.remove('received');
  history.replaceState(null, '', location.pathname + location.search);
  scrollTo({ top: 0, behavior: 'smooth' });
};

S.no = reqNo(); S.date = today();
const received = loadReceived();
if (!received) {
  update();
  const me = getMe();
  if (me && !$('fWho').value) { $('fWho').value = `${me.team ? `${me.team} ` : ''}${me.name}`; update(); }
}
initAI({ onApply: applyAI });

// 구역 QR(quote.html?zone=Z1-05)로 들어오면 현장 건물 대장으로 칸을 채운다
const qz = received ? null : zoneFromURL();
if (qz) {
  applyAI(siteSummary(), { source: 'site', docs: ['현장 설비 대장'], missing: ['이미 설치된 설비 현황', '층별 천장 높이'] });
  document.querySelector('main').insertAdjacentHTML('afterbegin', `<div class="zone-band no-print"><span class="qr">QR ${qz.id}</span><span class="zn">📍 ${esc(qz.name)}</span><span>${esc(SITE_NAME)}의 건물 정보(용도·면적·층수·출입구)를 대장에서 자동으로 채웠습니다.</span><a class="muted" href="zone.html?z=${qz.id}">구역 화면</a></div>`);
}
