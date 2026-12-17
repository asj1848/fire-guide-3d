// 작업자(나) 정보 — 휴대폰에서 처음 한 번만 이름·소속을 적으면, 이후 어떤 구역 QR을 찍어도
// 점검자·기록자 칸이 자동으로 채워진다. (이 기기에만 저장. 실제 운영에서는 회사 로그인·사원증으로 바꿀 수 있다)
const KEY = 'fg.me.v1';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function getMe() {
  try { const m = JSON.parse(localStorage.getItem(KEY)); return m?.name ? m : null; } catch { return null; }
}
export function setMe(m) {
  try { localStorage.setItem(KEY, JSON.stringify({ name: m.name.trim(), team: (m.team || '').trim() })); } catch { /* 저장 못 해도 이번 화면에서는 쓴다 */ }
  listeners.forEach((f) => f(getMe() || m));
}
const listeners = [];
export function onMeChange(fn) { listeners.push(fn); }
export const meLabel = (m) => (m ? `${m.name}${m.team ? ` · ${m.team}` : ''}` : '');

/** 등록 창을 띄워 이름을 받는다. 이미 있으면 그대로 돌려준다(force면 다시 묻기) */
export function ensureMe({ force = false, reason = '' } = {}) {
  const cur = getMe();
  if (cur && !force) return Promise.resolve(cur);
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-bg';
    wrap.innerHTML = `<form class="modal" autocomplete="on">
      <h3>👷 작업자 등록${cur ? ' 바꾸기' : ''}</h3>
      <p class="muted">${reason || '이 휴대폰에서 처음 한 번만 적으면, 이후 구역 QR을 찍을 때마다 점검자가 자동으로 들어갑니다.'}</p>
      <label class="field"><span>이름</span><input class="input" name="name" required maxlength="20" placeholder="예: 김민수" value="${esc(cur?.name || '')}"></label>
      <label class="field"><span>소속(선택)</span><input class="input" name="team" maxlength="20" placeholder="예: 시설팀" value="${esc(cur?.team || '')}"></label>
      <div class="row" style="justify-content:flex-end">${cur ? '<button type="button" class="btn" data-x>취소</button>' : ''}<button class="btn primary">저장</button></div>
    </form>`;
    document.body.append(wrap);
    const f = wrap.querySelector('form');
    setTimeout(() => f.name.focus(), 50);
    wrap.querySelector('[data-x]')?.addEventListener('click', () => { wrap.remove(); resolve(cur); });
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const m = { name: f.name.value.trim(), team: f.team.value.trim() };
      if (!m.name) return;
      setMe(m); wrap.remove(); resolve(m);
    });
  });
}

/** "👷 김민수 · 시설팀 (바꾸기)" 작은 표시. 누르면 바꾸기 */
export function mountMeChip(el) {
  const draw = () => {
    const m = getMe();
    el.innerHTML = m ? `👷 <b>${esc(meLabel(m))}</b> <button type="button" class="link">바꾸기</button>` : '👷 <button type="button" class="link">작업자 등록</button>';
    el.querySelector('button').onclick = () => ensureMe({ force: true });
  };
  draw(); onMeChange(draw);
}
