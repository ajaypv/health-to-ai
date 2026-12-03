/**
 * The three rings at the top of Home: Sleep, Recovery and Activity. Each ring is coloured by how the day is going, and says it is
 * still calibrating when there is not enough to work from. Tapping one opens a page with what is behind it.
 */
import { dayKey, el } from '../core/util';
import type { AppData } from '../data/health';
import { SLEEP_TARGET, recoveryLabel, sleepLabel } from '../data/insights';
import { fmtMinutes } from '../data/metrics';
import { stepGoal } from '../data/walking';
import { openDeepDive } from './deepDive';
import type { DeepKind } from './deepDive';
import { homeUi } from './homePager';

const tone = (kind: 'good' | 'warn' | 'bad') => (kind === 'good' ? 'var(--good)' : kind === 'warn' ? 'var(--warn)' : 'var(--bad)');

function gauge(kind: DeepKind, d: AppData, label: string, value: string, sub: string, pct: number, color: string): HTMLElement {
  const fill = el('i');
  fill.style.width = `${Math.round(Math.min(1, Math.max(0, pct)) * 100)}%`;
  fill.style.background = color;
  const item = el('button', 'ov-item', undefined, el('span', 'ov-label', label), el('b', 'ov-value', value), el('span', 'ov-sub', sub), el('span', 'ov-bar', undefined, fill));
  item.type = 'button';
  item.setAttribute('aria-label', `${label}: ${value}, ${sub}. See what is behind it.`);
  item.addEventListener('click', () => openDeepDive(kind, d));
  return item;
}

export function overviewRings(d: AppData): HTMLElement | null {
  if (dayKey(homeUi.day) !== dayKey(new Date())) return null;

  const score = d.insights?.sleep?.score;
  const night = d.sleep[0];
  let sleep: HTMLElement;
  if (score !== undefined) sleep = gauge('sleep', d, 'Sleep', String(score), sleepLabel(score), score / 100, tone(score >= 80 ? 'good' : score >= 60 ? 'warn' : 'bad'));
  else if (night) sleep = gauge('sleep', d, 'Sleep', fmtMinutes(night.asleepMinutes), 'asleep', night.asleepMinutes / SLEEP_TARGET, 'var(--sleep)');
  else sleep = gauge('sleep', d, 'Sleep', '–', 'No sleep yet', 0, 'var(--sleep)');

  const rec = d.insights?.recovery;
  const recovery = rec
    ? gauge('recovery', d, 'Recovery', String(rec.score), recoveryLabel(rec.score), rec.score / 100, tone(rec.score >= 70 ? 'good' : rec.score >= 40 ? 'warn' : 'bad'))
    : gauge('recovery', d, 'Recovery', '–', 'Calibrating', 0, 'var(--accent)');

  const steps = d.byId.get('steps')?.today ?? null;
  const goal = stepGoal();
  const activity = steps !== null
    ? gauge('activity', d, 'Activity', steps >= 1000 ? `${(steps / 1000).toFixed(1)}k` : String(Math.round(steps)), `${Math.round((steps / goal) * 100)}% of goal`, steps / goal, 'var(--activity)')
    : gauge('activity', d, 'Activity', '–', 'No steps yet', 0, 'var(--activity)');

  return el('section', 'ov', undefined, sleep, recovery, activity);
}
