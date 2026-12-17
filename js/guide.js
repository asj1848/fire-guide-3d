// 예비(규칙 기반) 문장: AI가 안 될 때(키 없음·인터넷 끊김·오류) 바로 쓰는 4개 언어 안내.
// AI 결과와 같은 모양으로 만들어서 화면은 어느 쪽인지 신경 쓰지 않게 한다.

export const LANGS = { ko: '한국어', en: 'English', zh: '中文', vi: 'Tiếng Việt' };
export const SPEECH_LANG = { ko: 'ko-KR', en: 'en-US', zh: 'zh-CN', vi: 'vi-VN' };

const COMPASS = {
  ko: { E: '동', SE: '남동', S: '남', SW: '남서', W: '서', NW: '북서', N: '북', NE: '북동' },
  en: { E: 'east', SE: 'southeast', S: 'south', SW: 'southwest', W: 'west', NW: 'northwest', N: 'north', NE: 'northeast' },
  zh: { E: '东', SE: '东南', S: '南', SW: '西南', W: '西', NW: '西北', N: '北', NE: '东北' },
  vi: { E: 'đông', SE: 'đông nam', S: 'nam', SW: 'tây nam', W: 'tây', NW: 'tây bắc', N: 'bắc', NE: 'đông bắc' },
};
export const TYPE_NAMES = {
  en: { cnc: 'CNC machine', press: 'press', conveyor: 'conveyor', robot: 'robot cell', rack: 'storage rack', pallet: 'pallets', forklift: 'forklift', desk: 'desks', table: 'meeting table', locker: 'lockers', workbench: 'workbench', drums: 'chemical drums', tank: 'storage tank', elevator: 'freight lift', column: 'pillar', cabinet: 'tool cabinet' },
  zh: { cnc: '数控机床', press: '冲压机', conveyor: '传送带', robot: '机器人工位', rack: '货架', pallet: '托盘', forklift: '叉车', desk: '办公桌', table: '会议桌', locker: '储物柜', workbench: '工作台', drums: '化学品桶', tank: '储罐', elevator: '货梯', column: '柱子', cabinet: '工具柜' },
  vi: { cnc: 'máy CNC', press: 'máy dập', conveyor: 'băng chuyền', robot: 'khu robot', rack: 'kệ hàng', pallet: 'pallet', forklift: 'xe nâng', desk: 'bàn làm việc', table: 'bàn họp', locker: 'tủ đồ', workbench: 'bàn thao tác', drums: 'thùng hóa chất', tank: 'bồn chứa', elevator: 'thang hàng', column: 'cột', cabinet: 'tủ dụng cụ' },
};

const T = {
  ko: {
    start: (s, c, lm) => `${c}쪽으로 ${s.meters}m 가세요${lm ? ` (${lm} 옆)` : ''}`,
    straight: (s, c, lm) => `그대로 ${s.meters}m 직진하세요${lm ? ` (${lm} 옆)` : ''}`,
    left: (s, c, lm) => `왼쪽으로 돌아 ${s.meters}m 가세요${lm ? ` (${lm} 옆)` : ''}`,
    right: (s, c, lm) => `오른쪽으로 돌아 ${s.meters}m 가세요${lm ? ` (${lm} 옆)` : ''}`,
    'slight-left': (s, c, lm) => `왼쪽으로 비스듬히 ${s.meters}m 가세요${lm ? ` (${lm} 옆)` : ''}`,
    'slight-right': (s, c, lm) => `오른쪽으로 비스듬히 ${s.meters}m 가세요${lm ? ` (${lm} 옆)` : ''}`,
    back: (s) => `뒤로 돌아 ${s.meters}m 가세요`,
    exit: (s, exit) => `${exit}(${s.exitId})로 나가세요`,
    title: (r) => `${r.exit.id} ${r.exit.name}까지 ${Math.round(r.length)}m`,
    outside: (a) => `밖에서는 ${a}로 이동해 인원 확인을 받으세요`,
    smoke: '경로에 연기가 있습니다. 젖은 천으로 코와 입을 막고 낮은 자세로 이동하세요.',
    calm: '뛰지 말고 빠르게 걸으세요. 엘리베이터·리프트는 타지 마세요.',
    closed: (ids) => `${ids} 비상구는 불 때문에 막혔습니다.`,
    noRoute: '안전한 경로를 찾지 못했습니다. 문을 닫고 젖은 천으로 틈을 막은 뒤 119에 위치를 알리세요.',
  },
  en: {
    start: (s, c, lm) => `Head ${c} for ${s.meters} m${lm ? ` (past the ${lm})` : ''}`,
    straight: (s, c, lm) => `Keep straight for ${s.meters} m${lm ? ` (past the ${lm})` : ''}`,
    left: (s, c, lm) => `Turn left and walk ${s.meters} m${lm ? ` (past the ${lm})` : ''}`,
    right: (s, c, lm) => `Turn right and walk ${s.meters} m${lm ? ` (past the ${lm})` : ''}`,
    'slight-left': (s, c, lm) => `Bear left for ${s.meters} m${lm ? ` (past the ${lm})` : ''}`,
    'slight-right': (s, c, lm) => `Bear right for ${s.meters} m${lm ? ` (past the ${lm})` : ''}`,
    back: (s) => `Turn around and walk ${s.meters} m`,
    exit: (s) => `Leave through emergency exit ${s.exitId}`,
    title: (r) => `Exit ${r.exit.id}: ${Math.round(r.length)} m`,
    outside: () => 'Outside, go to the assembly point and report to your supervisor',
    smoke: 'Smoke on your route. Cover nose and mouth with a wet cloth and stay low.',
    calm: 'Walk fast, do not run. Never use elevators or lifts.',
    closed: (ids) => `Exit ${ids} is blocked by fire.`,
    noRoute: 'No safe route found. Close the door, seal gaps with a wet cloth and call 119 with your location.',
  },
  zh: {
    start: (s, c, lm) => `向${c}走${s.meters}米${lm ? `（经过${lm}）` : ''}`,
    straight: (s, c, lm) => `继续直走${s.meters}米${lm ? `（经过${lm}）` : ''}`,
    left: (s, c, lm) => `左转，走${s.meters}米${lm ? `（经过${lm}）` : ''}`,
    right: (s, c, lm) => `右转，走${s.meters}米${lm ? `（经过${lm}）` : ''}`,
    'slight-left': (s, c, lm) => `稍向左走${s.meters}米${lm ? `（经过${lm}）` : ''}`,
    'slight-right': (s, c, lm) => `稍向右走${s.meters}米${lm ? `（经过${lm}）` : ''}`,
    back: (s) => `掉头，走${s.meters}米`,
    exit: (s) => `从${s.exitId}号紧急出口离开`,
    title: (r) => `${r.exit.id}号出口：${Math.round(r.length)}米`,
    outside: () => '出去后到集合点集合，向负责人报到',
    smoke: '路线上有烟。用湿布捂住口鼻，压低身体前进。',
    calm: '快走，不要跑。禁止乘坐电梯和货梯。',
    closed: (ids) => `${ids}号出口因火灾无法使用。`,
    noRoute: '找不到安全路线。关上门，用湿布堵住门缝，拨打119报告位置。',
  },
  vi: {
    start: (s, c, lm) => `Đi về hướng ${c} ${s.meters} m${lm ? ` (qua ${lm})` : ''}`,
    straight: (s, c, lm) => `Đi thẳng ${s.meters} m${lm ? ` (qua ${lm})` : ''}`,
    left: (s, c, lm) => `Rẽ trái, đi ${s.meters} m${lm ? ` (qua ${lm})` : ''}`,
    right: (s, c, lm) => `Rẽ phải, đi ${s.meters} m${lm ? ` (qua ${lm})` : ''}`,
    'slight-left': (s, c, lm) => `Chếch sang trái ${s.meters} m${lm ? ` (qua ${lm})` : ''}`,
    'slight-right': (s, c, lm) => `Chếch sang phải ${s.meters} m${lm ? ` (qua ${lm})` : ''}`,
    back: (s) => `Quay lại, đi ${s.meters} m`,
    exit: (s) => `Thoát ra qua lối thoát hiểm ${s.exitId}`,
    title: (r) => `Lối ${r.exit.id}: ${Math.round(r.length)} m`,
    outside: () => 'Ra ngoài, đến điểm tập trung và báo cho quản lý',
    smoke: 'Có khói trên đường đi. Che mũi miệng bằng khăn ướt và cúi thấp người.',
    calm: 'Đi nhanh, không chạy. Không dùng thang máy hay thang hàng.',
    closed: (ids) => `Lối ${ids} bị lửa chặn.`,
    noRoute: 'Không tìm được đường an toàn. Đóng cửa, chặn khe bằng khăn ướt và gọi 119 báo vị trí.',
  },
};

/** 경로 → 안내문 {title, steps[], caution, source:'rule'} */
export function ruleGuide(route, lang = 'ko', assemblyName = '') {
  const t = T[lang] || T.ko;
  if (!route || !route.ok) return { title: '⚠', steps: [t.noRoute], caution: t.calm, source: 'rule' };
  const steps = route.steps.map((s) => {
    if (s.turn === 'exit') return t.exit(s, s.exitName);
    const c = COMPASS[lang]?.[s.compass] || s.compassKo;
    const lm = !s.landmark ? null : lang === 'ko' ? s.landmark : TYPE_NAMES[lang]?.[s.landmarkType] || null;
    return (t[s.turn] || t.straight)(s, c, lm);
  });
  steps.push(t.outside(assemblyName));
  let caution = route.smokeOnPath > 0.05 ? t.smoke : t.calm;
  if (route.closedExits?.length) caution = `${t.closed(route.closedExits.join(', '))} ${caution}`;
  return { title: t.title(route), steps, caution, source: 'rule' };
}

export const RULES = {
  ko: ['불을 보면 "불이야!" 외치고 발신기(빨간 버튼)를 누르세요', '엘리베이터·화물 리프트는 절대 타지 마세요', '연기가 나면 젖은 천으로 코·입을 막고 낮은 자세로', '문 손잡이가 뜨거우면 열지 말고 다른 길로', '뛰지 말고 빠르게 걷기, 앞사람 밀지 않기', '밖으로 나가면 집결지에서 인원 확인, 다시 들어가지 않기'],
  en: ['Shout "Fire!" and press the red alarm button', 'Never use elevators or freight lifts', 'In smoke, cover nose and mouth with a wet cloth and stay low', 'If a door handle is hot, do not open it — find another way', 'Walk fast, do not run or push', 'Go to the assembly point for a head count. Never go back inside'],
  zh: ['发现火情大喊"着火了！"并按下红色报警按钮', '绝对不要乘坐电梯或货梯', '有烟时用湿布捂住口鼻，压低身体', '门把手发烫时不要开门，换一条路', '快走不要跑，不要推挤', '到集合点清点人数，不要返回建筑内'],
  vi: ['Hô "Cháy!" và nhấn nút báo cháy màu đỏ', 'Tuyệt đối không dùng thang máy hay thang hàng', 'Khi có khói, che mũi miệng bằng khăn ướt và cúi thấp', 'Nếu tay nắm cửa nóng, đừng mở — tìm đường khác', 'Đi nhanh, không chạy, không chen lấn', 'Đến điểm tập trung để điểm danh. Không quay lại bên trong'],
};

/**
 * 화재 안내 방송(예비). input: {fires:[{zone, cause}], closedExits:[{id,name}], plan:[{zone, exitId, exitName}]}
 */
export function ruleAnnounce(input) {
  const zones = [...new Set(input.fires.map((f) => f.zone))].join(', ') || '건물';
  const closed = input.closedExits.map((e) => e.id).join(', ');
  const plan = input.plan.slice(0, 6);
  const ko = `[화재 경보] ${zones}에서 화재가 발생했습니다. ${closed ? `${closed} 비상구는 사용할 수 없습니다. ` : ''}엘리베이터를 타지 말고 낮은 자세로 대피하십시오. ${plan.map((p) => `${p.zone}은 ${p.exitId}`).join(', ')} 비상구로 나가십시오.`;
  const en = `Fire alarm. Fire in ${input.fires.length} area(s). ${closed ? `Exit ${closed} is closed. ` : ''}Do not use elevators. Stay low and evacuate now. ${plan.map((p) => `${p.exitId}`).join(', ')} exits are open — follow the green arrows.`;
  const zh = `火灾警报。${closed ? `${closed}号出口无法使用。` : ''}不要乘坐电梯，压低身体立即疏散。请按绿色箭头从${[...new Set(plan.map((p) => p.exitId))].join('、')}号出口离开。`;
  const vi = `Báo cháy. ${closed ? `Lối ${closed} bị đóng. ` : ''}Không dùng thang máy, cúi thấp và sơ tán ngay. Đi theo mũi tên xanh đến lối ${[...new Set(plan.map((p) => p.exitId))].join(', ')}.`;
  return { ko, en, zh, vi, source: 'rule' };
}

/** 안전 점검 보고서(예비) — 숫자는 inspectMetrics에서 온 것만 쓴다 */
export function ruleInspect(m) {
  const issues = [];
  if (m.unreachableM2 > 0) issues.push({ level: '위험', title: '비상구로 갈 수 없는 곳', detail: `${m.unreachableM2}㎡가 어떤 비상구와도 이어지지 않습니다.`, action: '통로를 막는 설비를 옮기거나 문을 추가하세요.' });
  for (const o of m.objectsNearExits.slice(0, 3)) issues.push({ level: '주의', title: `${o.exit} 비상구 앞 설비`, detail: `${o.object}이(가) ${o.exitName}에서 ${o.meters}m 떨어져 있습니다.`, action: '비상구 앞 3m는 비워 두고 바닥에 적치 금지 표시를 하세요.' });
  if (m.overExitLimitM2 > 0) issues.push({ level: '주의', title: '비상구까지 먼 구역', detail: `${m.overExitLimitM2}㎡가 비상구까지 ${m.criteria.exitWalkLimitM}m를 넘습니다(가장 먼 곳 ${m.maxWalkToExitM}m).`, action: '비상구 추가 또는 통로 직선화를 검토하세요.' });
  if (m.extinguisherGapM2 > 0) issues.push({ level: '주의', title: '소화기가 먼 구역', detail: `${m.extinguisherGapM2}㎡가 소화기까지 ${m.criteria.extinguisherWalkLimitM}m를 넘습니다(${m.extinguisherGapZones.map((z) => z.zone).join(', ')}).`, action: '해당 구역에 소화기를 추가 배치하세요.' });
  if (m.hazardousStores.length) issues.push({ level: '참고', title: '위험물 보관', detail: `${m.hazardousStores.join(', ')}이(가) 있습니다.`, action: '위험물 저장소 문은 닫아 두고 주변에 불씨 작업을 금지하세요.' });
  const danger = issues.filter((i) => i.level === '위험').length;
  const warn = issues.filter((i) => i.level === '주의').length;
  const grade = danger ? 'D' : warn >= 3 ? 'C' : warn ? 'B' : 'A';
  return {
    grade,
    summary: `비상구 ${m.exits.length}곳, 가장 먼 곳에서 비상구까지 ${m.maxWalkToExitM}m. 위험 ${danger}건, 주의 ${warn}건입니다.`,
    issues,
    note: '참고용 자동 점검입니다. 실제 판단은 소방 관련 법령과 전문가 점검을 따르세요.',
    source: 'rule',
  };
}

/** 훈련 시나리오(예비): 위험한 곳 후보 중 하나에서 불이 난다 */
export function ruleDrill(input, seed = Date.now()) {
  const c = input.candidates;
  const pick = c[Math.abs(Math.floor(seed / 1000)) % c.length];
  return {
    title: `${pick.zone} 화재 대피 훈련`,
    fireId: pick.id,
    cause: pick.cause || '설비 과열',
    spread: 'normal',
    briefing: `${pick.name}에서 ${pick.cause || '설비 과열'}로 불이 났다고 가정합니다. 모든 작업자는 휴대폰 QR 안내를 따라 가장 가까운 안전한 비상구로 대피합니다.`,
    checkpoints: ['화재 발견 → 발신기 누르기', '안내 방송 듣고 작업 중지', 'QR 경로로 대피, 엘리베이터 금지', '집결지 인원 확인'],
    source: 'rule',
  };
}

/** AI 안내문 요청에 넣을 내용(경로 계산 결과 그대로) */
export function guideInput(r, lang, asm) {
  return {
    lang, startZone: r.startZone, assembly: asm?.name,
    route: { exit: { id: r.exit.id, name: r.exit.name }, lengthM: Math.round(r.length), seconds: Math.round(r.seconds), closedExits: r.closedExits, smokeOnPath: Math.round(r.smokeOnPath * 100) / 100, steps: r.steps },
  };
}
