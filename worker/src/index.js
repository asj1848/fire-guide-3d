// 웹 링크(GitHub Pages)용 AI 서버 — Cloudflare Workers
// 화면(브라우저) → 이 서버(/api/ai) → Claude. 키(CLAUDE_API_KEY)는 Cloudflare의 비밀 값에만 두고 브라우저로 보내지 않는다.
// claude.js는 로컬 서버와 같은 파일이다(배포 스크립트가 프로젝트 맨 위의 claude.js를 이 폴더로 복사한다).
import { runClaude, TASKS, readAttachments } from './claude.js';

const DEFAULT_ORIGINS = 'https://asj1848.github.io,http://localhost:3210';
const MAX_BODY = 32_000_000; // 도면 그림·PDF 최대 4개

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = req.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(',').map((s) => s.trim()).filter(Boolean);
    const okOrigin = allowed.includes(origin);
    const cors = okOrigin
      ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' }
      : { Vary: 'Origin' };
    const json = (status, body) => new Response(JSON.stringify(body), {
      status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors },
    });
    const aiOn = !!env.CLAUDE_API_KEY && env.AI !== 'off';

    if (req.method === 'OPTIONS') return new Response(null, { status: okOrigin ? 204 : 403, headers: cors });
    if (url.pathname === '/' || url.pathname === '/api/health') return json(200, { ok: true, ai: aiOn });
    if (url.pathname !== '/api/ai') return json(404, { ok: false, reason: 'not_found' });
    if (req.method !== 'POST') return json(405, { ok: false, reason: 'method' });
    if (!okOrigin) return json(403, { ok: false, reason: 'origin' });
    if (!aiOn) return json(200, { ok: false, reason: 'no_key' });

    if (env.AI_LIMIT) {
      const { success } = await env.AI_LIMIT.limit({ key: req.headers.get('CF-Connecting-IP') || 'unknown' });
      if (!success) return json(429, { ok: false, reason: 'rate_limit' });
    }
    if (Number(req.headers.get('Content-Length') || 0) > MAX_BODY) return json(413, { ok: false, reason: 'too_long' });

    let b;
    try { b = await req.json(); } catch { return json(400, { ok: false, reason: 'bad_request' }); }
    if (!b || !TASKS[b.task] || typeof b.input !== 'object' || b.input === null) return json(400, { ok: false, reason: 'bad_request' });
    const att = readAttachments(b);
    if (att.error) return json(400, { ok: false, reason: att.error });

    const started = Date.now();
    const out = await runClaude({ key: env.CLAUDE_API_KEY, model: env.CLAUDE_MODEL || '', task: b.task, input: b.input, image: att.image, files: att.files });
    console.log(`[AI] ${b.task} → ${out.ok ? 'ok' : out.reason} (${Date.now() - started} ms)`);
    return json(200, out);
  },
};
