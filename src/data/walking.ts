/** Daily walking: steps per day for 30 days and per hour today, read once per refresh, plus the step goal. */
import type { HealthDataType } from '@capgo/capacitor-health';
import { DAY, dayKey, num, startOfDay } from '../core/util';
import { Health } from './health';

export interface Walking {
  /** 30 days, oldest first. steps is null when the watch gave no reading that day. */
  days: { date: Date; steps: number | null }[];
  /** Steps in each hour of today (index = hour), null for hours that have not started. */
  hourly: (number | null)[];
  loadedAt: number;
}

let walking: Walking | null = null;
export const currentWalking = () => walking;

const GOAL_KEY = 'h2ai.stepgoal';
export const DEFAULT_GOAL = 8000;
export const stepGoal = () => {
  try { const v = Number(localStorage.getItem(GOAL_KEY)); if (v >= 1000 && v <= 50_000) return v; } catch { /* blocked */ }
  return DEFAULT_GOAL;
};
export const setStepGoal = (v: number) => { try { localStorage.setItem(GOAL_KEY, String(Math.round(v))); } catch { /* blocked */ } };

export async function loadWalking(allowed: Set<HealthDataType>): Promise<void> {
  const now = new Date();
  const today = startOfDay(now);
  const from = new Date(today.getTime() - 29 * DAY);
  const days = Array.from({ length: 30 }, (_, i) => ({ date: new Date(from.getTime() + i * DAY), steps: null as number | null }));
  const hourly: (number | null)[] = Array.from({ length: 24 }, (_, h) => (h <= now.getHours() ? 0 : null));
  if (allowed.has('steps')) {
    try {
      const res = await Health.queryAggregated({ dataType: 'steps', startDate: from.toISOString(), endDate: now.toISOString(), bucket: 'day', aggregation: 'sum' });
      const index = new Map(days.map((d, i) => [dayKey(d.date), i]));
      for (const s of res.samples) {
        const i = index.get(dayKey(s.startDate));
        if (i !== undefined && num(s.value) && s.value > 0) days[i].steps = Math.round(s.value);
      }
    } catch { /* no steps */ }
    try {
      const res = await Health.queryAggregated({ dataType: 'steps', startDate: today.toISOString(), endDate: now.toISOString(), bucket: 'hour', aggregation: 'sum' });
      for (const s of res.samples) if (num(s.value)) hourly[new Date(s.startDate).getHours()] = Math.round(s.value);
    } catch { /* no hourly steps */ }
  }
  walking = { days, hourly, loadedAt: Date.now() };
}

export interface WalkStats {
  avg: number;
  best: { date: Date; steps: number } | null;
  onGoal: number;
  counted: number;
  /** Days in a row, ending today or yesterday, on or above the goal. */
  streak: number;
}

export function statsFor(days: Walking['days'], goal: number): WalkStats {
  const have = days.filter((d): d is { date: Date; steps: number } => d.steps !== null);
  const avg = have.length ? have.reduce((a, d) => a + d.steps, 0) / have.length : 0;
  const best = have.reduce<{ date: Date; steps: number } | null>((b, d) => (!b || d.steps > b.steps ? d : b), null);
  let streak = 0;
  // Today may still be in progress, so a streak may end yesterday.
  let i = days.length - 1;
  if ((days[i]?.steps ?? 0) < goal) i--;
  for (; i >= 0 && (days[i].steps ?? 0) >= goal; i--) streak++;
  return { avg, best, onGoal: have.filter((d) => d.steps >= goal).length, counted: have.length, streak };
}
