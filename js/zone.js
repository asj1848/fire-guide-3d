// 구역 QR 화면: zone.html?z=Z1-05 — 벽에 붙은 QR을 찍으면 열린다.
// 이 구역의 설비·점검 상태·소화기 교체일·대피 방향을 자동으로 모아 보여 주고, 각 기능으로 구역 정보를 넘긴다.
import { SITE_NAME, FLOORS, ZONES, EXT, zoneFromURL, zoneEvac, zoneEquipment, extInfo, extOverrides, TODAY, iso } from './site.js?v=feedd4d5';
import { itemsFor, loadRecords, openIssues } from './checklist.js?v=feedd4d5';
import { ensureMe, mountMeChip } from './me.js?v=feedd4d5';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dateKo = (s) => { const [, m, d] = s.split('-'); return `${+m}월 ${+d}일`; };
const z = zoneFromURL();

if (!z) {
  // 구역 없이 열었을 때: 구역 고르기(시연용)
  $('view').innerHTML = `
    <section class="card">
      <h2>📱 구역 QR</h2>
      <p class="sub" style="margin:0 0 12px">현장에서는 구역 벽에 붙은 QR을 찍으면 그 구역 화면이 바로 열립니다. 여기서는 구역을 골라 QR을 찍은 것처럼 볼 수 있습니다.</p>
      ${FLOORS.map((f, fi) => `<h3 style="margin:14px 0 8px;font-size:15px">${esc(f.label)}</h3>
        <div class="zlist">${ZONES.filter((x) => x.floor === fi).map((x) => `<a href="zone.html?z=${x.id}">${esc(x.name)}<small>${x.id} · ${zoneEquipment(x).slice(0, 2).join(' · ')}</small></a>`).join('')}</div>`).join('')}
      <div class="row" style="margin-top:16px"><a class="btn primary" href="qr.html">🖨 구역 QR 스티커 인쇄</a></div>
    </section>`;
} else {
  render();
  ensureMe(); // 처음 찍은 휴대폰이면 작업자 등록 창
}


function render() {
  document.title = `${z.name} · 구역 QR`;
  $('title').textContent = `${z.name}`;
  const recs = loadRecords().filter((r) => r.zoneId === z.id).sort((a, b) => b.date.localeCompare(a.date) || b.savedAt - a.savedAt);
  const last = recs[0];
  const month = iso(TODAY).slice(0, 7);
  const doneThisMonth = recs.some((r) => r.date.startsWith(month));
  const issues = openIssues(undefined, z.id);
  const ov = extOverrides();
  const exts = EXT.filter((e) => e.zoneId === z.id).map((e) => ({ e, i: extInfo(e, ov) })).sort((a, b) => a.i.n - b.i.n);
  const soon = exts.filter((x) => x.i.n <= 30);
  const nItems = itemsFor(z).length;
  const ev = zoneEvac(z);
  const [go, alt] = ev.exits;
  const exitTxt = (e) => `<b>${esc(e.id)} ${esc(e.name)}</b> (걸어서 약 ${Math.round(e.d)}m)`;

  const alerts = [
    !doneThisMonth && `<div class="warn-box">🗓 이번 달 이 구역 자체점검이 아직 없습니다.</div>`,
    issues.length && `<div class="warn-box" style="background:var(--red-bg);border-color:#f3b4b4;color:#8a1c1c">🛠 조치 필요 ${issues.length}건 — ${issues.slice(0, 3).map((x) => `${x.item.ic} ${esc(x.a.memo || `${x.item.g} 이상`)}${x.a.units?.length ? `(${x.a.units.join(',')})` : ''}`).join(', ')}</div>`,
    soon.length && `<div class="warn-box" style="background:var(--red-bg);border-color:#f3b4b4;color:#8a1c1c">🧯 교체 30일 안 소화기 ${soon.length}대 — ${soon.map((x) => x.e.id).join(', ')}</div>`,
  ].filter(Boolean).join('');

  $('view').innerHTML = `
    <div class="zone-band">
      <span class="qr">QR ${z.id}</span><span class="zn">📍 ${esc(z.name)}</span>
      <span>${esc(z.floorLabel)} · ${esc(SITE_NAME)}</span>
      <span id="meChip"></span><span class="muted">📅 ${dateKo(iso(TODAY))}</span>
    </div>
    <div class="alerts">${alerts || '<div class="note">✅ 이 구역은 지금 알림이 없습니다.</div>'}</div>
    <section class="card">
      <h2 style="margin-bottom:8px">이 구역 소방설비</h2>
      <div class="equip">${zoneEquipment(z).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
      <p class="muted" style="margin:8px 0 0">면적 약 ${z.area.toLocaleString('ko-KR')}㎡ · 설비 대장(예시 데이터)에서 자동으로 불러옴</p>
    </section>
    <div class="acts">
      <div class="act a-a">
        <h3><span class="L">A</span>자체점검</h3>
        <div class="st">${last ? `마지막 점검 <b>${dateKo(last.date)}</b> · ${esc(last.who || '-')}` : '아직 이 구역 점검 기록이 없습니다.'}<br>
          ${doneThisMonth ? '<span class="tag green">이번 달 완료</span>' : '<span class="tag amber">이번 달 필요</span>'} ${issues.length ? `<span class="tag red">조치 필요 ${issues.length}</span>` : ''}</div>
        <a class="btn" href="check.html?zone=${z.id}">✅ 이 구역 점검 시작 (${nItems}개 항목)</a>
      </div>
      <div class="act a-b">
        <h3><span class="L">B</span>소화기 ${exts.length}대</h3>
        <div class="st">${exts.length ? exts.map((x) => `${x.e.id} <span class="tag ${x.i.lv}">${x.i.n < 0 ? `${-x.i.n}일 지남` : x.i.n > 365 ? `${(x.i.n / 365).toFixed(1)}년 남음` : `D-${x.i.n}`}</span>`).join('<br>') : '이 구역에는 소화기가 없습니다. 가까운 구역 소화기를 확인하세요.'}</div>
        <a class="btn" href="extmap.html?zone=${z.id}">🗺 지도에서 위치 보기</a>
      </div>
      <div class="act a-c">
        <h3><span class="L">C</span>대피 방향</h3>
        <div class="st">${go ? `🚪 ${exitTxt(go)}로 나가세요${ev.assembly ? `<br>⛳ 밖에서는 <b>${esc(ev.assembly.name)}</b>` : ''}${alt ? `<br>막혔을 때: ${exitTxt(alt)}` : ''}` : '비상구 정보가 없습니다.'}<br>불이 나면 엘리베이터 금지 · 낮은 자세로</div>
        ${z.floor === 0 ? `<a class="btn primary" href="phone.html?zone=${z.id}">📱 휴대폰 대피 안내 (지도·길 안내)</a> <a class="btn" href="fire.html?zone=${z.id}">🔥 3D 대피 경로 보기</a>` : '<span class="muted">2층은 계단으로 1층에 내려가 대피합니다.</span>'}
      </div>
      <div class="act a-d">
        <h3><span class="L">D</span>설비 견적</h3>
        <div class="st">건물 대장(용도·면적·층수·출입구)을 넣은 채로 견적 계산기를 엽니다. 설비를 늘리거나 바꿀 때.</div>
        <a class="btn" href="quote.html?zone=${z.id}">🧮 이 건물 정보로 견적</a>
      </div>
    </div>
    <p class="muted" style="text-align:center;margin-top:14px"><a href="zone.html">다른 구역 보기</a> · <a href="qr.html">QR 스티커 인쇄</a></p>`;
  mountMeChip($('meChip'));
}
