// Claude AI 호출(서버 전용). 키는 브라우저로 절대 보내지 않는다.
// 실패하면 {ok:false, reason}을 돌려주고, 화면은 예비(규칙 기반) 결과를 쓴다.
import Anthropic from '@anthropic-ai/sdk';
// Node 전용 모듈은 쓰지 않는다: 같은 파일을 로컬 서버(server.js)와 웹 링크용 AI 서버(worker/)가 함께 쓴다.

export const DEFAULT_MODEL = 'claude-opus-5-5';
const TIMEOUT_MS = { floorplan: 90000, quoteplan: 120000, default: 25000 };

const SYSTEM = [
  '너는 공장 화재 대피 안내 시스템의 AI다.',
  '입력 JSON에 있는 사실·숫자만 쓰고, 없는 설비·거리·통계를 지어내지 않는다.',
  '대피 경로 자체는 프로그램이 계산한 값이 정답이다. 경로를 바꾸거나 다른 출구를 권하지 않는다.',
  '짧고 분명한 명령형 문장으로, 겁주지 않고 침착하게 쓴다.',
  '지정한 JSON 형식으로만 답한다.',
].join(' ');

const str = { type: 'string' };
const numT = { type: 'number' };
const arr = (items) => ({ type: 'array', items });
const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const len = (s, max) => typeof s === 'string' && s.trim().length > 0 && [...s].length <= max;

const OBJ_ENUM = ['cnc', 'press', 'conveyor', 'robot', 'rack', 'pallet', 'forklift', 'desk', 'table', 'locker', 'workbench', 'drums', 'tank', 'elevator', 'column', 'cabinet'];

export const TASKS = {
  // ① 배치도 사진 → 배치도 JSON
  floorplan: {
    instruction: [
      '첨부한 공장(또는 건물 한 층) 평면도를 읽고 배치도 JSON을 만들어라.',
      '좌표 단위는 m, 건물 왼쪽 위 모서리가 (0,0), x는 오른쪽, z는 아래쪽이다. 축척 표시가 없으면 일반 공장 크기(가로 40~80m)로 추정하라.',
      'walls: 벽 선분(바깥 벽 4개 포함, 방 칸막이). doors: 안쪽 벽의 문 중심점. exits: 바깥으로 나가는 비상구·출입구(바깥 벽 위의 점).',
      'objects: 통행을 막는 설비·가구. type은 정해진 값 중 하나, x,z는 중심, w는 x방향 길이, d는 z방향 길이, name은 한국어 이름(예: "CNC 1호기").',
      'safety: 소화기(extinguisher)·옥내소화전(hydrant)·발신기(alarm) 위치. zones: 구역 이름과 사각형. lanes: 주 통로 중심선.',
      'assembly: 건물 밖 집결지(보이지 않으면 정문 앞 7m 지점 하나). 확실하지 않은 것은 넣지 말고 notes에 적어라.',
    ].join(' '),
    schema: obj({
      name: str, width: numT, depth: numT,
      walls: arr(obj({ x1: numT, z1: numT, x2: numT, z2: numT })),
      doors: arr(obj({ x: numT, z: numT, name: str })),
      exits: arr(obj({ id: str, name: str, x: numT, z: numT })),
      objects: arr(obj({ type: { type: 'string', enum: OBJ_ENUM }, name: str, x: numT, z: numT, w: numT, d: numT })),
      safety: arr(obj({ type: { type: 'string', enum: ['extinguisher', 'hydrant', 'alarm'] }, x: numT, z: numT })),
      zones: arr(obj({ name: str, x: numT, z: numT, w: numT, d: numT })),
      lanes: arr(obj({ x1: numT, z1: numT, x2: numT, z2: numT })),
      assembly: arr(obj({ name: str, x: numT, z: numT })),
      notes: str,
    }),
    check: (o) => Number(o.width) > 0 && Number(o.depth) > 0 && Array.isArray(o.exits) && o.exits.length > 0,
    maxTokens: 16000,
    effort: 'medium',
  },
  // ⑦ 건물 도면·건축물대장(그림·PDF 여러 개) → 소화설비 견적 입력값(주제 D)
  quoteplan: {
    instruction: [
      '첨부한 건물 자료(평면도·배치도·건축물대장·현황 사진 등, 여러 개일 수 있음)를 함께 읽고 소화설비 견적에 필요한 값을 JSON으로 정리하라.',
      'use는 주된 용도를 uses 목록의 키 하나로 고른다(근린생활시설 음식점=food, 카페·소매점=shop, 업무시설=office, 학원·교육연구=academy, 숙박=lodging, 공장=factory, 창고=storage). useText에는 자료에 적힌 용도 원문을 쓴다.',
      'floorArea는 한 층 바닥면적(㎡). 층마다 다르면 가장 넓은 층. 건축물대장의 층별 면적이 있으면 그것을, 없으면 도면 치수(가로×세로)로 계산한다. 평으로만 적혀 있으면 ㎡로 바꾼다(1평=3.3058㎡).',
      'totalArea는 자료에 적힌 연면적(㎡), 없으면 0. above·below는 지상·지하 층수(도면 한 장뿐이고 층수 표시가 없으면 1, 0).',
      'exits는 한 층에서 밖이나 계단으로 나가는 출입구·계단 수, kitchens는 조리 공간(주방·조리실) 수, boilers는 건물 전체의 보일러실·기계실·전기실 수, rooms는 한 층에서 벽으로 나뉜 방·실 수(복도·계단 제외, 모르면 0).',
      'windowless는 창문이 없거나 아주 작은 층이 보이면 true. fireproof는 철근콘크리트·내화 구조면 true, 철골·샌드위치 패널·목조면 false, 알 수 없으면 true.',
      'evidence에는 값마다 field(위 키 이름), value(사람이 읽는 값), basis(어느 자료의 어디를 보고 정했는지, 40자 이내), sure(자료에 직접 적혀 있으면 true, 추정·계산이면 false)를 쓴다.',
      'missing에는 자료로 알 수 없어 현장 확인이 필요한 것을 짧게 적는다. 자료에 없는 값은 지어내지 말고 가장 보수적으로 추정한 뒤 sure=false로 표시한다.',
      '건물 자료가 아닌 그림이면 floorArea를 0으로 두고 notes에 그 이유를 쓴다.',
    ].join(' '),
    schema: obj({
      docKinds: arr(str), buildingName: str,
      use: { type: 'string', enum: ['food', 'shop', 'office', 'academy', 'lodging', 'factory', 'storage'] }, useText: str,
      floorArea: numT, totalArea: numT, above: numT, below: numT, exits: numT, kitchens: numT, boilers: numT, rooms: numT,
      windowless: { type: 'boolean' }, fireproof: { type: 'boolean' },
      evidence: arr(obj({ field: str, value: str, basis: str, sure: { type: 'boolean' } })),
      missing: arr(str), notes: str,
    }),
    check: (o) => Number(o.floorArea) >= 0 && Number(o.floorArea) < 500000 && Number(o.above) >= 0 && Number(o.above) <= 200
      && Number(o.below) >= 0 && Number(o.below) <= 30 && Array.isArray(o.evidence) && Array.isArray(o.missing),
    maxTokens: 8000,
    effort: 'medium',
  },
  // ② 경로 단계 → 사람이 알아듣기 쉬운 안내문(언어 선택)
  guide: {
    instruction: [
      'route.steps는 프로그램이 계산한 대피 경로 단계다(turn: start/straight/left/right/slight-left/slight-right/back/exit, meters, compass, landmark).',
      'lang 언어로 안내문을 써라(ko 한국어, en 영어, zh 중국어 간체, vi 베트남어). 설비 이름은 그 언어로 자연스럽게 옮겨라.',
      'steps는 입력 단계 수와 같은 개수(마지막은 비상구 나가기) + 마지막에 집결지 이동 1줄. 각 줄 ≤ 45자.',
      'title ≤ 30자(비상구 id와 총 거리 포함). caution ≤ 70자: 연기(smokeOnPath>0)나 막힌 출구(closedExits)가 있으면 그것을, 없으면 엘리베이터 금지·걷기를 말하라.',
    ].join(' '),
    schema: obj({ title: str, steps: arr(str), caution: str }),
    check: (o, input) => len(o.title, 40) && len(o.caution, 90) && Array.isArray(o.steps)
      && o.steps.length >= 2 && o.steps.length <= (input.route?.steps?.length ?? 20) + 2 && o.steps.every((s) => len(s, 70)),
    maxTokens: 2000,
    effort: 'low',
  },
  // ③ 화재 상황 → 4개 언어 안내 방송
  announce: {
    instruction: [
      '공장 전체 비상 안내 방송문을 4개 언어로 써라. fires는 불난 구역, closedExits는 막힌 비상구, plan은 구역별로 프로그램이 정한 대피 비상구다.',
      'ko ≤ 150자, en ≤ 260자, zh ≤ 110자, vi ≤ 260자. 불난 곳, 막힌 비상구, 엘리베이터 금지, 낮은 자세, 초록 화살표·QR 안내를 따르라는 말을 넣어라.',
    ].join(' '),
    schema: obj({ ko: str, en: str, zh: str, vi: str }),
    check: (o) => len(o.ko, 170) && len(o.en, 300) && len(o.zh, 130) && len(o.vi, 300),
    maxTokens: 2000,
    effort: 'low',
  },
  // ④ 점검 숫자 → 안전 점검 보고서
  inspect: {
    instruction: [
      'metrics는 프로그램이 계산한 배치도 점검 숫자다. 이 숫자만 근거로 한국어 안전 점검 보고서를 써라.',
      'grade는 A(양호)~D(위험). issues는 중요한 순서로 최대 6개: level("위험"|"주의"|"참고"), title ≤ 20자, detail ≤ 80자(숫자 포함), action ≤ 60자.',
      'summary ≤ 100자. note에는 "참고용 자동 점검이며 실제 판단은 법령과 전문가 점검을 따른다"는 뜻을 넣어라.',
    ].join(' '),
    schema: obj({
      grade: { type: 'string', enum: ['A', 'B', 'C', 'D'] }, summary: str,
      issues: arr(obj({ level: { type: 'string', enum: ['위험', '주의', '참고'] }, title: str, detail: str, action: str })),
      note: str,
    }),
    check: (o) => len(o.summary, 130) && Array.isArray(o.issues) && o.issues.length <= 8
      && o.issues.every((i) => len(i.title, 30) && len(i.detail, 120) && len(i.action, 90)) && len(o.note, 160),
    maxTokens: 3000,
    effort: 'low',
  },
  // ⑥ 화재감지기 숫자 → 진짜 불인지 판단
  detect: {
    instruction: [
      '공장 천장 복합형 화재감지기(연기 %/m, 온도 ℃) 값이다. flagged는 경고·경보 감지기, neighbors는 그 주변 정상 감지기, limits는 기준값이다.',
      '진짜 화재(fire), 오작동·일시적 요인(false_alarm: 먼지·수증기·용접 연기 등 한 개만 튐), 지켜보기(watch) 중 하나로 판단하라.',
      '여러 감지기가 함께 오르거나 열과 연기가 같이 오르면 화재 쪽이다. 사람 목숨이 걸렸으니 애매하면 fire로 판단한다.',
      'confidence 0~1, sensorIds는 판단 근거 감지기 id, zone은 구역 이름, reason ≤ 80자(숫자 근거 포함), action ≤ 50자.',
    ].join(' '),
    schema: obj({
      verdict: { type: 'string', enum: ['fire', 'false_alarm', 'watch'] }, confidence: numT,
      sensorIds: arr(str), zone: str, reason: str, action: str,
    }),
    check: (o, input) => len(o.reason, 110) && len(o.action, 70) && typeof o.zone === 'string'
      && Number(o.confidence) >= 0 && Number(o.confidence) <= 1 && Array.isArray(o.sensorIds)
      && o.sensorIds.every((id) => [...(input.flagged || []), ...(input.neighbors || [])].some((s) => s.id === id)),
    maxTokens: 1500,
    effort: 'low',
  },
  // ⑤ 화재 대피 훈련 시나리오
  drill: {
    instruction: [
      'candidates는 불이 날 수 있는 설비 후보 목록이다. 그중 하나(fireId)를 골라 현실적인 공장 화재 대피 훈련 시나리오를 한국어로 만들어라.',
      'title ≤ 24자, cause ≤ 20자(그 설비에 맞는 원인), spread는 slow|normal|fast, briefing ≤ 120자, checkpoints는 정확히 4개, 각 ≤ 30자.',
    ].join(' '),
    schema: obj({
      title: str, fireId: str, cause: str, spread: { type: 'string', enum: ['slow', 'normal', 'fast'] },
      briefing: str, checkpoints: arr(str),
    }),
    check: (o, input) => len(o.title, 30) && len(o.cause, 30) && len(o.briefing, 160)
      && Array.isArray(o.checkpoints) && o.checkpoints.length === 4 && o.checkpoints.every((c) => len(c, 40))
      && (input.candidates || []).some((c) => c.id === o.fireId),
    maxTokens: 1500,
    effort: 'low',
  },
};

let cachedClient = null;
let cachedKey = '';
function getClient(key) {
  if (cachedClient && cachedKey === (key || '')) return cachedClient;
  // .env에 키가 있으면 그 키를, 없으면 ANTHROPIC_API_KEY 또는 `ant auth login` 로그인을 쓴다.
  cachedClient = key ? new Anthropic({ apiKey: key, maxRetries: 0 }) : new Anthropic({ maxRetries: 0 });
  cachedKey = key || '';
  return cachedClient;
}

/**
 * 요청 본문의 첨부(dataURL)를 Claude에 넣을 형태로 바꾼다.
 * @returns {{image, files} | {error:'no_image'}}
 */
const IMG = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/;
const IMG_OR_PDF = /^data:(image\/(?:png|jpeg|webp|gif)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/;
export function readAttachments(b) {
  let image = null;
  const files = [];
  if (b.task === 'floorplan') {
    const m = typeof b.image === 'string' && b.image.match(IMG);
    if (!m) return { error: 'no_image' };
    image = { mediaType: m[1], data: m[2] };
  }
  if (b.task === 'quoteplan') {
    for (const f of Array.isArray(b.files) ? b.files.slice(0, 4) : []) {
      const m = typeof f === 'string' && f.match(IMG_OR_PDF);
      if (m) files.push({ mediaType: m[1], data: m[2] });
    }
    if (!files.length) return { error: 'no_image' };
  }
  return { image, files };
}

/**
 * @returns {Promise<{ok:true, data, model} | {ok:false, reason}>}
 */
export async function runClaude({ key, model, task, input, image, files = [] }) {
  const t = TASKS[task];
  if (!t) return { ok: false, reason: 'bad_task' };
  let client;
  try { client = getClient(key); } catch { return { ok: false, reason: 'no_key' }; }
  const content = [];
  // 첨부(그림·PDF)는 글보다 먼저 넣는다
  for (const f of image ? [image, ...files] : files) {
    if (f.mediaType === 'application/pdf') content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: f.data } });
    else content.push({ type: 'image', source: { type: 'base64', media_type: f.mediaType, data: f.data } });
  }
  content.push({ type: 'text', text: `${t.instruction}\n입력 JSON:\n${JSON.stringify(input)}` });
  const params = {
    model: model || DEFAULT_MODEL,
    max_tokens: t.maxTokens,
    system: SYSTEM,
    output_config: { effort: t.effort, format: { type: 'json_schema', schema: t.schema } },
    messages: [{ role: 'user', content }],
  };
  const opts = { timeout: TIMEOUT_MS[task] || TIMEOUT_MS.default };
  try {
    let res;
    try {
      // 안전 분류기가 거절하면 서버가 다른 모델로 이어서 처리(server-side fallback)
      res = await client.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, opts);
    } catch (e) {
      if (!(e instanceof Anthropic.BadRequestError)) throw e;
      res = await client.messages.create(params, opts); // 이 기능을 못 쓰는 환경이면 일반 호출
    }
    if (res.stop_reason === 'refusal') return { ok: false, reason: 'refusal' };
    if (res.stop_reason === 'max_tokens') return { ok: false, reason: 'too_long' };
    const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    let data;
    try { data = JSON.parse(text); } catch { return { ok: false, reason: 'not_json' }; }
    let good = false;
    try { good = !!t.check(data, input); } catch { good = false; }
    if (!good) return { ok: false, reason: 'bad_format' };
    return { ok: true, data, model: res.model };
  } catch (e) {
    if (e instanceof Anthropic.APIConnectionTimeoutError) return { ok: false, reason: 'timeout' };
    if (e instanceof Anthropic.AuthenticationError) return { ok: false, reason: 'auth' };
    if (e instanceof Anthropic.PermissionDeniedError) return { ok: false, reason: 'permission' };
    if (e instanceof Anthropic.NotFoundError) return { ok: false, reason: 'model_not_found' };
    if (e instanceof Anthropic.RateLimitError) return { ok: false, reason: 'rate_limit' };
    if (e instanceof Anthropic.BadRequestError) return { ok: false, reason: 'bad_request' };
    if (e instanceof Anthropic.APIConnectionError) return { ok: false, reason: 'network' };
    if (e instanceof Anthropic.APIError) return { ok: false, reason: `api_error_${e.status ?? ''}` };
    if (/api.?key|credential|auth/i.test(String(e?.message))) return { ok: false, reason: 'no_key' };
    return { ok: false, reason: 'error' };
  }
}
