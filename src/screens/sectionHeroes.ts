/**
 * The top of Heart, Sleep and Activity: one big figure with a ring, a few small ones, and a chart, in the same cards as Home, so
 * every section opens with its answer before the detail cards.
 */
import { dayKey, el } from '../core/util';
import type { AppData } from '../data/health';
import { METRICS, fmtMinutes } from '../data/metrics';
import { sleepLabel } from '../data/insights';
import { spo2Level } from '../data/spo2';
import { LEVELS, levelOf } from '../data/stress';
import { stepGoal } from '../data/walking';
import { svg } from '../ui/icons';
import { infoButton } from '../ui/infoSheet';
import type { InfoKey } from '../data/info';
import { sleepNightsChart, stepsWeekChart } from './aiCharts';
import { mini } from './homePager';
import { ring } from './nutritionRings';

const r0 = (n: number) => Math.round(n).toLocaleString();
const metricById = new Map(METRICS.map((m) => [m.id, m]));
const STRESS_COLORS = ['var(--good)', '#7fb83a', 'var(--warn)', 'var(--bad)'];

function bigCard(value: string, label: string, sub: string, pct: number, tone: string, icon: Parameters<typeof svg>[0], info?: InfoKey): HTMLElement {
  const rg = ring(pct, 104, 10, false, tone);
  rg.centre.append(svg(icon));
  const lab = el('span', 'pc-label', label);
  if (info) lab.append(infoButton(info));
  return el('section', 'pc big', undefined, el('div', 'pc-text', undefined, el('b', 'num', value), lab, el('span', 'pc-sub', sub)), rg.box);
}

function row(...cards: HTMLElement[]): HTMLElement | null {
  if (!cards.length) return null;
  return el('div', `pc-row${cards.length === 2 ? ' two' : ''}`, undefined, ...cards);
}

const chartCard = (c: HTMLElement | null) => (c ? el('section', 'pc chart', undefined, c) : null);

export function heartHero(d: AppData): HTMLElement | null {
  const rhr = d.byId.get('restingHeartRate')?.latest?.value;
  const hr = d.byId.get('heartRate')?.latest?.value;
  const main = rhr ?? hr;
  if (main === undefined) return null;
  const kids: HTMLElement[] = [bigCard(String(Math.round(main)), rhr !== undefined ? 'Resting heart rate' : 'Heart rate', 'beats a minute, latest reading', 1, 'var(--accent)', 'pulse', 'resting')];
  const minis: HTMLElement[] = [];
  const hrv = d.byId.get('heartRateVariability')?.latest?.value;
  if (hrv !== undefined) minis.push(mini(String(Math.round(hrv)), 'HRV, ms', Math.min(1, hrv / 100), 'var(--accent)', 'activity'));
  if (d.spo2) minis.push(mini(`${Math.round(d.spo2.latest.value)}%`, 'Blood oxygen', d.spo2.latest.value / 100, spo2Level(d.spo2.latest.value) === 0 ? 'var(--good)' : 'var(--warn)', 'wind'));
  const st = d.stress ? (d.stress.today ?? d.stress.now?.score ?? null) : null;
  if (st !== null) minis.push(mini(String(Math.round(st)), `Stress, ${LEVELS[levelOf(st)].toLowerCase()}`, st / 100, STRESS_COLORS[levelOf(st)], 'zap'));
  const r = row(...minis);
  const wrap = el('div', 'hero-stack', undefined, ...kids);
  if (r) wrap.append(r);
  return wrap;
}

export function sleepHero(d: AppData): HTMLElement | null {
  const s = d.sleep[0];
  if (!s) return null;
  const score = d.insights?.sleep?.score;
  const night = dayKey(new Date(s.end)) === dayKey(d.now);
  const wrap = el('div', 'hero-stack', undefined,
    bigCard(fmtMinutes(s.asleepMinutes), night ? 'Slept last night' : 'Last sleep', score !== undefined ? `Sleep score ${score}, ${sleepLabel(score).toLowerCase()}` : 'of a 7 h 30 m target', s.asleepMinutes / 450, 'var(--sleep)', 'moon', score !== undefined ? 'sleepScore' : undefined));
  const c = chartCard(sleepNightsChart(d));
  if (c) wrap.append(c);
  return wrap;
}

export function activityHero(d: AppData): HTMLElement | null {
  const steps = d.byId.get('steps')?.today;
  if (steps === undefined || steps === null) return null;
  const goal = stepGoal();
  const wrap = el('div', 'hero-stack', undefined, bigCard(r0(steps), 'Steps today', `of ${r0(goal)}`, steps / goal, 'var(--activity)', 'steps'));
  const minis: HTMLElement[] = [];
  const dist = d.byId.get('distance')?.today;
  if (dist) minis.push(mini(metricById.get('distance')!.format(dist), 'Distance', Math.min(1, steps / goal), 'var(--activity)', 'walk'));
  const kcal = d.byId.get('calories')?.today;
  if (kcal) minis.push(mini(r0(kcal), 'Active kcal', Math.min(1, kcal / 500), '#e0523f', 'flame'));
  const todays = d.workouts.filter((w) => dayKey(new Date(w.startDate)) === dayKey(d.now)).length;
  minis.push(mini(String(todays), todays === 1 ? 'Workout today' : 'Workouts today', Math.min(1, todays / 1), 'var(--workout)', 'dumbbell'));
  const r = row(...minis);
  if (r) wrap.append(r);
  const c = chartCard(stepsWeekChart());
  if (c) wrap.append(c);
  return wrap;
}
