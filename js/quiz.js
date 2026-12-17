// 주제 E · 생활 소방안전 퀴즈 교실 — 하루 5문제(날짜로 고정) → 해설 → 점수·연속 참여 일수
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const OX = ['O', 'X'];

// 문제 은행 30개 { c: 분류, q: 문제, o: 보기, a: 정답 번호, x: 해설 }
const BANK = [
  { c: '소화기', q: '소화기를 쓰는 순서로 맞는 것은?', o: ['안전핀 뽑기 → 노즐을 불 쪽으로 → 손잡이 꽉 누르기 → 빗자루 쓸듯 뿌리기', '손잡이 누르기 → 안전핀 뽑기 → 노즐 잡기 → 뿌리기', '노즐 잡기 → 손잡이 누르기 → 안전핀 뽑기 → 뿌리기', '소화기 흔들기 → 손잡이 누르기 → 바닥에 놓고 뿌리기'], a: 0, x: '안전핀을 먼저 뽑아야 손잡이가 눌립니다. 노즐은 불꽃이 아니라 불이 붙은 물체(불의 아래쪽)를 향해 쓸듯이 뿌립니다.' },
  { c: '소화기', q: '소화기 압력 게이지 바늘은 어디에 있어야 정상일까요?', o: ['초록색 칸', '왼쪽 빨간 칸', '오른쪽 빨간 칸', '어디든 상관없다'], a: 0, x: '초록색이 정상입니다. 왼쪽(압력 낮음)이나 오른쪽(압력 높음) 빨간 칸이면 교체하거나 점검을 받아야 합니다.' },
  { c: '소화기', q: '분말 소화기는 만든 지 몇 년이 지나면 바꾸는 것이 원칙일까요?', o: ['3년', '10년', '20년', '바꿀 필요 없다'], a: 1, x: '분말 소화기는 만든 지 10년이 지나면 교체하는 것이 원칙입니다. 몸통 라벨에서 제조 연월을 확인하세요.' },
  { c: '소화기', q: '소화기를 쓸 때 서는 위치로 알맞은 것은?', o: ['바람을 마주 보고 선다', '바람을 등지고 선다', '불 바로 앞 30cm까지 다가간다', '위치는 상관없다'], a: 1, x: '바람을 등지고 서야 소화 약제가 불 쪽으로 가고, 연기와 열이 내 쪽으로 오지 않습니다.' },
  { c: '소화기', q: '소화기는 어디에 두는 것이 좋을까요?', o: ['창고 깊숙한 곳', '눈에 잘 띄고 바로 꺼낼 수 있는 곳', '햇볕이 잘 드는 창가 높은 곳', '잠긴 캐비닛 안'], a: 1, x: '불이 나면 몇 초가 중요합니다. 출입구 근처처럼 누구나 바로 보고 꺼낼 수 있는 곳에 둡니다.' },
  { c: '소화기', q: '불길이 이미 천장까지 번졌다면 어떻게 해야 할까요?', o: ['소화기 두 개로 동시에 끈다', '물을 양동이로 붓는다', '끄려 하지 말고 바로 대피한다', '창문을 열어 연기를 뺀다'], a: 2, x: '소화기는 막 시작된 작은 불(초기 화재)에만 씁니다. 불이 천장에 닿았다면 바로 대피하고 119에 신고하세요.' },
  { c: '대피', q: '불이 난 것을 처음 봤을 때 가장 먼저 할 일은?', o: ['"불이야!" 크게 외쳐 주변에 알린다', '혼자 끝까지 끄려고 한다', '중요한 짐부터 챙긴다', '사진을 찍어 둔다'], a: 0, x: '먼저 큰 소리로 알리고 발신기(빨간 버튼)를 누르면 모두가 빨리 대피할 수 있습니다.' },
  { c: '대피', q: '불이 났을 때 빨리 내려가려면 엘리베이터를 타는 것이 좋다.', o: OX, a: 1, x: '엘리베이터는 정전으로 멈춰 갇힐 수 있고, 승강로가 연기 통로가 됩니다. 반드시 계단으로 대피합니다.' },
  { c: '대피', q: '연기가 찬 복도를 지날 때 알맞은 방법은?', o: ['똑바로 서서 뛴다', '젖은 천으로 코와 입을 막고 낮은 자세로 간다', '숨을 참고 천천히 걷는다', '창문을 모두 열면서 간다'], a: 1, x: '연기는 위로 올라가 바닥 쪽 공기가 비교적 깨끗합니다. 코와 입을 막고 벽을 짚으며 낮은 자세로 이동합니다.' },
  { c: '대피', q: '대피하다 닫힌 문을 열기 전에 확인할 것은?', o: ['문 손잡이가 뜨거운지(손등으로)', '문 색깔', '문에 붙은 안내문', '문 크기'], a: 0, x: '손잡이가 뜨거우면 문 너머에 불이 있다는 뜻입니다. 열지 말고 다른 길로 갑니다.' },
  { c: '대피', q: '집결지에 모인 뒤 할 일로 옳은 것은?', o: ['두고 온 물건을 가지러 다시 들어간다', '인원 확인을 받고 다시 들어가지 않는다', '그냥 집에 간다', '가까이 가서 구경한다'], a: 1, x: '누가 아직 안에 있는지 알아야 구조할 수 있습니다. 인원 확인을 받고, 절대 다시 들어가지 않습니다.' },
  { c: '대피', q: '아래층에 불이 나서 계단으로 내려갈 수 없다면?', o: ['엘리베이터를 탄다', '창문으로 뛰어내린다', '옥상이나 대피 공간으로 가서 구조를 요청한다', '연기 속으로 계속 내려간다'], a: 2, x: '내려갈 수 없으면 옥상이나 대피 공간으로 가서 문을 닫고 119에 위치를 알립니다.' },
  { c: '대피', q: '아파트 발코니의 "경량 칸막이"는 무엇일까요?', o: ['집을 받치는 튼튼한 벽', '발로 차서 깨고 옆집으로 피할 수 있는 얇은 벽', '창고 문', '장식용 벽'], a: 1, x: '경량 칸막이는 위급할 때 부수고 옆집으로 대피하도록 만든 얇은 벽입니다. 앞에 짐을 쌓지 마세요.' },
  { c: '대피', q: '화재 경보가 울렸는데 연기가 보이지 않는다면?', o: ['오작동이니 무시한다', '경보기를 끈다', '일단 대피하면서 상황을 확인한다', '소리를 줄이고 일을 계속한다'], a: 2, x: '불은 보이지 않는 곳에서 시작될 수 있습니다. 경보가 울리면 먼저 대피하고 확인은 그다음입니다.' },
  { c: '신고', q: '119에 신고할 때 가장 먼저, 정확히 말해야 하는 것은?', o: ['내 이름', '정확한 주소나 위치', '불이 난 원인', '건물 주인 이름'], a: 1, x: '소방차가 빨리 오려면 위치가 가장 중요합니다. 주소를 모르면 큰 건물·간판 이름을 말하세요.' },
  { c: '응급', q: '옷에 불이 붙었을 때 알맞은 행동은?', o: ['뛰어가서 물을 찾는다', '멈추고, 눕고, 구른다', '손으로 계속 털어 낸다', '옷을 벗으며 뛴다'], a: 1, x: '뛰면 바람 때문에 불이 커집니다. 그 자리에 멈춰 눕고 얼굴을 가린 채 굴러서 끕니다.' },
  { c: '주방', q: '식용유(기름)에 불이 붙었을 때 하면 안 되는 것은?', o: ['물을 붓는다', '가스 밸브를 잠근다', '뚜껑을 덮는다', 'K급 소화기를 쓴다'], a: 0, x: '기름불에 물을 부으면 기름이 튀면서 불이 크게 번집니다. 불을 끄고 뚜껑을 덮거나 K급 소화기를 씁니다.' },
  { c: '주방', q: '휴대용 가스레인지보다 큰 불판을 올려 쓰면 부탄 캔이 과열돼 터질 수 있다.', o: OX, a: 0, x: '큰 불판이 캔을 덮어 열이 빠지지 못하면 캔이 터질 수 있습니다. 받침보다 큰 불판은 쓰지 마세요.' },
  { c: '주방', q: '가스 냄새가 날 때 하면 안 되는 것은?', o: ['전등 스위치를 켠다', '창문을 연다', '가스 밸브를 잠근다', '밖으로 나가서 신고한다'], a: 0, x: '스위치를 켤 때 생기는 작은 불꽃으로도 폭발할 수 있습니다. 전기는 만지지 말고 환기 후 밖에서 신고합니다.' },
  { c: '전기', q: '콘센트 하나에 멀티탭으로 여러 기기를 꽂아 쓰면 과열로 불이 날 수 있다.', o: OX, a: 0, x: '한 콘센트에 많은 전기가 흐르면 전선이 뜨거워집니다. 전열기는 따로 꽂고 문어발 연결을 피하세요.' },
  { c: '전기', q: '전기 기구에서 불이 났을 때 알맞은 방법은?', o: ['물을 뿌린다', '차단기를 내리고 분말 소화기를 쓴다', '젖은 수건을 덮는다', '부채질을 한다'], a: 1, x: '물은 감전 위험이 있습니다. 먼저 차단기(전원)를 내리고 분말·이산화탄소 소화기를 씁니다.' },
  { c: '전기', q: '겨울철 전기난로를 쓰는 습관으로 옳은 것은?', o: ['난로 위에 빨래를 말린다', '주변 1m 안에 탈 물건을 두지 않고 외출할 땐 끈다', '켜 둔 채로 잠든다', '이불을 덮어 따뜻하게 한다'], a: 1, x: '난로 화재는 옷·이불·종이가 닿아서 많이 납니다. 주변을 비우고, 자리를 비울 땐 꼭 끕니다.' },
  { c: '생활', q: '담배꽁초를 버리는 방법으로 옳은 것은?', o: ['화분 흙에 꽂는다', '물로 완전히 끈 뒤 정해진 곳에 버린다', '일반 쓰레기통에 바로 버린다', '창밖으로 던진다'], a: 1, x: '불씨가 남은 꽁초는 몇 시간 뒤에도 불을 낼 수 있습니다. 물에 완전히 끄고 지정된 곳에 버립니다.' },
  { c: '시설', q: '비상구 앞에는 잠깐이라면 짐을 쌓아 두어도 괜찮다.', o: OX, a: 1, x: '비상구와 피난 통로는 언제나 비워 둬야 합니다. 잠깐 쌓은 짐이 대피를 막을 수 있습니다.' },
  { c: '시설', q: '방화문은 평소에 어떻게 두어야 할까요?', o: ['항상 닫아 둔다', '고임목으로 열어 둔다', '여름에만 닫는다', '상관없다'], a: 0, x: '방화문은 불과 연기가 번지는 것을 막는 문입니다. 닫혀 있어야 제 역할을 합니다.' },
  { c: '시설', q: '초록색 유도등의 달리는 사람 그림이 알려 주는 것은?', o: ['비상구(출구) 방향', '화장실', '엘리베이터', '금연 구역'], a: 0, x: '유도등은 정전이 돼도 켜져서 비상구 방향을 알려 줍니다. 초록 불빛을 따라가세요.' },
  { c: '시설', q: '스프링클러 헤드 바로 아래까지 짐을 쌓으면 불이 나도 물이 제대로 뿌려지지 않는다.', o: OX, a: 0, x: '헤드 아래가 막히면 물이 퍼지지 못합니다. 헤드 아래는 비워 두세요.' },
  { c: '시설', q: '주택에 꼭 갖춰야 하는 "주택용 소방시설"은?', o: ['스프링클러와 옥내소화전', '소화기와 단독경보형 감지기', '방화셔터와 비상방송', '없다'], a: 1, x: '주택에는 소화기와, 연기·열을 느끼면 스스로 울리는 단독경보형 감지기를 갖춰야 합니다.' },
  { c: '시설', q: '단독경보형 감지기는 어디에 다는 것이 맞을까요?', o: ['바닥', '천장', '문 손잡이', '창문 밖'], a: 1, x: '연기와 열은 위로 올라가므로 감지기는 천장에 답니다. 방과 거실마다 하나씩 다는 것이 좋습니다.' },
  { c: '시설', q: '옥내소화전으로 불을 끌 때 알맞은 인원은?', o: ['혼자', '두 명(한 명은 호스, 한 명은 밸브)', '다섯 명 이상', '관리자만 쓸 수 있다'], a: 1, x: '한 명이 호스를 불 쪽으로 펴서 잡고, 다른 한 명이 밸브를 엽니다. 물살이 세서 꼭 단단히 잡습니다.' },
];

// ---- 기록(이 기기)
const KEY = 'fg.quiz.v1';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
let rec = Object.assign({ last: null, streak: 0, best: 0, days: {} }, load());
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch { /* 무시 */ } };
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const shift = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };

// 날짜를 씨앗으로 섞어서 "오늘의 5문제"를 고정(같은 날은 누구나 같은 문제)
function seeded(seed) {
  let h = 2166136261;
  for (const ch of seed) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
}
function pick(n, seed) {
  const idx = BANK.map((_, i) => i);
  const rnd = seed ? seeded(seed) : Math.random;
  for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  return idx.slice(0, n);
}

let game = null; // { ids, k, answers:[], daily }

// ---------------- 화면 ----------------
function weekHTML() {
  const names = ['일', '월', '화', '수', '목', '금', '토'];
  return `<div class="week">${[-6, -5, -4, -3, -2, -1, 0].map((n) => {
    const d = new Date(); d.setDate(d.getDate() + n);
    const s = rec.days[ymd(d)];
    return `<div class="${n === 0 ? 'today' : ''}"><i class="${s != null ? 'on' : ''}">${s != null ? '✓' : ''}</i>${n === 0 ? '오늘' : names[d.getDay()]}</div>`;
  }).join('')}</div>`;
}
function streakNow() { return rec.last === ymd() || rec.last === shift(-1) ? rec.streak : 0; }

function home() {
  const done = rec.days[ymd()];
  const d = new Date();
  $('view').innerHTML = `<div class="hero2">
    <div class="ic">🧯</div>
    <h2>오늘의 5문제</h2>
    <div class="muted">${d.getMonth() + 1}월 ${d.getDate()}일 · 문제 은행 ${BANK.length}개 중 오늘 나오는 5문제</div>
    <div class="streak"><div><b>🔥 ${streakNow()}일</b><span>연속 참여</span></div><div><b>${rec.best}일</b><span>최고 기록</span></div><div><b>${Object.keys(rec.days).length}일</b><span>총 참여</span></div></div>
    ${weekHTML()}
    ${done != null
      ? `<p style="margin:0 0 12px">오늘은 이미 풀었어요 · <b>${done}/5점</b></p><div class="row" style="justify-content:center"><button class="btn primary" data-act="practice">연습 5문제 더 풀기</button><button class="btn" data-act="daily">오늘 문제 다시 보기</button></div>`
      : '<button class="btn primary block" data-act="daily" style="font-size:17px;padding:15px">시작하기 →</button>'}
  </div>`;
}

function start(daily) {
  game = { ids: daily ? pick(5, ymd()) : pick(5), k: 0, answers: [], daily: daily && rec.days[ymd()] == null };
  question();
}
function question() {
  const it = BANK[game.ids[game.k]];
  const ox = it.o === OX;
  // 보기 순서를 섞는다(O/X는 그대로). order[화면 번호] = 원래 보기 번호
  const order = it.o.map((_, i) => i);
  if (!ox) for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  game.order = order;
  $('view').innerHTML = `
    <div class="qhead"><span class="tag accent">${it.c}</span><b>${game.k + 1} / ${game.ids.length}</b>
      <div class="dots">${game.ids.map((_, i) => `<i class="${i < game.k ? (game.answers[i] ? 'ok' : 'ng') : i === game.k ? 'cur' : ''}"></i>`).join('')}</div></div>
    <div class="q">${ox ? '<span class="tag" style="margin-right:6px">O/X</span>' : ''}${esc(it.q)}</div>
    <div class="opts ${ox ? 'ox' : ''}">${order.map((oi, i) => `<button class="opt" data-opt="${oi}"><span class="k">${i + 1}</span>${esc(it.o[oi])}</button>`).join('')}</div>
    <div id="ex"></div>`;
}
function answer(i) {
  const it = BANK[game.ids[game.k]];
  const ok = i === it.a;
  game.answers[game.k] = ok;
  document.querySelectorAll('.opt').forEach((b) => {
    b.disabled = true;
    const n = +b.dataset.opt;
    if (n === it.a) b.classList.add('right');
    else if (n === i) b.classList.add('wrong');
  });
  const last = game.k === game.ids.length - 1;
  $('ex').innerHTML = `<div class="ex ${ok ? 'good' : 'bad'}"><b>${ok ? '⭕ 정답!' : `❌ 아쉬워요 — 정답은 ${it.o === OX ? it.o[it.a] : `${game.order.indexOf(it.a) + 1}번`}`}</b>${esc(it.x)}</div>
    <button class="btn primary block" data-act="${last ? 'finish' : 'next'}" style="margin-top:12px">${last ? '결과 보기' : '다음 문제 →'}</button>`;
  $('ex').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function finish() {
  const score = game.answers.filter(Boolean).length;
  if (game.daily) {
    const today = ymd();
    rec.days[today] = score;
    rec.streak = rec.last === shift(-1) ? rec.streak + 1 : rec.last === today ? rec.streak : 1;
    rec.last = today;
    rec.best = Math.max(rec.best, rec.streak);
    store();
  }
  const msg = score === 5 ? '완벽해요! 소방안전 박사 🎉' : score >= 3 ? '잘했어요! 틀린 문제만 다시 볼까요?' : '괜찮아요, 해설을 읽으면 금방 익숙해져요.';
  const wrong = game.ids.filter((_, i) => !game.answers[i]);
  $('view').innerHTML = `<div class="hero2">
    <div class="muted">${game.daily ? '오늘의 5문제 결과' : '연습 결과'}</div>
    <div class="score">${score}<small> / ${game.ids.length}</small></div>
    <p style="margin:0">${msg}</p>
    ${game.daily ? `<div class="streak"><div><b>🔥 ${streakNow()}일</b><span>연속 참여</span></div><div><b>${rec.best}일</b><span>최고 기록</span></div></div>${weekHTML()}` : '<div style="height:14px"></div>'}
    <div class="row" style="justify-content:center">
      <button class="btn primary" data-act="practice">연습 5문제 더</button>
      <button class="btn" data-act="home">처음으로</button>
    </div>
    ${wrong.length ? `<div class="review" style="margin-top:20px"><b>틀린 문제 다시 보기</b>${wrong.map((id) => {
      const it = BANK[id];
      return `<div class="rq"><b>${esc(it.q)}</b><span class="tag green">정답: ${esc(it.o === OX ? it.o[it.a] : it.o[it.a])}</span><div class="muted" style="margin-top:4px">${esc(it.x)}</div></div>`;
    }).join('')}</div>` : ''}
  </div>`;
  scrollTo({ top: 0, behavior: 'smooth' });
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.opt != null && !b.disabled) answer(+b.dataset.opt);
  else if (b.dataset.act === 'daily') start(true);
  else if (b.dataset.act === 'practice') start(false);
  else if (b.dataset.act === 'next') { game.k++; question(); scrollTo({ top: 0 }); }
  else if (b.dataset.act === 'finish') finish();
  else if (b.dataset.act === 'home') home();
});

home();
