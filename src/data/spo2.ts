/** Blood oxygen (SpO2) detail: today by hour, each day's lowest, and the lowest reading while asleep. */
import { dayKey, num } from '../core/util';
import { Health } from './health';
import type { SleepSession } from './types';

export interface Spo2Reading { value: number; at: string }
export interface Spo2Data {
  count: number;
  latest: Spo2Reading;
  avg: number;
  lowest: Spo2Reading;
  /** Lowest reading in each hour of today (null when none). */
  hours: (number | null)[];
  days: { date: string; min: number; avg: number }[];
  /** The most recent sleep that has readings in it. */
  sleep: { start: string; end: string; min: Spo2Reading; avg: number; readings: number } | null;
}

/** 0 typical (95 and up), 2 lowish (90 to 94), 3 low (under 90). Same colour slots as the stress levels. */
export const spo2Level = (v: number): 0 | 2 | 3 => (v >= 95 ? 0 : v >= 90 ? 2 : 3);

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

export async function readSpo2(from: Date, to: Date, sleep: SleepSession[]): Promise<Spo2Data | null> {
  const { samples } = await Health.readSamples({ dataType: 'oxygenSaturation', startDate: from.toISOString(), endDate: to.toISOString(), limit: 3000, ascending: true });
  const rs = samples.filter((s) => num(s.value) && s.value > 50 && s.value <= 100).map((s) => ({ value: s.value, at: s.startDate, t: new Date(s.startDate).getTime() })).sort((a, b) => a.t - b.t);
  if (!rs.length) return null;

  const lowest = rs.reduce((a, b) => (b.value < a.value ? b : a));
  const today = dayKey(to);
  const hours: (number | null)[] = Array.from({ length: 24 }, () => null);
  for (const r of rs) {
    if (dayKey(r.at) !== today) continue;
    const h = new Date(r.at).getHours();
    hours[h] = hours[h] === null ? r.value : Math.min(hours[h]!, r.value);
  }

  const byDay = new Map<string, number[]>();
  for (const r of rs) byDay.set(dayKey(r.at), [...(byDay.get(dayKey(r.at)) ?? []), r.value]);
  const days = [...byDay].map(([date, v]) => ({ date, min: Math.min(...v), avg: mean(v) }));

  let asleep: Spo2Data['sleep'] = null;
  for (const s of sleep) {
    const a = new Date(s.start).getTime();
    const b = new Date(s.end).getTime();
    const inside = rs.filter((r) => r.t >= a && r.t <= b);
    if (!inside.length) continue;
    const min = inside.reduce((x, y) => (y.value < x.value ? y : x));
    asleep = { start: s.start, end: s.end, min: { value: min.value, at: min.at }, avg: mean(inside.map((r) => r.value)), readings: inside.length };
    break; // sleep is newest first
  }

  const last = rs[rs.length - 1];
  return {
    count: rs.length,
    latest: { value: last.value, at: last.at },
    avg: mean(rs.map((r) => r.value)),
    lowest: { value: lowest.value, at: lowest.at },
    hours,
    days,
    sleep: asleep,
  };
}
