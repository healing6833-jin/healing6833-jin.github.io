import { TOTAL, WIN_WAYS, parityCount, sumCounts, analyze, koreanDate, READINGS } from './lottery.mjs';
import { ELEMENTS, HOURS, dayPillar, readBirth, relation, seeded, luckyCombos, luckyNumbersOf, lunarSupported } from './saju.mjs';

const $ = id => document.getElementById(id);
const storeKey = 'today-lotto-saved-v1';
const birthKey = 'today-lotto-birth-v1';
const maxSaved = 20;
const fmt = new Intl.NumberFormat('ko-KR');
const dateFormat = new Intl.DateTimeFormat('ko-KR', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });
const dayLabel = date => dateFormat.format(new Date(`${date}T00:00:00Z`));
const percent = count => {
  const rate = count / TOTAL * 100;
  return rate > 0 && rate < 0.01 ? '0.01% 미만' : rate < 100 && rate >= 99.99 ? '99.99% 초과' : `${fmt.format(Math.round(rate * 100) / 100)}%`;
};
const make = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};

// ── 합계 분포 그림 ──
const minSum = 21, maxSum = 255;
const sumPeak = Math.max(...sumCounts);
const plotX = sum => 3 + (sum - minSum) * 314 / (maxSum - minSum);
const plotY = sum => 40 - 34 * sumCounts[sum] / sumPeak;
const sumArea = `M3,40 ${sumCounts.slice(minSum).map((_, i) => `L${plotX(i + minSum).toFixed(2)},${plotY(i + minSum).toFixed(2)}`).join(' ')} L317,40 Z`;
function sumChart(sum) {
  const figure = make('figure', undefined, 'sum-chart');
  const caption = make('figcaption', '전체 조합의 합계 분포');
  caption.append(make('strong', `이 조합 ${sum}`));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 320 44'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
  const area = document.createElementNS(svg.namespaceURI, 'path'); area.setAttribute('d', sumArea);
  const mark = document.createElementNS(svg.namespaceURI, 'line');
  for (const [k, v] of Object.entries({ x1: plotX(sum), x2: plotX(sum), y1: 3, y2: 40 })) mark.setAttribute(k, v);
  svg.append(area, mark);
  const scale = make('div', undefined, 'chart-scale'); scale.setAttribute('aria-hidden', 'true');
  scale.append(make('span', '21'), make('span', '138'), make('span', '255'));
  figure.append(caption, svg, scale);
  return figure;
}

// ── 확률 표시 ──
const oddsPercent = (count, digits) => new Intl.NumberFormat('ko-KR', { style: 'percent', maximumFractionDigits: digits }).format(count / TOTAL);
$('parity-base').textContent = percent(parityCount(3));
$('win-percent').textContent = `약 ${oddsPercent(WIN_WAYS, 4)}`;
$('first-percent').textContent = `약 ${oddsPercent(1, 8)}`;

// ── 1. 날짜와 일진 ──
const dateInput = $('target-date');
dateInput.value = koreanDate();
const parseDate = v => { const [y, m, d] = v.split('-').map(Number); return { y, m, d }; };
function showIljin() {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateInput.value)) { $('iljin-name').textContent = '—'; $('iljin-element').textContent = '날짜를 골라 주세요'; return null; }
  const { y, m, d } = parseDate(dateInput.value);
  const p = dayPillar(y, m, d);
  $('iljin-name').textContent = `${p.name}일`;
  $('iljin-element').textContent = `${ELEMENTS[p.element].name} · ${ELEMENTS[p.element].nature}의 날`;
  return p;
}
dateInput.addEventListener('change', () => { showIljin(); resetDeck(); });
showIljin();

// ── 2. 생년월일 입력 ──
const by = $('by'), bm = $('bm'), bd = $('bd'), bh = $('bh');
const thisYear = Number(koreanDate().slice(0, 4));
for (let y = thisYear; y >= 1930; y--) by.add(new Option(`${y}년`, y));
for (let m = 1; m <= 12; m++) bm.add(new Option(`${m}월`, m));
HOURS.forEach(([branch, range], i) => bh.add(new Option(`${branch}시 (${range})`, i)));
const calendar = () => document.querySelector('input[name="cal"]:checked').value;
function fillDays() {
  const keep = bd.value;
  const max = calendar() === 'lunar' ? 30 : (by.value && bm.value ? new Date(Date.UTC(Number(by.value), Number(bm.value), 0)).getUTCDate() : 31);
  bd.length = 1;
  for (let d = 1; d <= max; d++) bd.add(new Option(`${d}일`, d));
  if (keep && Number(keep) <= max) bd.value = keep;
}
fillDays();
if (!lunarSupported) {
  const lunarInput = document.querySelector('input[name="cal"][value="lunar"]');
  lunarInput.disabled = true;
  lunarInput.parentElement.title = '이 브라우저에서는 음력 변환을 지원하지 않아요.';
}

let birth = null;
function readForm() {
  if (!by.value || !bm.value || !bd.value) return null;
  return { calendar: calendar(), y: Number(by.value), m: Number(bm.value), d: Number(bd.value), leap: $('leap').checked, hour: bh.value === '' ? null : Number(bh.value) };
}
function showSaju() {
  $('leap-wrap').hidden = calendar() !== 'lunar';
  const form = readForm();
  birth = null;
  $('saju').classList.remove('ok');
  if (!form) { $('saju-text').textContent = '생년월일을 입력하면 간이 사주가 보여요.'; return; }
  const b = readBirth(form);
  if (b.error) { $('saju-text').textContent = b.error; return; }
  birth = b;
  const e = ELEMENTS[b.element];
  const hour = b.hour === null ? '' : ` · ${HOURS[b.hour][0]}시생`;
  $('saju-text').textContent = '';
  $('saju-text').append(make('b', `${b.pillar.name}일주`), ` · ${b.animal}띠${hour} · 나의 기운 `, make('b', `${e.name} ${e.nature}`));
  if (form.calendar === 'lunar') $('saju-text').append(make('small', ` (양력 ${b.solar.replaceAll('-', '.')})`));
  $('saju').classList.add('ok');
  rememberBirth();
}
function rememberBirth() {
  try {
    if ($('remember').checked && birth) localStorage.setItem(birthKey, JSON.stringify(readForm()));
    else localStorage.removeItem(birthKey);
  } catch { /* 저장 공간을 쓸 수 없으면 기억하지 않음 */ }
}
[by, bm, bd, bh, $('leap')].forEach(el => el.addEventListener('change', () => { if (el === by || el === bm) fillDays(); showSaju(); resetDeck(); }));
document.querySelectorAll('input[name="cal"]').forEach(el => el.addEventListener('change', () => { fillDays(); showSaju(); resetDeck(); }));
$('remember').addEventListener('change', rememberBirth);
try {
  const saved = JSON.parse(localStorage.getItem(birthKey) || 'null');
  if (saved && saved.y && saved.m && saved.d) {
    document.querySelector(`input[name="cal"][value="${saved.calendar === 'lunar' && lunarSupported ? 'lunar' : 'solar'}"]`).checked = true;
    by.value = saved.y; bm.value = saved.m; fillDays(); bd.value = saved.d;
    $('leap').checked = !!saved.leap; bh.value = saved.hour ?? '';
    $('remember').checked = true;
    showSaju();
  }
} catch { /* 무시 */ }

$('go').addEventListener('click', () => {
  if (!showIljin()) { $('form-msg').textContent = '날짜를 먼저 골라 주세요.'; dateInput.focus(); return; }
  if (!birth) { $('form-msg').textContent = readForm() ? $('saju-text').textContent : '생년월일(년·월·일)을 골라 주세요.'; (by.value ? (bm.value ? bd : bm) : by).focus(); return; }
  $('form-msg').textContent = '';
  $('generator').scrollIntoView({ behavior: 'smooth', block: 'start' });
  setTimeout(() => cardButtons[0].focus({ preventScroll: true }), 400);
});

// ── 3. 카드와 운세 ──
const topics = ['하루 전체', '일과 집중', '사람과 관계'];
const cardButtons = [...document.querySelectorAll('.tarot')];
let round = 0, picked = null, current = null;
function seedBase() { return `${birth.key}|${dateInput.value}|${round}`; }
function dealCards() {
  const rand = seeded(`${seedBase()}|deck`);
  const pool = [...READINGS];
  for (let i = 0; i < 3; i++) { const j = i + Math.floor(rand() * (pool.length - i)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, 3);
}
function resetDeck() {
  picked = null;
  cardButtons.forEach(b => { b.disabled = false; b.removeAttribute('aria-disabled'); b.removeAttribute('data-picked'); b.querySelector('b').textContent = `카드 ${Number(b.dataset.card) + 1}`; });
  $('shuffle').hidden = true;
  $('reading').hidden = true;
  $('fortune-sky').hidden = false;
  $('deck-help').textContent = birth ? '마음이 가는 카드 한 장을 누르세요.' : '사주를 입력하고 카드 한 장을 고르세요.';
  clearResults();
}
function clearResults() {
  current = null;
  $('results').hidden = true; $('result-actions').hidden = true; $('result-date').hidden = true;
  $('empty-caption').hidden = false; document.querySelector('.empty-result').hidden = false;
  $('copy-fallback').hidden = true; actionMessage.hidden = true;
}

cardButtons.forEach((button, index) => button.addEventListener('click', () => {
  if (picked !== null) return;
  const day = showIljin();
  if (!day) { $('deck-help').textContent = '먼저 날짜를 골라 주세요.'; dateInput.focus(); return; }
  if (!birth) { $('deck-help').textContent = '먼저 생년월일을 입력해 주세요.'; by.focus(); return; }
  picked = index;
  const card = dealCards()[index];
  const rel = relation(birth.element, day.element);
  const L = ELEMENTS[rel.lucky];
  $('reading-kicker').textContent = `${day.name}일 · 오늘 ${ELEMENTS[day.element].short} × 나 ${ELEMENTS[birth.element].short}`;
  $('reading-heading').textContent = rel.heading;
  $('reading-line').textContent = rel.line;
  $('card-topic').textContent = `카드 메시지 · ${topics[card.topic]}`;
  $('card-heading').textContent = card.heading;
  $('card-line').textContent = card.line;
  $('lucky-dot').style.background = L.hex;
  $('lucky-element').textContent = `${L.name} ${L.word}`;
  $('lucky-color').textContent = L.color;
  $('lucky-digits').textContent = '끝자리 ' + L.digits.map(n => n === 10 ? '0' : n).join('·');
  $('lucky-aroma').textContent = `${L.aroma.oil} →`;
  $('lucky-aroma').href = `../?card=${L.aroma.card}`;
  $('lucky-aroma').title = L.aroma.line;
  $('reading').hidden = false;
  $('fortune-sky').hidden = true;

  const picks = luckyCombos(seeded(`${seedBase()}|${index}|numbers`), rel.lucky, 5);
  current = { mode: 'saju', picks, lucky: luckyNumbersOf(rel.lucky), date: dateInput.value, element: rel.lucky };
  showResults(current);

  cardButtons.forEach(b => { if (b !== button) b.disabled = true; });
  button.dataset.picked = ''; button.setAttribute('aria-disabled', 'true');
  button.querySelector('b').textContent = `카드 ${index + 1} 열림`;
  $('shuffle').hidden = false;
  $('deck-help').textContent = '운세와 번호가 나왔어요.';
}));
$('shuffle').addEventListener('click', () => { round++; resetDeck(); cardButtons[0].focus(); $('status').textContent = '카드를 새로 섞었어요. 한 장을 골라 주세요.'; });

// ── 4. 번호 표시 ──
const actionMessage = make('p', '', 'action-msg');
actionMessage.hidden = true;
$('output').append(actionMessage);
const announce = message => { $('status').textContent = message; };
function notify(message) { actionMessage.hidden = false; actionMessage.textContent = message; announce(message); }

function showResults(batch) {
  const { picks, lucky } = batch;
  const note = make('p', undefined, 'batch-note');
  note.append('테두리 공 = 행운의 오행 숫자', make('br'), '5조합 모두 사도 1등 확률 ', make('strong', `약 ${oddsPercent(picks.length, 8)}`));
  const items = picks.map((pick, index) => {
    const row = make('details', undefined, 'result-row');
    const summary = make('summary');
    const balls = make('span', undefined, 'balls');
    pick.forEach(n => {
      const ball = make('span', String(n), 'ball');
      ball.dataset.band = Math.floor((n - 1) / 10);
      if (lucky.includes(n)) ball.setAttribute('data-anchor', '');
      balls.append(ball);
    });
    const chevron = make('span', '⌄', 'row-chevron'); chevron.setAttribute('aria-hidden', 'true');
    summary.setAttribute('aria-label', `${String.fromCharCode(65 + index)}조합: ${pick.join(', ')}. 조합 통계 보기`);
    summary.append(make('span', String.fromCharCode(65 + index), 'row-label'), balls, chevron);
    const stats = analyze(pick);
    const metrics = make('dl', undefined, 'metrics');
    [['홀수 : 짝수', `${stats.odd} : ${6 - stats.odd}`], ['합계', String(stats.sum)], ['번호 폭', String(stats.spread)], ['연속 번호', `${stats.consecutive}쌍`],
      ['이 홀짝 비율¹', percent(stats.parityWays)], ['이 합계 이하¹', percent(stats.sumWays)]].forEach(([k, v]) => {
      const m = make('div'); m.append(make('dt', k), make('dd', v)); metrics.append(m);
    });
    row.append(summary, metrics, sumChart(stats.sum));
    return row;
  });
  const legend = make('p', '¹ 전체 조합 중 비율 · 당첨 확률이 아니에요. 줄을 누르면 통계가 보여요.', 'empty-caption');
  $('results').replaceChildren(note, ...items, legend);
  $('results').hidden = false;
  $('empty-caption').hidden = true;
  document.querySelector('.empty-result').hidden = true;
  $('result-actions').hidden = false;
  $('result-date').hidden = false;
  $('result-date').textContent = `${dayLabel(batch.date)} 기준`;
  $('copy-fallback').hidden = true;
  actionMessage.hidden = true;
  $('save').disabled = false;
  announce(`번호 5조합이 나왔어요. ${picks.map((p, i) => `${String.fromCharCode(65 + i)}: ${p.join(', ')}`).join('. ')}`);
}

$('copy').addEventListener('click', async () => {
  if (!current) return;
  const batch = current;
  const text = `오늘의 행운로또 (${dayLabel(batch.date)})\n` + batch.picks.map((p, i) => `${String.fromCharCode(65 + i)}: ${p.join(', ')}`).join('\n');
  try {
    await navigator.clipboard.writeText(text);
    if (batch === current) { $('copy-fallback').hidden = true; notify('번호를 복사했어요.'); }
  } catch {
    if (batch !== current) return;
    $('copy-fallback').hidden = false; $('copy-text').value = text; $('copy-text').focus(); $('copy-text').select();
    notify('자동으로 복사할 수 없어요. 선택된 번호를 직접 복사해 주세요.');
  }
});

// ── 보관함 (이 브라우저에만) ──
const labels = { saju: '오늘의 행운로또', uniform: '완전 무작위', balanced: '홀짝 균형', fortune: '운세 숫자' };
function readSaved() {
  const data = JSON.parse(localStorage.getItem(storeKey) || '[]');
  if (!Array.isArray(data)) throw new Error('Invalid saved list');
  return data.filter(item => item && typeof item.id === 'string' && Object.hasOwn(labels, item.mode)
    && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && Number.isFinite(Date.parse(item.date))
    && Array.isArray(item.picks) && item.picks.length >= 1 && item.picks.length <= 5 && item.picks.every(pick =>
      Array.isArray(pick) && pick.length === 6 && pick.every((n, i) => Number.isInteger(n) && n >= 1 && n <= 45 && (i === 0 || n > pick[i - 1]))));
}
function renderSaved() {
  let data;
  try { data = readSaved(); } catch { $('saved-list').replaceChildren(make('p', '이 브라우저에서 보관함을 열 수 없어요.')); return; }
  $('saved-count').textContent = `${data.length}건`;
  if (!data.length) { $('saved-list').replaceChildren(make('p', '보관한 조합이 없어요. 번호를 만든 뒤 조합 보관을 눌러 보세요.')); return; }
  $('saved-list').replaceChildren(...data.map((item, index) => {
    const article = make('article', undefined, 'saved-item');
    const header = make('header');
    const remove = make('button', '보관 취소'); remove.type = 'button';
    remove.setAttribute('aria-label', `${index + 1}번째 보관 기록 취소`);
    remove.addEventListener('click', () => {
      if (!window.confirm('이 조합을 보관함에서 지울까요?')) return;
      try {
        const rows = readSaved(); const pos = rows.findIndex(r => r.id === item.id);
        if (pos >= 0) { rows.splice(pos, 1); localStorage.setItem(storeKey, JSON.stringify(rows)); }
        renderSaved(); $('saved-list').parentElement.querySelector('summary').focus();
        $('saved-status').textContent = '보관한 조합을 지웠어요.';
      } catch { $('saved-status').textContent = '조합을 지우지 못했어요.'; }
    });
    header.append(make('strong', labels[item.mode]), make('span', `${dayLabel(item.date)} · ${item.picks.length}개`), remove);
    const list = make('ul');
    item.picks.forEach(pick => list.append(make('li', pick.join(', '))));
    article.append(header, list);
    return article;
  }));
}
$('save').addEventListener('click', () => {
  if (!current) return;
  try {
    const rows = readSaved();
    if (rows.length >= maxSaved) { notify('보관함이 가득 찼어요. 기존 기록을 지운 뒤 보관해 주세요.'); return; }
    rows.unshift({ mode: 'saju', picks: current.picks, date: current.date, id: Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-') });
    localStorage.setItem(storeKey, JSON.stringify(rows));
    $('save').disabled = true; renderSaved();
    notify('이 브라우저의 보관함에 조합을 저장했어요.');
  } catch { notify('보관하지 못했어요. 전체 복사로 번호를 따로 남겨 주세요.'); }
});
renderSaved();
window.addEventListener('storage', e => { if (e.key === storeKey || e.key === null) renderSaved(); });
