/**
 * Health Connect has no stress score, and Samsung keeps its own score inside Samsung Health, so no other app can read it.
 * This is an estimate worked out on the phone: how far your heart rate sits above your resting rate in hours when
 * you were awake and mostly still. The same idea wearables use (heart rate against a personal baseline), simpler.
 */
import type { HealthDataType } from '@capgo/capacitor-health';
import { dayKey, num } from '../core/util';
import { Health } from './health';
import type { SleepSession } from './types';

export interface StressHour {
  start: string;
  hr: number;
  /** null when asleep, moving about, or no heart rate: the hour is not scored. */
  score: number | null;
  asleep: boolean;
}
export interface StressDay { date: string; score: number; hours: number }
export interface StressData {
  /** Resting heart rate used as the baseline (bpm). */
  baseline: number;
  baselineFrom: 'resting' | 'lowest';
  hours: StressHour[];
  days: StressDay[];
  /** Most recent scored hour. */
  now: { score: number; at: string } | null;
  /** Average of today's scored hours. */
  today: number | null;
}

export type Level = 0 | 1 | 2 | 3;
export const LEVELS = ['Relaxed', 'Normal', 'Raised', 'High'] as const;
export const levelOf = (score: number): Level => (score < 30 ? 0 : score < 55 ? 1 : score < 75 ? 2 : 3);

const STILL_STEPS = 250; // steps in an hour below which you count as still
const clamp = (v: number) => Math.max(0, Math.min(100, v));
const scoreOf = (hr: number, baseline: number) => Math.round(clamp(((hr - baseline) / baseline - 0.05) / 0.6 * 100));
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

export async function readStress(from: Date, to: Date, sleep: SleepSession[], restingAvg: number | undefined): Promise<StressData | null> {
  const query = (dataType: HealthDataType, aggregation: 'average' | 'sum') =>
    Health.queryAggregated({ dataType, startDate: from.toISOString(), endDate: to.toISOString(), bucket: 'hour', aggregation });
  const [hrRes, stepRes] = await Promise.all([query('heartRate', 'average'), query('steps', 'sum').catch(() => ({ samples: [] }))]);

  const steps = new Map(stepRes.samples.map((s) => [new Date(s.startDate).getTime(), num(s.value) ? s.value : 0]));
  const sessions = sleep.map((s) => [new Date(s.start).getTime(), new Date(s.end).getTime()] as const);
  const raw = hrRes.samples.filter((s) => num(s.value)).map((s) => {
    const t = new Date(s.startDate).getTime();
    const mid = t + 1_800_000;
    return { start: s.startDate, t, hr: s.value, steps: steps.get(t) ?? 0, asleep: sessions.some(([a, b]) => mid >= a && mid <= b) };
  });
  if (!raw.length) return null;

  const rest = restingAvg && restingAvg > 30 ? restingAvg : undefined;
  const sorted = raw.map((h) => h.hr).sort((a, b) => a - b);
  const baseline = rest ?? sorted[Math.floor(sorted.length * 0.1)];

  const hours: StressHour[] = raw.map((h) => ({
    start: h.start,
    hr: h.hr,
    asleep: h.asleep,
    score: !h.asleep && h.steps < STILL_STEPS ? scoreOf(h.hr, baseline) : null,
  }));

  const byDay = new Map<string, number[]>();
  for (const h of hours) if (h.score !== null) byDay.set(dayKey(h.start), [...(byDay.get(dayKey(h.start)) ?? []), h.score]);
  const days = [...byDay].filter(([, v]) => v.length >= 3).map(([date, v]) => ({ date, score: Math.round(avg(v)), hours: v.length }));

  const scored = hours.filter((h) => h.score !== null);
  const last = scored[scored.length - 1];
  const todayKey = dayKey(to);
  const todayScores = scored.filter((h) => dayKey(h.start) === todayKey).map((h) => h.score as number);
  return {
    baseline: Math.round(baseline),
    baselineFrom: rest ? 'resting' : 'lowest',
    hours,
    days,
    now: last ? { score: last.score as number, at: last.start } : null,
    today: todayScores.length ? Math.round(avg(todayScores)) : null,
  };
}
