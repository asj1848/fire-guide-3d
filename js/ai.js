// 브라우저 → 서버(/api/ai) → Claude. 실패하면 예비(규칙) 결과로 바로 바꾼다.
// 결과: {data, source:'ai'|'rule', reason, ms}
// 서버는 둘 중 하나: 같은 주소의 로컬 서버(npm start) 또는 웹 링크용 AI 서버(config.js의 AI_BASE, Cloudflare Workers).
import { AI_BASE } from './config.js?v=2f26cb03';

const REASON_KO = {
  no_key: '키·로그인 없음', timeout: '시간 초과', network: '인터넷 연결 안 됨', auth: '키가 틀림', permission: '권한 없음',
  model_not_found: '모델 이름 틀림', rate_limit: '요청이 너무 많음', refusal: 'AI가 거절', not_json: '형식 오류', bad_format: '형식 검사 실패',
  too_long: '답이 너무 김', bad_request: '요청 오류', no_image: '사진 없음', offline: '서버 연결 안 됨', error: '알 수 없는 오류',
};
export const reasonKo = (r) => REASON_KO[r] || r || '';

const listeners = [];
export function onAILog(fn) { listeners.push(fn); }
const log = (e) => listeners.forEach((f) => f(e));

// 서버 없이(웹 링크·정적 호스팅) 열렸으면 /api/ai를 부르지 않고 바로 예비 결과를 쓴다
let serverless = false;
let base = ''; // /api/ai가 있는 곳('' = 같은 주소)
export function setServerless(v) { serverless = !!v; }

async function health(b) {
  try {
    const r = await fetch(`${b}/api/health`, { cache: 'no-store' });
    const j = r.ok ? await r.json() : null;
    return j?.ok === true && typeof j.ai === 'boolean' ? j : null;
  } catch { return null; }
}
/**
 * 어느 서버로 AI를 부를지 정한다. 로컬 서버가 있으면 그쪽, 없으면(웹 링크) AI_BASE의 AI 서버.
 * @returns {Promise<{server:boolean, ai:boolean}>} server: 같은 주소에 로컬 서버가 있는지(휴대폰 연동 등), ai: Claude를 쓸 수 있는지
 */
export async function checkAI() {
  const local = await health('');
  if (local && (local.ai || !AI_BASE)) { base = ''; serverless = false; return { server: true, ai: local.ai }; }
  const remote = AI_BASE ? await health(AI_BASE) : null;
  if (remote?.ai) { base = AI_BASE; serverless = false; return { server: !!local, ai: true }; }
  serverless = !local;
  return { server: !!local, ai: false };
}

export async function callAI(task, input, fallback, { image = null, files = undefined, timeoutMs = 30000 } = {}) {
  const t0 = performance.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let out;
  if (serverless) out = { ok: false, reason: 'offline' };
  else try {
    const res = await fetch(`${base}/api/ai`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task, input, image, files }), signal: ctrl.signal,
    });
    out = await res.json();
  } catch (e) {
    out = { ok: false, reason: e?.name === 'AbortError' ? 'timeout' : 'offline' };
  } finally {
    clearTimeout(timer);
  }
  const ms = Math.round(performance.now() - t0);
  if (out?.ok) {
    log({ task, source: 'ai', ms, model: out.model });
    return { data: out.data, source: 'ai', ms, model: out.model };
  }
  const data = typeof fallback === 'function' ? fallback() : fallback;
  log({ task, source: 'rule', ms, reason: out?.reason });
  return { data, source: 'rule', reason: out?.reason, ms };
}

/** 사진 파일 → 긴 변 maxPx로 줄인 JPEG dataURL */
export function shrinkImage(fileOrCanvas, maxPx = 1568) {
  return new Promise((resolve, reject) => {
    const draw = (img, w, h) => {
      const k = Math.min(1, maxPx / Math.max(w, h));
      const c = document.createElement('canvas');
      c.width = Math.round(w * k); c.height = Math.round(h * k);
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.88));
    };
    if (fileOrCanvas instanceof HTMLCanvasElement) { draw(fileOrCanvas, fileOrCanvas.width, fileOrCanvas.height); return; }
    const url = URL.createObjectURL(fileOrCanvas);
    const img = new Image();
    img.onload = () => { draw(img, img.naturalWidth, img.naturalHeight); URL.revokeObjectURL(url); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('그림을 열 수 없습니다')); };
    img.src = url;
  });
}
