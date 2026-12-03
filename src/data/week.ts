/** The last seven days of steps and workouts, read once per refresh, so Home can judge activity whatever range the screens show. */
import type { HealthDataType, Workout } from '@capgo/capacitor-health';
import { DAY, dayKey, num, startOfDay } from '../core/util';
import { Health } from './health';

export interface Week {
  /** Steps per day for the last 7 days, oldest first. null = no reading that day. */
  steps: (number | null)[];
  workouts: Workout[];
  loadedAt: number;
}

let week: Week | null = null;
export const currentWeek = () => week;

export async function loadWeek(allowed: Set<HealthDataType>): Promise<void> {
  const now = new Date();
  const from = startOfDay(new Date(now.getTime() - 6 * DAY));
  const steps: (number | null)[] = Array.from({ length: 7 }, () => null);
  let workouts: Workout[] = [];
  if (allowed.has('steps')) {
    try {
      const res = await Health.queryAggregated({ dataType: 'steps', startDate: from.toISOString(), endDate: now.toISOString(), bucket: 'day', aggregation: 'sum' });
      const index = new Map(steps.map((_, i) => [dayKey(new Date(from.getTime() + i * DAY).toISOString()), i]));
      for (const s of res.samples) {
        const i = index.get(dayKey(s.startDate));
        if (i !== undefined && num(s.value) && s.value > 0) steps[i] = s.value;
      }
    } catch { /* no steps this week */ }
  }
  if (allowed.has('workouts')) {
    try {
      workouts = (await Health.queryWorkouts({ startDate: from.toISOString(), endDate: now.toISOString(), limit: 100, ascending: false })).workouts;
    } catch { /* no workouts this week */ }
  }
  week = { steps, workouts, loadedAt: Date.now() };
}
