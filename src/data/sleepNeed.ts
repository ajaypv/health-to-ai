/**
 * How much sleep tonight should be and when to go to bed, worked out on the phone: the 7 h 30 m target, plus a quarter of last week's
 * shortfall (never more than an hour), counted back from the person's usual wake-up time. Naps are not counted.
 */
import type { AppData } from './health';
import { SLEEP_TARGET } from './insights';

export interface SleepNeed {
  baseline: number;
  /** Extra minutes added for sleep missed over the last 7 nights. */
  catchUp: number;
  needed: number;
  /** Usual wake-up and the bedtime that fits, in minutes after midnight. Null when there are no sleeps to learn them from. */
  wake: number | null;
  bedtime: number | null;
  lastAsleep: number;
  debt: number;
}

const CATCH_UP_SHARE = 0.25;
const CATCH_UP_MAX = 60;

export function sleepNeed(d: AppData): SleepNeed | null {
  const s = d.insights?.sleep;
  if (!s) return null;
  const catchUp = Math.round(Math.min(CATCH_UP_MAX, s.debt7 * CATCH_UP_SHARE) / 5) * 5;
  const needed = SLEEP_TARGET + catchUp;
  const wakes = d.sleep.filter((x) => x.asleepMinutes >= 180).slice(0, 7).map((x) => { const e = new Date(x.end); return e.getHours() * 60 + e.getMinutes(); });
  const wake = wakes.length ? Math.round(wakes.reduce((a, b) => a + b, 0) / wakes.length) : null;
  const bedtime = wake === null ? null : (((wake - needed) % 1440) + 1440) % 1440;
  return { baseline: SLEEP_TARGET, catchUp, needed, wake, bedtime, lastAsleep: s.asleep, debt: s.debt7 };
}

export const clock = (min: number) => new Date(2000, 0, 1, Math.floor(min / 60), Math.round(min % 60)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
