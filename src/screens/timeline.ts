/**
 * Home's Timeline: one card for each of the last 30 days, newest first, joined by a line. The line runs from red through amber to green
 * with how the day went (steps against your goal, sleep against what you aim for), and every figure is written out beside its bar, so
 * the colour only backs the words up. A day with nothing recorded is a single quiet line. Tap a day to open it on Home.
 */
import { haptics } from '../core/haptics';
import { requestRefresh } from '../core/ui';
import { dayKey, el, startOfDay } from '../core/util';
import * as Food from '../data/food';
import { calorieGoal } from '../data/goals';
import type { AppData } from '../data/health';
import { SLEEP_TARGET } from '../data/insights';
import { fmtMinutes } from '../data/metrics';
import { stepGoal } from '../data/walking';
import { WATER_GOAL, waterOn } from '../data/water';
import { homeUi, mealsOf, stepsOn } from './homePager';
import type { HomeView } from './homePager';

const DAY = 86_400_000;
const DAYS = 30;

interface Day {
  date: Date;
  ago: number;
  steps: number | null;
  sleep: number | null;
  resting: number | null;
  kcal: number;
  water: number;
  /** 0 to 1 for how the day went, or null when there is nothing to judge it by. */
  score: number | null;
  quiet: boolean;
}

const mix = (from: string, to: string, share: number) => `color-mix(in oklab, ${to} ${Math.round(share * 100)}%, ${from})`;
function colourOf(score: number | null): string {
  if (score === null) return 'var(--line)';
  if (score < 0.5) return mix('var(--bad)', 'var(--warn)', score / 0.5);
  return mix('var(--warn)', 'var(--good)', Math.min(1, (score - 0.5) / 0.5));
}

function collect(d: AppData): Day[] {
  const t = d.insights?.trends;
  const at = new Map((t?.days ?? []).map((k, i) => [k, i]));
  const goal = stepGoal();
  const today = startOfDay(new Date());
  const out: Day[] = [];
  for (let ago = 0; ago < DAYS; ago++) {
    const date = new Date(today.getTime() - ago * DAY);
    date.setHours(0, 0, 0, 0);
    const i = at.get(dayKey(date));
    const raw = stepsOn(d, date);
    const steps = raw === null ? null : Math.round(raw);
    const sleep = i !== undefined ? t!.sleep[i] : null;
    const resting = i !== undefined ? t!.resting[i] : null;
    const kcal = Food.totalsOf(mealsOf(date)).kcal;
    const water = waterOn(date);
    const marks: number[] = [];
    if (steps !== null && steps > 0) marks.push(Math.min(1, steps / goal));
    if (sleep !== null && sleep > 0) marks.push(Math.min(1, sleep / SLEEP_TARGET));
    const score = marks.length ? marks.reduce((a, b) => a + b, 0) / marks.length : null;
    const quiet = score === null && kcal === 0 && water === 0 && (resting === null || resting === undefined);
    out.push({ date, ago, steps, sleep: sleep ?? null, resting: resting ?? null, kcal, water, score, quiet });
  }
  return out;
}

const dayLabel = (date: Date) => date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
const title = (x: Day) => (x.ago === 0 ? 'Today' : x.ago === 1 ? 'Yesterday' : dayLabel(x.date));
const k = (n: number) => (n >= 10_000 ? `${(n / 1000).toFixed(0)}k` : Math.round(n).toLocaleString());

function metric(label: string, value: string, pct: number, colour: string): HTMLElement {
  const fill = el('i');
  fill.style.width = `${Math.max(2, Math.round(Math.min(1, pct) * 100))}%`;
  fill.style.background = colour;
  return el('div', 'tl-m', undefined, el('span', 'tl-ml', label), el('span', 'tl-mv', value), el('span', 'tl-mb', undefined, fill));
}

function card(x: Day): HTMLElement {
  const goal = stepGoal();
  const rows: HTMLElement[] = [];
  if (x.steps !== null && x.steps > 0) rows.push(metric('Steps', x.steps.toLocaleString(), x.steps / goal, 'var(--activity)'));
  if (x.sleep !== null && x.sleep > 0) rows.push(metric('Sleep', fmtMinutes(x.sleep), x.sleep / SLEEP_TARGET, 'var(--sleep)'));
  if (x.kcal > 0) rows.push(metric('Meals', `${Math.round(x.kcal).toLocaleString()} kcal`, x.kcal / calorieGoal(), 'var(--nutrition)'));
  if (x.water > 0) rows.push(metric('Water', `${(x.water / 1000).toFixed(1)} L`, x.water / WATER_GOAL, 'var(--accent)'));
  const facts: string[] = [];
  if (x.resting !== null) facts.push(`Resting ${Math.round(x.resting)} bpm`);
  const head = el('div', 'tl-head', undefined,
    el('b', undefined, title(x)),
    el('span', 'tl-sub', x.ago <= 1 ? dayLabel(x.date) : `${x.ago} days ago`));
  const btn = el('button', 'tl-card', undefined, head, ...rows, ...(facts.length ? [el('span', 'tl-facts', facts.join(' · '))] : []));
  btn.type = 'button';
  btn.setAttribute('aria-label', `${title(x)}. Open this day.`);
  btn.addEventListener('click', () => {
    haptics.select();
    homeUi.day = x.date;
    homeUi.view = 'overview';
    requestRefresh();
    window.scrollTo(0, 0);
  });
  return btn;
}

function node(x: Day): HTMLElement {
  return el('span', `tl-node${x.quiet ? ' quiet' : ''}`, undefined,
    el('small', undefined, x.date.toLocaleDateString([], { weekday: 'short' })),
    el('b', undefined, String(x.date.getDate())));
}

export function timelineView(d: AppData): HTMLElement {
  const days = collect(d);
  const list = el('ol', 'tl');
  let month = '';
  days.forEach((x, i) => {
    const m = x.date.toLocaleDateString([], { month: 'long', year: x.date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
    if (m !== month) {
      month = m;
      const inMonth = days.filter((y) => y.date.toLocaleDateString([], { month: 'long', year: 'numeric' }) === x.date.toLocaleDateString([], { month: 'long', year: 'numeric' }));
      const steps = inMonth.map((y) => y.steps).filter((v): v is number => v !== null && v > 0);
      list.append(el('li', 'tl-month', undefined, el('b', undefined, m), el('span', undefined, steps.length ? `Average ${k(steps.reduce((a, b) => a + b, 0) / steps.length)} steps` : '')));
    }
    const next = days[i + 1];
    const li = el('li', `tl-day${x.quiet ? ' quiet' : ''}${i === days.length - 1 ? ' last' : ''}`);
    li.style.setProperty('--c', colourOf(x.score));
    li.style.setProperty('--n', next ? colourOf(next.score) : colourOf(x.score));
    li.append(node(x), x.quiet ? el('span', 'tl-none', `Nothing recorded on ${dayLabel(x.date)}`) : card(x));
    list.append(li);
  });
  const legend = el('div', 'tl-legend', undefined, el('span', undefined, 'A lighter day'), el('i'), el('span', undefined, 'On track'));
  return el('section', 'tl-wrap', undefined, legend, list);
}

const VIEWS: [HomeView, string][] = [['overview', 'Overview'], ['timeline', 'Timeline']];

/** The two-way switch at the top of Home. */
export function homeViewToggle(): HTMLElement {
  const seg = el('div', 'seg home-view');
  seg.setAttribute('role', 'group');
  seg.setAttribute('aria-label', 'Home view');
  for (const [v, label] of VIEWS) {
    const b = el('button', undefined, label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(homeUi.view === v));
    b.addEventListener('click', () => {
      if (homeUi.view === v) return;
      haptics.select();
      homeUi.view = v;
      try { localStorage.setItem('h2ai.home.view', v); } catch { /* storage blocked */ }
      requestRefresh();
    });
    seg.append(b);
  }
  return seg;
}
