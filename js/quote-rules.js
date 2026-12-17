// 주제 D · 소화설비 견적 도우미 — 계산 규칙(화면 없이 숫자만)
// ⚠ 기준 면적·단가는 시연용으로 팀이 정한 "예시 값"입니다.
//   실제 설치 의무와 수량은 소방시설법·화재안전기준과 현장 확인으로 정해집니다.
//   값을 바꾸려면 이 파일의 USES / RULE / PRICE만 고치면 됩니다.

export const PYEONG = 3.3058; // 1평 = 3.3058㎡

// 용도별 기준(예시)
//  unitArea: 소화기 능력단위 1단위당 바닥면적(㎡). 내화구조면 2배로 본다.
//  detect: 자동화재탐지설비를 넣는 연면적(㎡)
//  sprinkler: 스프링클러를 넣는 연면적(㎡). 6층 이상은 용도와 상관없이 전 층.
export const USES = {
  food: { name: '음식점', unitArea: 100, detect: 600, sprinkler: 1000, kitchen: 1 },
  shop: { name: '카페·일반 상가', unitArea: 100, detect: 600, sprinkler: 1000, kitchen: 0 },
  office: { name: '사무실', unitArea: 100, detect: 1000, sprinkler: Infinity, kitchen: 0 },
  academy: { name: '학원', unitArea: 100, detect: 600, sprinkler: 1000, kitchen: 0 },
  lodging: { name: '숙박(펜션·모텔)', unitArea: 100, detect: 600, sprinkler: 600, kitchen: 0 },
  factory: { name: '공장', unitArea: 100, detect: 1000, sprinkler: 5000, kitchen: 0 },
  storage: { name: '창고', unitArea: 100, detect: 1000, sprinkler: 5000, kitchen: 0 },
};

// 공통 기준(예시)
export const RULE = {
  extPerArea: 300, // 소화기는 걸어서 20m 안에 하나 → 바닥 300㎡마다 최소 1개로 어림
  alarmArea: 400, // 자동화재탐지설비가 없을 때 비상경보설비를 넣는 연면적
  alarmBasement: 150, // 지하층·창문 없는 층이면 이 바닥면적부터 비상경보설비
  allFloors: 6, // 6층 이상이면 자동화재탐지설비·스프링클러 전 층
  detectorArea: 60, // 감지기 1개당 바닥면적(방이 나뉜 것을 감안한 어림값)
  passageLight: 120, // 통로유도등 1개당 바닥면적
  emergLight: { floors: 5, total: 3000, basement: 450, perArea: 80 },
  hydrant: { total: 3000, floorArea: 600, perArea: 800 }, // 옥내소화전
  sprinklerHeadArea: 10, // 스프링클러 헤드 1개당 바닥면적
  singleDetectorArea: 150, // 단독경보형 감지기 1개당 바닥면적(방 수 어림)
};

// 단가 범위(예시, 원, 설치비 포함 어림)
export const PRICE = {
  ext: [25000, 40000],
  extK: [60000, 100000],
  kitchenAuto: [900000, 1800000],
  extAuto: [25000, 45000],
  single: [15000, 30000],
  detector: [45000, 80000],
  receiver: [1500000, 3500000],
  callPoint: [150000, 300000],
  alarmSet: [250000, 500000],
  exitLight: [90000, 160000],
  passLight: [70000, 130000],
  emergLight: [50000, 90000],
  hydrant: [1500000, 3000000],
  head: [120000, 250000],
  pump: [15000000, 35000000],
  visit: [100000, 300000],
};

const ceil = Math.ceil;

/**
 * @param {object} q { use, floorArea(㎡, 층당), above, below, windowless, kitchens, boilers, exits, fireproof }
 * @returns {{ items, total:{lo,hi}, info, notes }}
 */
export function estimate(q) {
  const u = USES[q.use] || USES.shop;
  const A = Math.max(1, Number(q.floorArea) || 0);
  const above = Math.max(1, Math.round(q.above || 1));
  const below = Math.max(0, Math.round(q.below || 0));
  const floors = above + below;
  const total = A * floors;
  const risky = below > 0 || !!q.windowless; // 지하층·창문 없는 층
  const kitchens = Math.max(0, Math.round(q.kitchens ?? u.kitchen));
  const boilers = Math.max(0, Math.round(q.boilers || 0));
  const exits = Math.max(1, Math.round(q.exits || 2));
  const rooms = Math.max(0, Math.round(q.rooms || 0)); // 한 층 방 수(도면에서 읽으면 감지기 수에 반영)
  const perRoom = (byArea) => Math.max(byArea, rooms);
  const items = [];
  const add = (key, name, qty, why, need = '필수') => {
    if (qty <= 0) return;
    const [pl, ph] = PRICE[key];
    items.push({ key, name, qty, why, need, priceLo: pl, priceHi: ph, lo: pl * qty, hi: ph * qty });
  };

  // 1) 소화기: 능력단위(면적÷기준면적, 내화구조면 2배) ÷ 3단위(3.3kg 분말) vs 300㎡당 1개 중 큰 값
  const unitArea = u.unitArea * (q.fireproof === false ? 1 : 2);
  const extPerFloor = Math.max(1, ceil(A / unitArea / 3), ceil(A / RULE.extPerArea));
  add('ext', '분말 소화기 3.3kg (ABC)', extPerFloor * floors,
    `층마다 ${extPerFloor}개 — 바닥 ${unitArea}㎡당 능력 1단위, 걸어서 20m 안에 하나`);

  // 2) 주방: K급 소화기 + 주방 자동소화장치
  if (kitchens) {
    add('extK', 'K급 소화기(식용유 화재용)', kitchens, '조리 공간마다 1개 — 기름 불은 물·분말로 잘 안 꺼짐');
    add('kitchenAuto', '주방 자동소화장치(상업용)', kitchens, '조리 공간마다 1개 — 후드 안 불을 스스로 끔', '권장');
  }
  // 3) 보일러실·전기실
  add('extAuto', '자동확산소화기', boilers, '보일러실·전기실마다 1개 — 천장에서 스스로 터지며 끔');

  // 4) 감지·경보: 자동화재탐지설비 > 비상경보설비 > 단독경보형 감지기
  const needDetect = total >= u.detect || above >= RULE.allFloors;
  const needAlarm = !needDetect && (total >= RULE.alarmArea || (risky && A >= RULE.alarmBasement));
  if (needDetect) {
    const why = above >= RULE.allFloors ? `${RULE.allFloors}층 이상 건물 — 전 층` : `연면적 ${fmtArea(total)} ≥ ${u.detect}㎡`;
    add('detector', '화재 감지기(연기·열)', perRoom(ceil(A / RULE.detectorArea)) * floors, `자동화재탐지설비 · ${why}${rooms ? ` · 방 ${rooms}개 반영` : ''}`);
    add('receiver', '수신기(화재 표시반)', 1, '감지기 신호를 모아 어느 층인지 보여 줌');
    add('callPoint', '발신기 세트(버튼·경종·표시등)', Math.max(1, ceil(A / 1000)) * floors, '층마다 — 사람이 직접 누르는 화재 버튼');
  } else if (needAlarm) {
    add('alarmSet', '비상경보설비(버튼·벨) 세트', floors, risky && total < RULE.alarmArea ? `지하층·창문 없는 층 바닥 ${RULE.alarmBasement}㎡ 이상` : `연면적 ${RULE.alarmArea}㎡ 이상`);
    add('single', '단독경보형 감지기', perRoom(Math.max(1, ceil(A / RULE.singleDetectorArea))) * floors, '방마다 하나 — 스스로 울리는 감지기', '권장');
  } else {
    add('single', '단독경보형 감지기', perRoom(Math.max(1, ceil(A / RULE.singleDetectorArea))) * floors, '작은 건물 — 방마다 스스로 울리는 감지기');
  }

  // 5) 피난: 유도등, 비상조명등
  add('exitLight', '피난구 유도등', exits * floors, `층마다 출입구 ${exits}곳 위`);
  add('passLight', '통로 유도등', Math.max(1, ceil(A / RULE.passageLight)) * floors, '복도·통로에서 출구 방향 표시');
  const el = RULE.emergLight;
  const elFloors = (above >= el.floors && total >= el.total) ? floors : (risky && A >= el.basement ? Math.max(below, q.windowless ? 1 : 0) : 0);
  add('emergLight', '비상조명등', ceil(A / el.perArea) * elFloors,
    above >= el.floors && total >= el.total ? `${el.floors}층 이상·연면적 ${el.total}㎡ 이상 — 전 층` : `지하층·창문 없는 층 바닥 ${el.basement}㎡ 이상`);

  // 6) 물 소화설비: 옥내소화전, 스프링클러(+펌프·수조)
  const h = RULE.hydrant;
  const needHydrant = total >= h.total || ((risky || above >= 4) && A >= h.floorArea);
  if (needHydrant) add('hydrant', '옥내소화전(함·호스·배관)', Math.max(1, ceil(A / h.perArea)) * floors,
    total >= h.total ? `연면적 ${h.total}㎡ 이상` : `지하·창문 없는 층·4층 이상 바닥 ${h.floorArea}㎡ 이상`);
  const needSprinkler = above >= RULE.allFloors || total >= u.sprinkler;
  if (needSprinkler) add('head', '스프링클러 헤드(배관 포함)', ceil(A / RULE.sprinklerHeadArea) * floors,
    above >= RULE.allFloors ? `${RULE.allFloors}층 이상 건물 — 전 층` : `${u.name} 연면적 ${u.sprinkler}㎡ 이상`);
  if (needHydrant || needSprinkler) add('pump', '가압송수장치(펌프·물탱크)', 1, '소화전·스프링클러에 물을 보내는 설비');

  add('visit', '현장 확인·시공 관리', 1, '기본 출장·설치 관리비');

  const sum = items.reduce((s, it) => ({ lo: s.lo + it.lo, hi: s.hi + it.hi }), { lo: 0, hi: 0 });
  const notes = [];
  if (needSprinkler || needHydrant) notes.push('물 소화설비(소화전·스프링클러)는 건물 구조·수원에 따라 금액 차이가 큽니다. 현장 확인이 꼭 필요합니다.');
  if (kitchens) notes.push('주방 자동소화장치는 후드 크기·가스 종류에 따라 모델이 달라집니다.');
  if (below > 0) notes.push('지하층은 환기·배연 설비가 추가로 필요할 수 있습니다.');
  return {
    items, total: sum,
    info: { use: u.name, floorArea: A, above, below, floors, totalArea: total, windowless: !!q.windowless, kitchens, boilers, exits, rooms, fireproof: q.fireproof !== false },
    systems: { detect: needDetect, alarm: needAlarm, hydrant: needHydrant, sprinkler: needSprinkler },
    notes,
  };
}

export const fmtArea = (m2) => `${Math.round(m2).toLocaleString('ko-KR')}㎡`;
/** 원 → "2.5만" / "123만" / "1억 2,300만" (unit=false면 " 원"을 붙이지 않음) */
export function won(n, unit = true) {
  const tail = unit ? ' 원' : '';
  if (n < 10000) return `${Math.round(n).toLocaleString('ko-KR')}${unit ? '원' : ''}`;
  const raw = n / 10000;
  const man = raw < 10 ? Math.round(raw * 10) / 10 : Math.round(raw);
  if (man >= 10000) { const eok = Math.floor(man / 10000), rest = man % 10000; return `${eok}억${rest ? ` ${rest.toLocaleString('ko-KR')}만` : ''}${tail}`; }
  return `${man.toLocaleString('ko-KR')}만${tail}`;
}
