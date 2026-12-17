// 주제 D · 도면·건축물대장 → AI가 견적 입력값을 읽어 채운다
// 서버(/api/ai, Claude)가 있으면 실제로 분석하고, 서버 없이 열린 웹 링크에서는
// "예시 자료"만 미리 정리해 둔 값으로 보여 준다(직접 올린 파일은 분석하지 않는다).
import { callAI, shrinkImage, reasonKo, setServerless } from './ai.js?v=385f9b1a';
import { USES } from './quote-rules.js?v=385f9b1a';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MAX_FILES = 4, MAX_PDF = 15 * 1024 * 1024;

// ---- 예시 자료(가상 건물). result는 그 자료에 적힌 값을 팀이 미리 정리한 것
export const SAMPLES = [
  {
    id: 'snack', label: '2층 분식집', desc: '평면도 1장', files: ['samples/plan-snack.svg'],
    result: {
      docKinds: ['1층 평면도'], buildingName: '행복분식(예시)', use: 'food', useText: '일반음식점(분식)',
      floorArea: 150, totalArea: 0, above: 2, below: 0, exits: 2, kitchens: 1, boilers: 0, rooms: 4, windowless: false, fireproof: true,
      evidence: [
        { field: 'use', value: '음식점', basis: '표제란 "용도: 일반음식점(분식)"', sure: true },
        { field: 'floorArea', value: '150㎡', basis: '치수 15,000 × 10,000mm로 계산', sure: false },
        { field: 'above', value: '지상 2층', basis: '표제란 "층수: 지상 2층"', sure: true },
        { field: 'below', value: '없음', basis: '지하층 표시 없음', sure: false },
        { field: 'exits', value: '2곳', basis: '주출입구·후문', sure: true },
        { field: 'boilers', value: '없음', basis: '평면도에 보일러실·전기실 없음', sure: true },
        { field: 'kitchens', value: '1곳', basis: '1층 주방(2층은 주방 없음)', sure: true },
        { field: 'rooms', value: '4개', basis: '홀·주방·화장실·창고', sure: true },
        { field: 'windowless', value: '창 있음', basis: '남쪽·서쪽 창 표시', sure: true },
        { field: 'fireproof', value: '철근콘크리트조', basis: '표제란 "구조"', sure: true },
      ],
      missing: ['2층 실제 구획(1층과 같다고만 적힘)', '주방 후드 크기·가스 종류', '이미 설치된 소방설비'], notes: '',
    },
  },
  {
    id: 'academy', label: '4층 학원 건물', desc: '평면도 + 건축물대장', files: ['samples/plan-academy.svg', 'samples/register-academy.svg'],
    result: {
      docKinds: ['3층 평면도(기준층)', '건축물 현황(건축물대장 요약)'], buildingName: '한빛빌딩(예시)', use: 'academy', useText: '교육연구시설(학원)',
      floorArea: 240, totalArea: 1200, above: 4, below: 1, exits: 2, kitchens: 0, boilers: 1, rooms: 7, windowless: false, fireproof: true,
      evidence: [
        { field: 'use', value: '학원', basis: '건축물대장 주용도 "교육연구시설(학원)"', sure: true },
        { field: 'floorArea', value: '240㎡', basis: '층별 현황 240.00㎡ · 평면도 20×12m와 일치', sure: true },
        { field: 'totalArea', value: '1,200㎡', basis: '건축물대장 연면적', sure: true },
        { field: 'above', value: '지상 4층', basis: '건축물대장 층수', sure: true },
        { field: 'below', value: '지하 1층', basis: '건축물대장 층수', sure: true },
        { field: 'exits', value: '2곳', basis: '평면도 계단실 A·B', sure: true },
        { field: 'boilers', value: '1곳', basis: '지하 1층 "기계실(보일러)"', sure: true },
        { field: 'kitchens', value: '없음', basis: '평면도·대장에 주방·조리실 없음', sure: true },
        { field: 'rooms', value: '7개', basis: '강의실 4·상담실·원장실·화장실', sure: true },
        { field: 'windowless', value: '창 있음', basis: '평면도 북·남쪽 창 표시(지하는 지하층으로 따로 반영)', sure: false },
        { field: 'fireproof', value: '철근콘크리트구조', basis: '건축물대장 구조', sure: true },
      ],
      missing: ['1층 소매점 평면(학원 기준층으로 계산)', '지하 주차장 환기·배연 설비', '이미 설치된 소방설비'], notes: '',
    },
  },
  {
    id: 'factory', label: '단층 공장', desc: '배치도 1장', files: ['samples/plan-factory.svg'],
    result: {
      docKinds: ['공장 배치도'], buildingName: '한결정밀(예시)', use: 'factory', useText: '공장(금속 가공)',
      floorArea: 1440, totalArea: 0, above: 1, below: 0, exits: 4, kitchens: 0, boilers: 2, rooms: 5, windowless: false, fireproof: false,
      evidence: [
        { field: 'use', value: '공장', basis: '표제란 "용도: 공장(금속 가공)"', sure: true },
        { field: 'floorArea', value: '1,440㎡', basis: '치수 48,000 × 30,000mm로 계산', sure: false },
        { field: 'above', value: '지상 1층', basis: '표제란 "층수"', sure: true },
        { field: 'exits', value: '4곳', basis: '정문 셔터·측면문·비상구·사무동 출입구', sure: true },
        { field: 'boilers', value: '2곳', basis: '보일러실·전기실', sure: true },
        { field: 'kitchens', value: '없음', basis: '배치도에 주방·식당 없음', sure: true },
        { field: 'rooms', value: '5개', basis: '생산동·자재창고·사무실·보일러실·전기실', sure: true },
        { field: 'windowless', value: '창 있음', basis: '북쪽·동쪽 창 표시', sure: true },
        { field: 'fireproof', value: '철골(샌드위치 패널)', basis: '표제란 "구조: 일반철골구조"', sure: true },
      ],
      missing: ['도장 부스 도료(위험물) 저장량', '천장 높이(감지기 종류가 달라짐)', '이미 설치된 소방설비'], notes: '',
    },
  },
];

const FIELD_KO = {
  use: '용도', floorArea: '한 층 면적', totalArea: '연면적', above: '지상 층수', below: '지하 층수', exits: '출입구·계단',
  kitchens: '주방', boilers: '보일러·전기실', rooms: '한 층 방 수', windowless: '창문 없는 층', fireproof: '구조',
};

const S = { files: [], aiOn: false, busy: false };

export async function initAI({ onApply }) {
  // AI 서버가 있는지 확인(웹 링크처럼 서버가 없으면 404·연결 실패)
  try {
    const r = await fetch('/api/health', { cache: 'no-store' });
    const j = r.ok ? await r.json() : null;
    S.aiOn = !!j?.ai;
    if (!j) setServerless(true);
  } catch { S.aiOn = false; setServerless(true); }
  $('aiStatus').className = `tag ${S.aiOn ? 'green' : 'amber'}`;
  $('aiStatus').textContent = S.aiOn ? '● AI 연결됨' : '○ AI 미연결 · 예시 자료만 가능';

  $('samples').innerHTML = SAMPLES.map((s) => `<button class="sample" data-sample="${s.id}">
      <div class="im" style="background-image:url(${s.files[0]})"></div><b>${esc(s.label)}</b><span>${esc(s.desc)}</span></button>`).join('');

  const drop = $('drop');
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); addFiles([...e.dataTransfer.files]); });
  $('fileIn').addEventListener('change', (e) => { addFiles([...e.target.files]); e.target.value = ''; });
  $('btnClear').onclick = () => { S.files = []; renderFiles(); };
  $('btnAnalyze').onclick = () => analyze(onApply);
  document.addEventListener('click', async (e) => {
    const sb = e.target.closest('[data-sample]');
    if (sb) { await loadSample(sb.dataset.sample); analyze(onApply); return; }
    const rm = e.target.closest('[data-rm]');
    if (rm) { S.files.splice(+rm.dataset.rm, 1); renderFiles(); }
  });
}

function addFiles(list) {
  for (const f of list) {
    const pdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
    if (!pdf && !f.type.startsWith('image/')) { toast(`${f.name}: 그림이나 PDF만 넣을 수 있습니다`); continue; }
    if (pdf && f.size > MAX_PDF) { toast(`${f.name}: PDF는 15MB까지 넣을 수 있습니다`); continue; }
    if (S.files.length >= MAX_FILES) { toast(`파일은 ${MAX_FILES}개까지 넣을 수 있습니다`); break; }
    S.files.push({ file: f, pdf, sample: null, url: pdf ? '' : URL.createObjectURL(f) });
  }
  renderFiles();
}
async function loadSample(id) {
  const s = SAMPLES.find((x) => x.id === id);
  S.files = await Promise.all(s.files.map(async (p) => {
    const blob = await (await fetch(p)).blob();
    const file = new File([blob], p.split('/').pop(), { type: 'image/svg+xml' });
    return { file, pdf: false, sample: id, url: p };
  }));
  renderFiles();
}
function renderFiles() {
  $('files').innerHTML = S.files.map((f, i) => `<div class="fchip">
      <div class="im" style="${f.url ? `background-image:url('${f.url}')` : ''}">${f.pdf ? '📄' : ''}</div>
      <div class="nm" title="${esc(f.file.name)}">${esc(f.file.name)}</div>
      <button data-rm="${i}" title="빼기">✕</button></div>`).join('');
  $('btnAnalyze').disabled = !S.files.length || S.busy;
  $('btnClear').hidden = !S.files.length;
}

const readDataURL = (file) => new Promise((ok, fail) => {
  const r = new FileReader();
  r.onload = () => ok(r.result); r.onerror = fail; r.readAsDataURL(file);
});

async function analyze(onApply) {
  if (!S.files.length || S.busy) return;
  const sampleId = S.files.every((f) => f.sample && f.sample === S.files[0].sample) ? S.files[0].sample : null;
  const sample = SAMPLES.find((s) => s.id === sampleId);
  // 서버 없는 웹 링크: 예시 자료만 미리 정리한 값으로 보여 준다
  if (!S.aiOn) {
    if (sample) { show(sample.result, 'sample', onApply, '이 링크에는 AI 서버가 연결되어 있지 않아, 예시 자료에 적힌 값을 미리 정리해 둔 결과를 보여 줍니다.'); return; }
    showMsg('warn', '지금 열린 웹 링크에는 AI 서버가 연결되어 있지 않아 직접 올린 파일은 분석할 수 없습니다. <b>예시 자료로 해 보기</b>로 체험하거나, 아래 1번 칸에 직접 입력해 주세요. (노트북에서 서버를 켜고 Claude 키를 넣으면 직접 올린 파일도 분석됩니다.)');
    return;
  }
  S.busy = true; renderFiles();
  const steps = ['파일을 읽는 중…', '용도·층수·면적을 찾는 중…', '출입구·주방·방 개수를 세는 중…', '견적 값으로 정리하는 중…'];
  let k = 0;
  $('aiProg').innerHTML = `<div class="prog"><div class="spin"></div><span id="progTxt">${steps[0]}</span></div>`;
  const tick = setInterval(() => { k = Math.min(k + 1, steps.length - 1); const el = $('progTxt'); if (el) el.textContent = steps[k]; }, 4000);
  try {
    const files = [];
    for (const f of S.files) files.push(f.pdf ? await readDataURL(f.file) : await shrinkImage(f.file, 1800));
    const input = {
      uses: Object.fromEntries(Object.entries(USES).map(([key, u]) => [key, u.name])),
      fileNames: S.files.map((f) => f.file.name),
    };
    const r = await callAI('quoteplan', input, null, { files, timeoutMs: 130000 });
    if (r.source === 'ai' && r.data) {
      if (!(r.data.floorArea > 0)) { showMsg('warn', `건물 도면으로 읽지 못했습니다. ${esc(r.data.notes || '')} 다른 파일을 넣거나 아래에 직접 입력해 주세요.`); return; }
      show(r.data, 'ai', onApply, `Claude가 ${S.files.length}개 파일을 읽었습니다 (${(r.ms / 1000).toFixed(1)}초).`);
    } else if (sample) {
      show(sample.result, 'sample', onApply, `AI 분석이 실패해서(${esc(reasonKo(r.reason))}) 예시 자료에 미리 정리한 값을 보여 줍니다.`);
    } else {
      showMsg('warn', `AI 분석이 실패했습니다(${esc(reasonKo(r.reason))}). 잠시 뒤 다시 하거나 아래 칸에 직접 입력해 주세요.`);
    }
  } catch {
    showMsg('warn', '파일을 읽지 못했습니다. 다른 파일로 다시 해 주세요.');
  } finally {
    clearInterval(tick);
    S.busy = false; renderFiles();
    if ($('aiProg').querySelector('.prog')) $('aiProg').innerHTML = '';
  }
}

function showMsg(kind, html) {
  $('aiProg').innerHTML = '';
  $('aiResult').hidden = false;
  $('aiResult').innerHTML = `<p class="${kind === 'warn' ? 'warn-box' : 'note'}" style="margin:0">${html}</p>`;
}

function valueText(field, v) {
  if (field === 'use') return USES[v]?.name || v;
  if (field === 'floorArea' || field === 'totalArea') return v ? `${Math.round(v).toLocaleString('ko-KR')}㎡` : '알 수 없음';
  if (field === 'windowless') return v ? '있음' : '없음';
  if (field === 'fireproof') return v ? '내화(콘크리트)' : '비내화(철골 등)';
  return String(v);
}

function show(d, source, onApply, lead) {
  $('aiProg').innerHTML = '';
  const ev = Object.fromEntries((d.evidence || []).map((e) => [e.field, e]));
  const rows = Object.keys(FIELD_KO).filter((f) => f in d).map((f) => {
    const e = ev[f];
    return `<tr><td>${FIELD_KO[f]}</td><td><b>${esc(valueText(f, d[f]))}</b>${f === 'use' && d.useText ? ` <span class="muted">(${esc(d.useText)})</span>` : ''}</td>
      <td class="basis">${e ? esc(e.basis) : '자료에 없음 → 기본값'}</td>
      <td>${e ? (e.sure ? '<span class="tag green">자료에 적힘</span>' : '<span class="tag amber">계산·추정</span>') : '<span class="tag">기본값</span>'}</td></tr>`;
  }).join('');
  $('aiResult').hidden = false;
  $('aiResult').innerHTML = `
    <div class="row" style="align-items:center;margin-bottom:8px">
      <b style="font-size:16px">${source === 'ai' ? '✅ AI가 읽은 정보' : '🗂 예시 자료의 값'}</b>
      ${d.buildingName ? `<span class="tag">${esc(d.buildingName)}</span>` : ''}
      ${(d.docKinds || []).map((k) => `<span class="tag accent">${esc(k)}</span>`).join('')}
    </div>
    <p class="muted" style="margin:0 0 8px">${lead}</p>
    <div style="overflow-x:auto"><table class="tbl"><thead><tr><th>항목</th><th>값</th><th>근거</th><th>확실도</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${d.missing?.length ? `<p class="warn-box" style="margin:10px 0 0">🔎 <b>현장 확인 필요</b>: ${d.missing.map(esc).join(' · ')}</p>` : ''}
    ${d.notes ? `<p class="muted" style="margin:8px 0 0">${esc(d.notes)}</p>` : ''}
    <div class="row" style="margin-top:12px;align-items:center">
      <span class="muted">아래 1번 칸에 채웠습니다(<span class="ai-badge">AI</span> 표시). 틀린 값만 고치면 견적이 바로 바뀝니다.</span>
      <button class="btn primary small" id="btnGoResult">견적 결과 보기 ↓</button>
    </div>`;
  $('btnGoResult').onclick = () => document.getElementById('resultCard').scrollIntoView({ behavior: 'smooth' });
  onApply(d, { source, docs: d.docKinds || [], missing: d.missing || [] });
}

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2600);
}
