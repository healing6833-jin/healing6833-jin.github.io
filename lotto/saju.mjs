// 오늘의 행운로또 — 일진·간이 사주·오행 계산 (2026-12-02)
// ※ 재미로 보는 콘텐츠. 정식 사주(절기 기준 년주·월주)는 계산하지 않고, 태어난 날의 일주(일간)로 나의 기운을 봅니다.

export const STEMS = ['갑', '을', '병', '정', '무', '기', '경', '신', '임', '계'];
export const BRANCHES = ['자', '축', '인', '묘', '진', '사', '오', '미', '신', '유', '술', '해'];
const ANIMALS = ['쥐', '소', '호랑이', '토끼', '용', '뱀', '말', '양', '원숭이', '닭', '개', '돼지'];

// 오행: 0 목 · 1 화 · 2 토 · 3 금 · 4 수  (상생: i → i+1, 상극: i → i+2)
export const ELEMENTS = [
  { key: 'wood', name: '목(木)', short: '목', nature: '나무', word: '성장', color: '초록', hex: '#5cbf4a', digits: [3, 8],
    aroma: { oil: '페퍼민트', card: 3, line: '막힌 생각을 시원하게 틔워 주는 향' } },
  { key: 'fire', name: '화(火)', short: '화', nature: '불', word: '열정', color: '빨강·주황', hex: '#e9734b', digits: [2, 7],
    aroma: { oil: '스위트 오렌지', card: 5, line: '마음을 밝고 따뜻하게 데워 주는 향' } },
  { key: 'earth', name: '토(土)', short: '토', nature: '흙', word: '안정', color: '노랑·황토', hex: '#e0b341', digits: [5, 10],
    aroma: { oil: '베티버', card: 17, line: '들뜬 마음을 땅에 내려 주는 향' } },
  { key: 'metal', name: '금(金)', short: '금', nature: '쇠', word: '정돈', color: '흰색·은색', hex: '#c9ced6', digits: [4, 9],
    aroma: { oil: '유칼립투스', card: 11, line: '숨과 생각을 맑게 정리해 주는 향' } },
  { key: 'water', name: '수(水)', short: '수', nature: '물', word: '지혜', color: '남색·검정', hex: '#4a7fd4', digits: [1, 6],
    aroma: { oil: '프랑킨센스', card: 12, line: '깊고 차분하게 마음을 가라앉히는 향' } },
];
const STEM_ELEMENT = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];

export const HOURS = [
  ['자', '23:30~01:29'], ['축', '01:30~03:29'], ['인', '03:30~05:29'], ['묘', '05:30~07:29'],
  ['진', '07:30~09:29'], ['사', '09:30~11:29'], ['오', '11:30~13:29'], ['미', '13:30~15:29'],
  ['신', '15:30~17:29'], ['유', '17:30~19:29'], ['술', '19:30~21:29'], ['해', '21:30~23:29'],
];

const DAY = 86_400_000;
const pad = n => String(n).padStart(2, '0');
export const isoOf = t => { const d = new Date(t); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };

// 날짜의 일진(60갑자). 기준: 2000-01-01 = 무오일
export function dayPillar(y, m, d) {
  const days = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2000, 0, 1)) / DAY);
  const index = ((days + 54) % 60 + 60) % 60;
  const stem = index % 10, branch = index % 12;
  return { index, stem, branch, name: STEMS[stem] + BRANCHES[branch], element: STEM_ELEMENT[stem] };
}

// ── 음력 ↔ 양력 (브라우저에 내장된 한국 달력 사용) ──
let dangi = null;
try { dangi = new Intl.DateTimeFormat('ko-KR-u-ca-dangi', { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' }); } catch { dangi = null; }
function toLunar(t) {
  const parts = Object.fromEntries(dangi.formatToParts(new Date(t)).map(p => [p.type, p.value]));
  const month = String(parts.month || '');
  return { y: Number(parts.relatedYear || parts.year), m: parseInt(month.replace(/\D/g, ''), 10), leap: /\D/.test(month.replace(/\s/g, '')), d: parseInt(parts.day, 10) };
}
export const lunarSupported = (() => {
  if (!dangi) return false;
  try {
    const a = toLunar(Date.UTC(2024, 1, 10)), b = toLunar(Date.UTC(2023, 2, 22));
    return a.y === 2024 && a.m === 1 && a.d === 1 && !a.leap && b.m === 2 && b.leap;
  } catch { return false; }
})();
export function lunarToSolar(y, m, d, leap = false) {
  if (!lunarSupported) return null;
  const start = Date.UTC(y, 0, 10);
  for (let i = 0; i < 420; i++) {
    const t = start + i * DAY, l = toLunar(t);
    if (l.y === y && l.m === m && l.d === d && l.leap === leap) return t;
    if (l.y > y) break;
  }
  return null;
}
export function solarToLunar(t) { return lunarSupported ? toLunar(t) : null; }

// 생년월일 → 간이 사주
export function readBirth({ calendar, y, m, d, leap, hour }) {
  let t;
  if (calendar === 'lunar') {
    t = lunarToSolar(y, m, d, !!leap);
    if (t === null) return { error: leap ? '그 해에는 해당 윤달이 없어요. 날짜를 다시 확인해 주세요.' : '음력 날짜를 확인해 주세요.' };
  } else {
    t = Date.UTC(y, m - 1, d);
    const c = new Date(t);
    if (c.getUTCFullYear() !== y || c.getUTCMonth() !== m - 1 || c.getUTCDate() !== d) return { error: '없는 날짜예요. 다시 확인해 주세요.' };
  }
  const s = new Date(t);
  const pillar = dayPillar(s.getUTCFullYear(), s.getUTCMonth() + 1, s.getUTCDate());
  const lunar = solarToLunar(t);
  const animalYear = lunar ? lunar.y : s.getUTCFullYear();
  const animal = ANIMALS[((animalYear - 4) % 12 + 12) % 12];
  return { solar: isoOf(t), pillar, element: pillar.element, animal, hour: Number.isInteger(hour) ? hour : null,
    key: `${isoOf(t)}|${Number.isInteger(hour) ? hour : 'x'}` };
}

// 오늘의 기운(T)과 나의 기운(M)의 관계 → 운세와 행운의 오행
export function relation(me, day) {
  const E = ELEMENTS, m = E[me].short, t = E[day].short;
  if (me === day) return { kind: 'same', lucky: (me + 1) % 5, heading: '같은 기운이 힘을 보태는 날',
    line: `오늘의 ${t} 기운이 나의 ${m} 기운과 같아요. 자신감이 붙는 날이니 미뤄 둔 일을 시작해 보세요. 다만 고집은 조금 내려놓으면 더 좋아요.` };
  if ((day + 1) % 5 === me) return { kind: 'support', lucky: day, heading: '도움이 들어오는 날',
    line: `오늘의 ${t} 기운이 나의 ${m} 기운을 살려 줘요. 주변의 도움과 좋은 소식이 들어오기 쉬운 날이에요. 고마운 마음을 표현해 보세요.` };
  if ((me + 1) % 5 === day) return { kind: 'give', lucky: (me + 4) % 5, heading: '마음을 나누는 날',
    line: `나의 ${m} 기운이 오늘의 ${t} 기운으로 흘러가요. 베풀수록 돌아오는 날이지만, 기운이 빠지기 쉬우니 쉬는 시간도 꼭 챙기세요.` };
  if ((me + 2) % 5 === day) return { kind: 'gain', lucky: (me + 4) % 5, heading: '결실을 거두는 날',
    line: `나의 ${m} 기운이 오늘의 ${t} 기운을 다스려요. 노력한 만큼 손에 잡히는 날이에요. 욕심은 한 걸음만 덜어 내면 충분해요.` };
  return { kind: 'rest', lucky: (day + 1) % 5, heading: '한 템포 쉬어 가는 날',
    line: `오늘의 ${t} 기운이 나의 ${m} 기운을 누르는 날이에요. 큰 결정은 잠시 미루고, 익숙한 일을 차분히 마무리하면 마음이 편해요.` };
}

// ── 같은 사람·같은 날이면 같은 결과가 나오도록 하는 난수 ──
function hash(text) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0) ^ (h1 >>> 0);
}
export function seeded(text) {
  let a = hash(text) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function pickFrom(rand, pool, count) {
  const list = [...pool];
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(rand() * (list.length - i));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list.slice(0, count);
}

const ALL = Array.from({ length: 45 }, (_, i) => i + 1);
export const luckyNumbersOf = element => ALL.filter(n => ELEMENTS[element].digits.includes(n % 10 === 0 ? 10 : n % 10));

// 행운의 오행 숫자 2개 + 나머지 4개. 생일 숫자(1~31)에 몰리지 않게 32~45를 2개 이상 넣음
export function luckyCombos(rand, element, count = 5) {
  const lucky = luckyNumbersOf(element);
  const rest = ALL.filter(n => !lucky.includes(n));
  const unique = new Map();
  let guard = 0;
  while (unique.size < count && guard++ < 500) {
    const pick = [...pickFrom(rand, lucky, 2), ...pickFrom(rand, rest, 4)].sort((a, b) => a - b);
    if (pick.filter(n => n >= 32).length < 2) continue;
    unique.set(pick.join(','), pick);
  }
  return [...unique.values()];
}
