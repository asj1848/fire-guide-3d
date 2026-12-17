// 주제 A 점검 항목 15개(공개된 소방시설 점검 안내를 참고해 쉬운 말로 다시 씀)
// need(z): 이 구역에 해당 설비가 있을 때만 항목을 보여 준다. target(z): 이 구역에서 볼 대상.
const always = () => true;
export const GROUPS = [
  { key: 'ext', name: '소화기', ic: '🧯', items: [
    { id: 'e1', t: '정해진 자리에 있고, 앞을 물건이 가리지 않는다', h: '소화기 표지 아래, 손이 바로 닿는 곳', need: (z) => z.ext.length > 0, target: (z) => z.ext.join(' · ') },
    { id: 'e2', t: '압력 게이지 바늘이 초록색 칸에 있다', h: '빨간 칸(낮음·높음)이면 교체·충전', need: (z) => z.ext.length > 0, target: (z) => z.ext.join(' · ') },
    { id: 'e3', t: '안전핀·호스·몸통에 파손·녹이 없고, 만든 지 10년이 안 됐다', h: '몸통 라벨의 제조 연월 확인', need: (z) => z.ext.length > 0, target: (z) => z.ext.join(' · ') },
  ] },
  { key: 'det', name: '감지기·수신기', ic: '📡', items: [
    { id: 'd1', t: '천장 감지기가 떨어지거나 덮개·테이프로 가려지지 않았다', h: '공사 후 씌운 덮개를 벗겼는지', need: always, target: (z) => `천장 감지기 약 ${z.detectors}개` },
    { id: 'd2', t: '수신기(화재 표시반)의 화재·고장 표시등이 꺼져 있다', h: '평상시엔 "교류전원"등만 켜짐', need: (z) => z.receiver, target: () => '수신기 1대' },
  ] },
  { key: 'alm', name: '발신기·경보', ic: '🔔', items: [
    { id: 'a1', t: '발신기(빨간 버튼) 앞이 비어 있고, 위치 표시등이 켜져 있다', h: '버튼 위 빨간 등', need: (z) => z.alarms > 0, target: (z) => `발신기 ${z.alarms}개` },
    { id: 'a2', t: '수신기 시험으로 경종(벨)이 울리는 것을 확인했다', h: '근무자에게 미리 알리고 시험', need: (z) => z.alarms > 0, target: (z) => `경종 ${z.alarms}개` },
  ] },
  { key: 'gui', name: '유도등', ic: '🟩', items: [
    { id: 'g1', t: '피난구 유도등(초록 사람 그림)이 모두 켜져 있다', h: '출입구·비상구 위', need: (z) => z.exits.length > 0, target: (z) => z.exits.map((e) => `${e.id} ${e.name}`).join(' · ') },
    { id: 'g2', t: '통로 유도등 화살표가 켜져 있고 가려지지 않았다', h: '복도 벽 아래쪽', need: always, target: () => '이 구역 통로' },
    { id: 'g3', t: '점검 버튼(줄)을 당기면 예비 전원으로 켜진다', h: '정전 때 20분 이상 켜져야 함', need: (z) => z.exits.length > 0 || z.corridor, target: () => '유도등 예비 전원' },
  ] },
  { key: 'spr', name: '스프링클러', ic: '💧', items: [
    { id: 's1', t: '헤드 아래 60cm 안에 물건이 없고, 헤드에 페인트·파손이 없다', h: '천장까지 쌓은 짐 주의', need: (z) => z.sprinkler, target: () => '천장 스프링클러 헤드' },
    { id: 's2', t: '알람밸브실 압력계가 정상 범위에 있다', h: '1차·2차 압력계 모두', need: (z) => z.valve, target: () => '알람밸브실' },
    { id: 's3', t: '제어밸브가 "열림"이고 잠금 장치가 걸려 있다', h: '닫혀 있으면 물이 안 나옴', need: (z) => z.valve, target: () => '제어밸브' },
  ] },
  { key: 'eva', name: '피난·방화', ic: '🚪', items: [
    { id: 'p1', t: '비상구·계단·피난 통로에 물건이 쌓여 있지 않다', h: '문 앞 1m는 항상 비우기', need: always, target: (z) => (z.exits.length ? z.exits.map((e) => e.id).join('·') + ' 앞과 통로' : '이 구역 통로') },
    { id: 'p2', t: '방화문이 닫혀 있고, 열었다 놓으면 스스로 닫힌다', h: '고임목·끈으로 열어 두지 않기', need: (z) => z.fireDoor, target: () => '방화문' },
  ] },
];
export const ITEMS = GROUPS.flatMap((g) => g.items.map((it) => ({ ...it, g: g.name, gk: g.key, ic: g.ic })));
export const ITEM = Object.fromEntries(ITEMS.map((x) => [x.id, x]));

/** 구역에 맞는 항목만(구역이 없으면 15개 전부) */
export const itemsFor = (zone) => (zone ? ITEMS.filter((it) => it.need(zone)) : ITEMS);

export const REC_KEY = 'fg.check.records';
export function loadRecords() { try { return JSON.parse(localStorage.getItem(REC_KEY)) || []; } catch { return []; } }

/** 아직 조치 안 된 이상 항목들 [{rec, item, a}] */
export function openIssues(records = loadRecords(), zoneId = null) {
  const out = [];
  for (const r of records) {
    if (zoneId && r.zoneId !== zoneId) continue;
    for (const [id, a] of Object.entries(r.answers || {})) if (a?.v === 'bad' && !a.fixedAt && ITEM[id]) out.push({ rec: r, item: ITEM[id], a });
  }
  return out;
}
