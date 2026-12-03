/**
 * The numbers behind the AI summary, drawn locally (no tokens): today against its target as bars, and the last seven days of
 * steps and sleep as columns with the target as a line.
 */
import { dayKey, el, startOfDay } from '../core/util';
import * as Food from '../data/food';
import { calorieGoal, macroTargets } from '../data/goals';
import type { AppData } from '../data/health';
import { fmtMinutes } from '../data/metrics';
import { LEVELS, levelOf } from '../data/stress';
import { currentWalking, stepGoal } from '../data/walking';

type Tone = 'good' | 'warn' | 'bad' | 'none';
interface Row { label: string; value: string; of: string; ratio: number; tone: Tone }

const r0 = (n: number) => Math.round(n).toLocaleString();
/** Bars run to 125% of the target so going past it is visible, with a tick where the target is. */
const SCALE = 1.25;

function todayRows(d: AppData): Row[] {
  const rows: Row[] = [];
  const goal = stepGoal();
  const steps = d.byId.get('steps')?.today;
  if (steps !== undefined && steps !== null) {
    const r = steps / goal;
    rows.push({ label: 'Steps', value: r0(steps), of: `of ${r0(goal)}`, ratio: r, tone: r >= 1 ? 'good' : r >= 0.6 ? 'warn' : 'bad' });
  }
  const sl = d.sleep[0];
  if (sl) {
    const m = sl.asleepMinutes;
    rows.push({ label: 'Sleep', value: fmtMinutes(m), of: 'of 7 h 30 m', ratio: m / 450, tone: m >= 420 ? 'good' : m >= 300 ? 'warn' : 'bad' });
  }
  const eaten = Food.totalsOf(Food.inRange(startOfDay(new Date()).getTime(), Date.now()));
  if (eaten.kcal > 0) {
    const kg = calorieGoal();
    const r = eaten.kcal / kg;
    rows.push({ label: 'Calories', value: r0(eaten.kcal), of: `of ${r0(kg)}`, ratio: r, tone: r > 1.1 ? 'bad' : r >= 0.5 ? 'good' : 'warn' });
    const pt = macroTargets(kg).protein;
    rows.push({ label: 'Protein', value: `${r0(eaten.protein)} g`, of: `of ${pt} g`, ratio: eaten.protein / pt, tone: eaten.protein / pt >= 0.8 ? 'good' : 'warn' });
  }
  if (d.stress) {
    const st = d.stress.today ?? d.stress.now?.score ?? null;
    if (st !== null) rows.push({ label: 'Body stress', value: `${Math.round(st)}`, of: LEVELS[levelOf(st)].toLowerCase(), ratio: st / 100 * 1.25 * 0.8, tone: levelOf(st) <= 1 ? 'good' : levelOf(st) === 2 ? 'warn' : 'bad' });
  }
  if (d.spo2) {
    const v = d.spo2.latest.value;
    rows.push({ label: 'Blood oxygen', value: `${Math.round(v)}%`, of: `lowest ${Math.round(d.spo2.lowest.value)}%`, ratio: v >= 95 ? 1 : v / 95, tone: v >= 95 ? 'good' : v >= 92 ? 'warn' : 'bad' });
  }
  return rows;
}

function bar(r: Row): HTMLElement {
  const track = el('div', 'cb-track');
  const fill = el('i');
  fill.style.width = `${Math.max(3, Math.min(1, r.ratio / SCALE) * 100)}%`;
  const tick = el('s');
  tick.style.left = `${(1 / SCALE) * 100}%`;
  track.append(fill, tick);
  return el('div', `cb-row ${r.tone}`, undefined,
    el('div', 'cb-top', undefined, el('span', undefined, r.label), el('b', undefined, r.value, el('small', undefined, ` ${r.of}`))),
    track);
}

interface Col { day: string; v: number | null }

function columns(title: string, cols: Col[], goal: number, fmt: (v: number) => string, tone: (v: number) => Tone): HTMLElement | null {
  if (!cols.some((c) => c.v)) return null;
  const max = Math.max(goal * 1.15, ...cols.map((c) => c.v ?? 0));
  const plot = el('div', 'cc-plot');
  const line = el('s');
  line.style.bottom = `${(goal / max) * 100}%`;
  plot.append(line);
  cols.forEach((c, i) => {
    const col = el('div', `cc-col ${c.v === null ? 'none' : tone(c.v)}${i === cols.length - 1 ? ' last' : ''}`);
    const b = el('i');
    b.style.height = c.v ? `${Math.max(4, (c.v / max) * 100)}%` : '2px';
    col.append(b);
    plot.append(col);
  });
  const days = el('div', 'cc-days', undefined, ...cols.map((c) => el('span', undefined, c.day)));
  const last = [...cols].reverse().find((c) => c.v);
  return el('div', 'cc', undefined, el('div', 'cc-head', undefined, el('b', undefined, title), el('span', undefined, last?.v ? `latest ${fmt(last.v)}` : '')), plot, days);
}

export function aiCharts(d: AppData): HTMLElement | null {
  const wrap = el('div', 'ai-charts');
  const rows = todayRows(d);
  if (rows.length) wrap.append(el('div', 'cb-list', undefined, ...rows.map(bar)));

  const w = currentWalking();
  const goal = stepGoal();
  const week = w?.days.slice(-7).map((x) => ({ day: x.date.toLocaleDateString([], { weekday: 'narrow' }), v: x.steps }));
  const stepsCols = week ? columns('Steps, 7 days', week, goal, r0, (v) => (v >= goal ? 'good' : v >= goal * 0.6 ? 'warn' : 'bad')) : null;
  if (stepsCols) wrap.append(stepsCols);

  // Sleep per night, one session per morning it ended on (the longest if there are several).
  const byDay = new Map<string, { end: Date; m: number }>();
  for (const s of d.sleep) {
    const k = dayKey(s.end);
    const have = byDay.get(k);
    if (!have || s.asleepMinutes > have.m) byDay.set(k, { end: new Date(s.end), m: s.asleepMinutes });
  }
  const nights = [...byDay.values()].sort((a, b) => a.end.getTime() - b.end.getTime()).slice(-7);
  const sleepCols = columns('Sleep, last nights', nights.map((n) => ({ day: n.end.toLocaleDateString([], { weekday: 'narrow' }), v: n.m })), 450, (v) => fmtMinutes(v), (v) => (v >= 420 ? 'good' : v >= 300 ? 'warn' : 'bad'));
  if (sleepCols) wrap.append(sleepCols);

  return wrap.childElementCount ? wrap : null;
}

/** Steps for the last seven days, as columns against the goal. */
export function stepsWeekChart(): HTMLElement | null {
  const w = currentWalking();
  const goal = stepGoal();
  const week = w?.days.slice(-7).map((x) => ({ day: x.date.toLocaleDateString([], { weekday: 'narrow' }), v: x.steps }));
  return week ? columns('Steps, 7 days', week, goal, r0, (v) => (v >= goal ? 'good' : v >= goal * 0.6 ? 'warn' : 'bad')) : null;
}

/** Time asleep for the last nights (the longest session of each morning), as columns against 7 h 30 m. */
export function sleepNightsChart(d: AppData): HTMLElement | null {
  const byDay = new Map<string, { end: Date; m: number }>();
  for (const s of d.sleep) {
    const k = dayKey(s.end);
    const have = byDay.get(k);
    if (!have || s.asleepMinutes > have.m) byDay.set(k, { end: new Date(s.end), m: s.asleepMinutes });
  }
  const nights = [...byDay.values()].sort((a, b) => a.end.getTime() - b.end.getTime()).slice(-7);
  return columns('Time asleep, last nights', nights.map((n) => ({ day: n.end.toLocaleDateString([], { weekday: 'narrow' }), v: n.m })), 450, (v) => fmtMinutes(v), (v) => (v >= 420 ? 'good' : v >= 300 ? 'warn' : 'bad'));
}
