/**
 * The top of Home: a header with the logging streak, a strip of days, and three swipeable pages for the selected day
 * (calories and macros, body signals, movement and water), then the meals logged that day.
 */
import { haptics } from '../core/haptics';
import { requestRefresh } from '../core/ui';
import { dayKey, el, startOfDay } from '../core/util';
import * as Food from '../data/food';
import { calorieGoal, macroTargets } from '../data/goals';
import type { AppData } from '../data/health';
import { fmtMinutes } from '../data/metrics';
import { spo2Level } from '../data/spo2';
import { LEVELS, levelOf } from '../data/stress';
import { WATER_GOAL, WATER_STEP, addWater, waterOn } from '../data/water';
import { currentWalking, stepGoal } from '../data/walking';
import { svg } from '../ui/icons';
import type { IconName } from '../ui/icons';
import { ring } from './nutritionRings';

const DAY = 86_400_000;
const r0 = (n: number) => Math.round(n).toLocaleString();
const STRESS_COLORS = ['#2e9d6b', '#7fb83a', '#e5a00d', '#e03e3e'];

/** What the Home pages show now: which day, and which page. Kept while the app is open, so a redraw does not jump back. */
export const homeUi = { day: startOfDay(new Date()), page: 0 };

const isToday = () => dayKey(homeUi.day) === dayKey(new Date());
const mealsOf = (day: Date) => Food.inRange(day.getTime(), day.getTime() + DAY - 1);

function streak(): number {
  const has = (x: Date) => mealsOf(x).length > 0;
  const d = startOfDay(new Date());
  if (!has(d)) d.setDate(d.getDate() - 1);
  let n = 0;
  while (n < 365 && has(d)) { n += 1; d.setDate(d.getDate() - 1); }
  return n;
}

function stepsOn(d: AppData, day: Date): number | null {
  if (dayKey(day) === dayKey(new Date())) return d.byId.get('steps')?.today ?? currentWalking()?.days.find((x) => dayKey(x.date) === dayKey(day))?.steps ?? null;
  return currentWalking()?.days.find((x) => dayKey(x.date) === dayKey(day))?.steps ?? null;
}

// ---------- header ----------
export function homeHeader(): HTMLElement {
  const n = streak();
  const chip = el('div', 'hm-streak', undefined, svg('flame'), el('b', undefined, String(n)));
  chip.setAttribute('role', 'img');
  chip.setAttribute('aria-label', n === 1 ? '1 day of meals logged in a row' : `${n} days of meals logged in a row`);
  const refresh = el('button', 'icon-btn hm-refresh');
  refresh.type = 'button';
  refresh.setAttribute('aria-label', 'Refresh');
  refresh.append(svg('refresh'));
  refresh.addEventListener('click', () => { haptics.tap(); document.getElementById('refresh')?.click(); });
  return el('header', 'hm-head', undefined,
    el('div', 'hm-brand', undefined, el('span', 'hm-logo', undefined, svg('pulse')), el('span', 'hm-title', 'Health to AI')),
    el('div', 'hm-right', undefined, chip, refresh));
}

// ---------- the strip of days ----------
export function weekStrip(d: AppData): HTMLElement {
  const strip = el('div', 'week');
  strip.setAttribute('role', 'group');
  strip.setAttribute('aria-label', 'Pick a day');
  const today = startOfDay(new Date());
  const goal = calorieGoal();
  const sg = stepGoal();
  for (let i = -5; i <= 1; i++) {
    const date = new Date(today);
    date.setDate(date.getDate() + i);
    const future = i > 0;
    const steps = future ? null : stepsOn(d, date);
    const kcal = future ? 0 : Food.totalsOf(mealsOf(date)).kcal;
    const has = (steps ?? 0) > 0 || kcal > 0;
    const pct = Math.min(1, Math.max((steps ?? 0) / sg, kcal / goal));
    const C = 2 * Math.PI * 17;
    const b = el('button', `wd${dayKey(date) === dayKey(homeUi.day) ? ' on' : ''}${future ? ' future' : ''}`);
    b.type = 'button';
    b.disabled = future;
    b.setAttribute('aria-pressed', String(dayKey(date) === dayKey(homeUi.day)));
    b.setAttribute('aria-label', `${date.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}${has ? '' : ', nothing recorded'}`);
    const rg = el('span', 'wd-ring');
    rg.innerHTML = has
      ? `<svg viewBox="0 0 40 40" aria-hidden="true"><circle class="t" cx="20" cy="20" r="17"/><circle class="f" cx="20" cy="20" r="17" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}"/></svg>`
      : `<svg viewBox="0 0 40 40" aria-hidden="true"><circle class="dash" cx="20" cy="20" r="17"/></svg>`;
    rg.append(el('i', undefined, String(date.getDate()).padStart(2, '0')));
    b.append(el('span', 'wd-name', date.toLocaleDateString([], { weekday: 'short' })), rg);
    b.addEventListener('click', () => {
      if (dayKey(date) === dayKey(homeUi.day)) return;
      haptics.select();
      homeUi.day = date;
      requestRefresh();
    });
    strip.append(b);
  }
  return strip;
}

// ---------- the three pages ----------
const ico = (name: IconName) => el('span', 'pc-ico', undefined, svg(name));

function mini(value: string, label: string, pct: number, tone: string, icon: IconName, over = false): HTMLElement {
  const r = ring(pct, 62, 6, over, tone);
  r.centre.append(svg(icon));
  return el('div', 'pc small', undefined, el('b', undefined, value), el('span', 'pc-label', label), r.box);
}

function pageCalories(): HTMLElement {
  const goal = calorieGoal();
  const t = macroTargets(goal);
  const tot = Food.totalsOf(mealsOf(homeUi.day));
  const left = goal - tot.kcal;
  const over = left < 0;
  const big = ring(tot.kcal / goal, 104, 10, over, 'var(--accent)');
  big.centre.append(svg('flame'));
  const card = el('section', 'pc big', undefined, el('div', 'pc-text', undefined, el('b', 'num', r0(Math.abs(left))), el('span', 'pc-label', over ? 'Calories over' : 'Calories left')), big.box);
  const m = (name: string, v: number, target: number, tone: string, icon: IconName) => mini(`${r0(Math.abs(target - v))}g`, `${name} ${v > target ? 'over' : 'left'}`, v / target, tone, icon, v > target);
  return el('div', 'pg', undefined, card, el('div', 'pc-row', undefined, m('Protein', tot.protein, t.protein, '#e0523f', 'meat'), m('Carbs', tot.carbs, t.carbs, '#d9730d', 'flower'), m('Fat', tot.fat, t.fat, '#3b82c4', 'droplet')));
}

function pageBody(d: AppData): HTMLElement {
  const today = isToday();
  const sl = d.sleep.filter((s) => dayKey(new Date(s.end)) === dayKey(homeUi.day)).sort((a, b) => b.asleepMinutes - a.asleepMinutes)[0];
  const rhr = today ? d.byId.get('restingHeartRate')?.latest : undefined;
  const ox = today && d.spo2 ? d.spo2.latest.value : null;
  const row = el('div', 'pc-row', undefined,
    mini(sl ? fmtMinutes(sl.asleepMinutes) : '–', 'Slept', sl ? sl.asleepMinutes / 450 : 0, 'var(--sleep)', 'moon'),
    mini(rhr ? `${Math.round(rhr.value)}` : '–', 'Resting bpm', rhr ? 1 : 0, 'var(--heart)', 'pulse'),
    mini(ox !== null ? `${Math.round(ox)}%` : '–', 'Blood oxygen', ox !== null ? ox / 100 : 0, ox !== null && spo2Level(ox) !== 0 ? 'var(--warn)' : 'var(--good)', 'wind'));

  const st = today && d.stress ? (d.stress.today ?? d.stress.now?.score ?? null) : null;
  const lv = st !== null ? levelOf(st) : -1;
  const stress = el('section', 'pc stress');
  stress.append(el('div', 'pc-text', undefined,
    el('span', 'pc-label', 'Body stress'),
    el('div', 'stress-line', undefined, el('b', 'num', st !== null ? String(Math.round(st)) : '–'), ...(lv >= 0 ? [el('em', undefined, LEVELS[Math.max(0, lv)])] : []))));
  const bar = el('div', 'sbar');
  if (st !== null) {
    stress.style.setProperty('--lv', STRESS_COLORS[Math.max(0, lv)]);
    const mark = el('i');
    mark.style.left = `${Math.min(98, Math.max(2, st))}%`;
    bar.append(mark);
  }
  stress.append(bar, el('div', 'sbar-ends', undefined, el('span', undefined, 'Relaxed'), el('span', undefined, 'High')));
  if (today && st !== null) { stress.dataset.go = 'heart'; stress.setAttribute('role', 'link'); stress.tabIndex = 0; stress.setAttribute('aria-label', `Body stress ${Math.round(st)}, ${LEVELS[Math.max(0, lv)]}. Open Heart`); }
  return el('div', 'pg', undefined, row, stress);
}

function pageMove(d: AppData): HTMLElement {
  const today = isToday();
  const steps = stepsOn(d, homeUi.day);
  const goal = stepGoal();
  const rg = ring((steps ?? 0) / goal, 108, 10, false, 'var(--accent)');
  rg.centre.append(svg('steps'));
  const stepsCard = el('section', 'pc steps', undefined,
    el('div', 'pc-text', undefined, el('div', undefined, undefined, el('b', 'num', steps === null ? '–' : r0(steps)), el('small', undefined, ` /${r0(goal)}`)), el('span', 'pc-label', today ? 'Steps today' : 'Steps')),
    rg.box);
  stepsCard.dataset.go = 'activity';
  stepsCard.setAttribute('role', 'link');
  stepsCard.tabIndex = 0;
  stepsCard.setAttribute('aria-label', `Steps ${steps === null ? 'not recorded' : r0(steps)} of ${r0(goal)}. Open Activity`);

  const burned = today ? d.byId.get('calories')?.today : null;
  const burnCard = el('section', 'pc burn', undefined,
    el('div', 'burn-top', undefined, svg('flame'), el('b', 'num', burned ? r0(burned) : '–')),
    el('span', 'pc-label', 'Calories burned'),
    el('span', 'pc-sub', today ? 'Active energy from movement' : 'Shown for today'));

  const ml = waterOn(homeUi.day);
  const minus = el('button', 'wt-minus');
  minus.type = 'button';
  minus.textContent = '−';
  minus.setAttribute('aria-label', `Remove ${WATER_STEP} ml of water`);
  minus.hidden = ml === 0;
  minus.addEventListener('click', () => { haptics.select(); addWater(homeUi.day, -WATER_STEP); requestRefresh(); });
  const plus = el('button', 'wt-add', 'Log water');
  plus.type = 'button';
  plus.setAttribute('aria-label', `Add ${WATER_STEP} ml of water`);
  plus.addEventListener('click', () => { haptics.tap(); addWater(homeUi.day, WATER_STEP); requestRefresh(); });
  const water = el('section', 'pc water', undefined,
    el('span', 'pc-ico blue', undefined, svg('droplet')),
    el('div', 'pc-text', undefined, el('span', 'pc-label', 'Water'), el('div', undefined, undefined, el('b', 'num', r0(ml)), el('small', undefined, ` ml of ${r0(WATER_GOAL)}`))),
    minus, plus);
  return el('div', 'pg', undefined, el('div', 'pc-row two', undefined, stepsCard, burnCard), water);
}

export function dayPager(d: AppData): HTMLElement {
  const wrap = el('div', 'pager-wrap');
  const pager = el('div', 'pager');
  pager.setAttribute('role', 'group');
  pager.setAttribute('aria-label', 'Day summary pages, swipe sideways');
  const pages = [pageCalories(), pageBody(d), pageMove(d)];
  pager.append(...pages);
  const dots = el('div', 'dots');
  const dotEls = pages.map((_, i) => {
    const b = el('button', i === homeUi.page ? 'on' : '');
    b.type = 'button';
    b.setAttribute('aria-label', `Page ${i + 1} of ${pages.length}`);
    b.addEventListener('click', () => pager.scrollTo({ left: i * (pages[0].offsetWidth + 12), behavior: 'smooth' }));
    dots.append(b);
    return b;
  });
  let queued = false;
  pager.addEventListener('scroll', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const i = Math.max(0, Math.min(pages.length - 1, Math.round(pager.scrollLeft / (pages[0].offsetWidth + 12))));
      homeUi.page = i;
      dotEls.forEach((b, k) => b.classList.toggle('on', k === i));
    });
  }, { passive: true });
  requestAnimationFrame(() => { pager.scrollLeft = homeUi.page * (pages[0].offsetWidth + 12); });
  wrap.append(pager, dots);
  return wrap;
}

// ---------- meals of the day ----------
export function mealList(): HTMLElement {
  const today = isToday();
  const meals = mealsOf(homeUi.day).sort((a, b) => b.at - a.at);
  const title = today ? 'Recently logged' : `Logged ${homeUi.day.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}`;
  const box = el('section', 'meals', undefined, el('h2', undefined, title));
  if (!meals.length) {
    box.append(el('div', 'meal-empty', undefined,
      el('div', 'me-ghost', undefined, el('span', undefined, undefined, svg('food')), el('div', undefined, undefined, el('i'), el('i'))),
      el('p', undefined, today ? 'Tap + to add your first meal of the day' : 'No meals logged on this day')));
    return box;
  }
  const list = el('div', 'meal-list');
  for (const m of meals) {
    list.append(el('div', 'meal-row', undefined,
      el('span', 'pc-ico', undefined, svg(m.source === 'photo' ? 'camera' : 'food')),
      el('div', 'mr-text', undefined, el('b', undefined, m.name), el('small', undefined, `${new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · P ${r0(m.protein)}g · C ${r0(m.carbs)}g · F ${r0(m.fat)}g`)),
      el('div', 'mr-k', undefined, el('b', undefined, r0(m.kcal)), el('small', undefined, 'kcal'))));
  }
  box.append(list);
  return box;
}
