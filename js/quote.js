// 주제 D · 소화설비 견적 도우미 화면
import { USES, PYEONG, estimate, fmtArea, won } from './quote-rules.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const WHEN = ['1개월 안', '3개월 안', '6개월 안', '아직 미정'];
const PRESETS = [
  { label: '2층 음식점 80평', use: 'food', area: 80, unit: 'py', above: 2, below: 0, exits: 2, kitchens: 1, boilers: 0 },
  { label: '5층 모텔 120평', use: 'lodging', area: 120, unit: 'py', above: 5, below: 1, exits: 2, kitchens: 0, boilers: 1 },
  { label: '7층 사무실 250평', use: 'office', area: 250, unit: 'py', above: 7, below: 1, exits: 2, kitchens: 0, boilers: 1 },
  { label: '공장 1,500㎡', use: 'factory', area: 1500, unit: 'm2', above: 1, below: 0, exits: 3, kitchens: 0, boilers: 1 },
];
const S = { use: 'food', unit: 'py', when: WHEN[1], last: null };

// ---- 입력 만들기
$('uses').innerHTML = Object.entries(USES).map(([k, u]) => `<button class="chip" data-use="${k}">${u.name}</button>`).join('');
$('fWhen').innerHTML = WHEN.map((w) => `<button class="chip" data-when="${w}">${w}</button>`).join('');
$('presets').innerHTML = '<span class="muted" style="align-self:center">예시:</span>' + PRESETS.map((p, i) => `<button class="btn small" data-preset="${i}">${p.label}</button>`).join('');

document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.use) { S.use = b.dataset.use; $('kitchens').value = USES[S.use].kitchen; update(); }
  else if (b.dataset.u) setUnit(b.dataset.u);
  else if (b.dataset.when) { S.when = b.dataset.when; update(); }
  else if (b.dataset.step) {
    e.preventDefault();
    const [id, d] = b.dataset.step.split(':');
    const el = $(id);
    el.value = Math.min(+el.max, Math.max(+el.min, (+el.value || 0) + +d));
    update();
  } else if (b.dataset.preset) applyPreset(PRESETS[+b.dataset.preset]);
});
document.querySelectorAll('input, textarea').forEach((el) => el.addEventListener('input', update));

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
    exits: +$('exits').value, kitchens: +$('kitchens').value, boilers: +$('boilers').value,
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
    <div class="no">${reqNo()} · ${today()}</div>
    <div class="to">수신: 동양하이테크산업(주) 귀중</div>
    <table>
      <tr><th>상호</th><td>${blank(f.name)}</td><th>담당자</th><td>${blank(f.who)}</td></tr>
      <tr><th>연락처</th><td>${blank(f.tel)}</td><th>지역</th><td>${blank(f.addr)}</td></tr>
      <tr><th>용도</th><td>${esc(i.use)}</td><th>희망 시기</th><td>${esc(f.when)}</td></tr>
      <tr><th>규모</th><td colspan="3">한 층 ${fmtArea(i.floorArea)} (약 ${(i.floorArea / PYEONG).toFixed(0)}평) · 지상 ${i.above}층${i.below ? ` · 지하 ${i.below}층` : ''} · 연면적 ${fmtArea(i.totalArea)}</td></tr>
      <tr><th>특이 사항</th><td colspan="3">${[i.fireproof ? '내화 구조' : '비내화 구조', i.windowless ? '창문 없는 층 있음' : '', i.kitchens ? `주방 ${i.kitchens}곳` : '', i.boilers ? `보일러·전기실 ${i.boilers}곳` : '', `층마다 출입구 ${i.exits}곳`].filter(Boolean).join(' · ')}</td></tr>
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
    `[견적 요청서] ${reqNo()} · ${today()}`,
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
  ].join('\n');
}
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2400);
}
$('btnPrint').onclick = () => window.print();
$('btnCopy').onclick = async () => {
  try { await navigator.clipboard.writeText(docText()); toast('📋 견적 요청서 내용을 복사했습니다'); }
  catch { toast('복사가 막혀 있습니다. 미리보기를 길게 눌러 복사하세요'); }
};

update();
