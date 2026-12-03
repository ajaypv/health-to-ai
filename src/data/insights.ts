/**
 * Figures worked out on the phone from what Health Connect returns: a sleep score, heart rate while asleep,
 * heart-rate zones for workouts, 30-day trends and a recovery estimate. None of these are device scores.
 */
import type { HealthDataType, Workout } from '@capgo/capacitor-health';
import { DAY, dayKey, num, pool } from '../core/util';
import { Health } from './health';
import type { StressData } from './stress';
import type { InsightsExport, MetricResult, SleepSession } from './types';

export const SLEEP_TARGET = 450; // 7h 30m, in minutes
const HR = 'heartRate' as const;
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const std = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((v) => (v - m) ** 2))); };
const iso = (d: Date) => d.toISOString();

// ---------- sleep ----------
export interface SleepInsight {
  score: number;
  asleep: number;
  parts: { name: string; text: string; points: number; of: number }[];
  /** Average minutes asleep over the last 7 nights with data. */
  avg7: number | null;
  /** Minutes short of the target over the last 7 nights. */
  debt7: number;
  bedtime: { avg: string; spread: number; nights: number } | null;
  /** Heart rate during the latest sleep. */
  heart: { min: number; avg: number; belowDay: number | null } | null;
}

/** Minutes after 18:00, so a bedtime just after midnight sorts after one at 23:00. */
const bedMinutes = (iso0: string) => { const d = new Date(iso0); return (d.getHours() * 60 + d.getMinutes() - 18 * 60 + 1440) % 1440; };
const clockOf = (min: number) => { const t = (Math.round(min) + 18 * 60) % 1440; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };

export function sleepScore(last: SleepSession, spread: number | null) {
  const parts: SleepInsight['parts'] = [];
  const dur = clamp(last.asleepMinutes / SLEEP_TARGET, 0, 1) * 50;
  parts.push({ name: 'Time asleep', text: `${Math.floor(last.asleepMinutes / 60)}h ${Math.round(last.asleepMinutes % 60)}m of ${SLEEP_TARGET / 60}h`, points: dur, of: 50 });
  const deepRem = (last.stages.deep ?? 0) + (last.stages.rem ?? 0);
  if (deepRem > 0 && last.asleepMinutes > 0) {
    const share = deepRem / last.asleepMinutes;
    parts.push({ name: 'Deep and REM', text: `${Math.round(share * 100)}% of sleep (aim for about 35 to 45%)`, points: clamp(share / 0.4, 0, 1) * 25, of: 25 });
  }
  if (last.stages.awake !== undefined) {
    const awake = last.stages.awake;
    parts.push({ name: 'Time awake in bed', text: `${Math.round(awake)} min`, points: clamp(1 - awake / 90, 0, 1) * 15, of: 15 });
  }
  if (spread !== null) parts.push({ name: 'Bedtime regularity', text: `varies by about ${Math.round(spread)} min`, points: clamp(1 - (spread - 30) / 90, 0, 1) * 10, of: 10 });
  const got = parts.reduce((a, p) => a + p.points, 0);
  const max = parts.reduce((a, p) => a + p.of, 0);
  return { score: Math.round((got / max) * 100), parts };
}

export const sleepLabel = (score: number) => (score >= 80 ? 'Good' : score >= 60 ? 'Fair' : 'Poor');

export async function readSleepInsight(sleep30: SleepSession[], stress: StressData | null): Promise<SleepInsight | null> {
  const last = sleep30[0];
  if (!last) return null;
  const nights = sleep30.slice(0, 14).map((s) => bedMinutes(s.start));
  const spread = nights.length >= 3 ? std(nights) : null;
  const { score, parts } = sleepScore(last, spread);
  const week = sleep30.slice(0, 7);

  let heart: SleepInsight['heart'] = null;
  try {
    const { samples } = await Health.readSamples({ dataType: HR, startDate: last.start, endDate: last.end, limit: 2000, ascending: true });
    const v = samples.map((s) => s.value).filter(num);
    if (v.length >= 5) {
      const day = stress?.hours.filter((h) => !h.asleep).map((h) => h.hr) ?? [];
      const avg = mean(v);
      heart = { min: Math.min(...v), avg, belowDay: day.length ? Math.round(((mean(day) - avg) / mean(day)) * 100) : null };
    }
  } catch { /* heart rate while asleep is a bonus */ }

  return {
    score,
    asleep: last.asleepMinutes,
    parts,
    avg7: week.length ? mean(week.map((s) => s.asleepMinutes)) : null,
    debt7: week.reduce((a, s) => a + Math.max(0, SLEEP_TARGET - s.asleepMinutes), 0),
    bedtime: nights.length >= 3 ? { avg: clockOf(mean(nights)), spread: spread ?? 0, nights: nights.length } : null,
    heart,
  };
}

// ---------- 30-day trends ----------
export interface Trends {
  days: string[];
  resting: (number | null)[];
  sleep: (number | null)[];
  weight: (number | null)[];
  /** Daily averages of the vitals the Health Monitor compares with a usual range. */
  hrv: (number | null)[];
  breathing: (number | null)[];
  spo2: (number | null)[];
  restingLatest: number | null;
  /** Average of the earlier days, to compare the latest reading with. */
  restingBaseline: number | null;
}

const lastDays = (now: Date, n: number) => Array.from({ length: n }, (_, i) => dayKey(new Date(now.getTime() - (n - 1 - i) * DAY)));

export async function readTrends(allowed: Set<HealthDataType>, now: Date, sleep30: SleepSession[]): Promise<Trends> {
  const days = lastDays(now, 30);
  const from = new Date(now.getTime() - 29 * DAY);
  from.setHours(0, 0, 0, 0);
  const index = new Map(days.map((d, i) => [d, i]));
  const blank = () => days.map(() => null as number | null);

  const resting = blank();
  if (allowed.has('restingHeartRate')) {
    try {
      const res = await Health.queryAggregated({ dataType: 'restingHeartRate', startDate: iso(from), endDate: iso(now), bucket: 'day', aggregation: 'average' });
      for (const s of res.samples) { const i = index.get(dayKey(s.startDate)); if (i !== undefined && num(s.value)) resting[i] = s.value; }
    } catch { /* optional */ }
  }

  const weight = blank();
  if (allowed.has('weight')) {
    try {
      const { samples } = await Health.readSamples({ dataType: 'weight', startDate: iso(from), endDate: iso(now), limit: 200, ascending: true });
      for (const s of samples) { const i = index.get(dayKey(s.startDate)); if (i !== undefined && num(s.value)) weight[i] = s.value; }
    } catch { /* optional */ }
  }

  const dailyMean = async (id: HealthDataType, ok: (v: number) => boolean = () => true) => {
    const out = blank();
    if (!allowed.has(id)) return out;
    try {
      const { samples } = await Health.readSamples({ dataType: id, startDate: iso(from), endDate: iso(now), limit: 5000, ascending: true });
      const byDay = new Map<number, number[]>();
      for (const s of samples) {
        const i = index.get(dayKey(s.startDate));
        if (i !== undefined && num(s.value) && ok(s.value)) byDay.set(i, [...(byDay.get(i) ?? []), s.value]);
      }
      for (const [i, v] of byDay) out[i] = mean(v);
    } catch { /* optional */ }
    return out;
  };
  const [hrv, breathing, spo2] = await Promise.all([
    dailyMean('heartRateVariability'),
    dailyMean('respiratoryRate', (v) => v > 4 && v < 60),
    dailyMean('oxygenSaturation', (v) => v > 50 && v <= 100),
  ]);

  const sleep = blank();
  for (const s of sleep30) { const i = index.get(dayKey(s.end)); if (i !== undefined) sleep[i] = (sleep[i] ?? 0) + s.asleepMinutes; }

  const have = resting.filter(num);
  const older = resting.slice(0, 23).filter(num);
  return {
    days, resting, sleep, weight, hrv, breathing, spo2,
    restingLatest: have.length ? have[have.length - 1] : null,
    restingBaseline: older.length >= 5 ? mean(older) : null,
  };
}

// ---------- workouts ----------
export const ZONES = ['Easy', 'Light', 'Moderate', 'Hard', 'Max'] as const;
export interface WorkoutDetail { avg: number; max: number; zoneMinutes: number[]; maxHr: number }

/** Heart-rate zones as a share of an estimated maximum: the highest rate seen in the loaded workouts, at least 170. */
export async function readWorkoutDetails(workouts: Workout[]): Promise<Map<string, WorkoutDetail>> {
  const out = new Map<string, WorkoutDetail>();
  const list = workouts.slice(0, 20);
  const raw = await pool(list, 4, async (w) => {
    try {
      const { samples } = await Health.readSamples({ dataType: HR, startDate: w.startDate, endDate: w.endDate, limit: 1500, ascending: true });
      return samples.filter((s) => num(s.value)).map((s) => ({ t: new Date(s.startDate).getTime(), v: s.value })).sort((a, b) => a.t - b.t);
    } catch { return []; }
  });
  const maxHr = Math.max(170, ...raw.flat().map((s) => s.v));
  list.forEach((w, i) => {
    const s = raw[i];
    if (s.length < 3) return;
    const zoneMinutes = [0, 0, 0, 0, 0];
    s.forEach((p, k) => {
      const gap = k + 1 < s.length ? Math.min((s[k + 1].t - p.t) / 60_000, 2) : 1;
      const r = p.v / maxHr;
      zoneMinutes[r < 0.6 ? 0 : r < 0.7 ? 1 : r < 0.8 ? 2 : r < 0.9 ? 3 : 4] += gap;
    });
    out.set(w.startDate, { avg: mean(s.map((p) => p.v)), max: Math.max(...s.map((p) => p.v)), zoneMinutes, maxHr });
  });
  return out;
}

// ---------- recovery ----------
export interface Recovery { score: number; parts: { name: string; text: string; score: number }[] }
export const recoveryLabel = (s: number) => (s >= 70 ? 'Good' : s >= 40 ? 'Moderate' : 'Low');
export const recoveryAdvice = (s: number) => (s >= 70 ? 'A good day to push if you feel like it.' : s >= 40 ? 'Steady day: normal activity is fine.' : 'Take it easier today if you can.');

export function recovery(sleep: SleepInsight | null, trends: Trends, stress: StressData | null, now: Date): Recovery | null {
  const parts: (Recovery['parts'][number] & { w: number })[] = [];
  if (sleep) parts.push({ name: 'Last night\'s sleep', text: `${Math.floor(sleep.asleep / 60)}h ${Math.round(sleep.asleep % 60)}m asleep`, score: clamp((sleep.asleep / SLEEP_TARGET) * 100), w: 40 });
  if (trends.restingLatest !== null && trends.restingBaseline !== null) {
    const delta = trends.restingBaseline - trends.restingLatest; // lower than usual is good
    parts.push({ name: 'Resting heart rate', text: `${Math.round(trends.restingLatest)} bpm, usual ${Math.round(trends.restingBaseline)}`, score: clamp(75 + delta * 8), w: 35 });
  }
  if (stress) {
    const recent = stress.hours.filter((h) => h.score !== null && new Date(h.start).getTime() > now.getTime() - DAY).map((h) => h.score as number);
    if (recent.length >= 3) parts.push({ name: 'Stress, last 24 hours', text: `estimate ${Math.round(mean(recent))} / 100`, score: clamp(100 - mean(recent)), w: 25 });
  }
  if (parts.length < 2) return null;
  const w = parts.reduce((a, p) => a + p.w, 0);
  return { score: Math.round(parts.reduce((a, p) => a + p.score * p.w, 0) / w), parts: parts.map(({ name, text, score }) => ({ name, text, score: Math.round(score) })) };
}

// ---------- all together ----------
export interface Insights {
  sleep: SleepInsight | null;
  trends: Trends;
  workouts: Map<string, WorkoutDetail>;
  recovery: Recovery | null;
}

export async function readInsights(args: { allowed: Set<HealthDataType>; now: Date; sleep30: SleepSession[]; workouts: Workout[]; stress: StressData | null; results: MetricResult[] }): Promise<Insights> {
  const { allowed, now, sleep30, workouts, stress } = args;
  const [sleep, trends, details] = await Promise.all([
    readSleepInsight(sleep30, stress),
    readTrends(allowed, now, sleep30),
    allowed.has('heartRate') ? readWorkoutDetails(workouts) : Promise.resolve(new Map<string, WorkoutDetail>()),
  ]);
  return { sleep, trends, workouts: details, recovery: recovery(sleep, trends, stress, now) };
}

// ---------- for Copy for AI ----------
export function insightsExport(i: Insights, workouts: Workout[]): InsightsExport {
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const s = i.sleep;
  const t = i.trends;
  return {
    note: 'Worked out by the app from Health Connect data. These are not scores from the watch and are not medical measures.',
    sleepScore: s ? {
      score: s.score,
      label: sleepLabel(s.score),
      parts: s.parts.map((p) => ({ name: p.name, detail: p.text })),
      averageAsleepMinutesLast7Nights: s.avg7 === null ? undefined : Math.round(s.avg7),
      minutesShortOfTargetLast7Nights: Math.round(s.debt7),
      bedtime: s.bedtime ? { usual: s.bedtime.avg, variesByMinutes: Math.round(s.bedtime.spread), nights: s.bedtime.nights } : undefined,
      heartWhileAsleep: s.heart ? { lowest: Math.round(s.heart.min), average: Math.round(s.heart.avg), percentBelowDaytimeAverage: s.heart.belowDay ?? undefined } : undefined,
    } : undefined,
    recovery: i.recovery ? { score: i.recovery.score, label: recoveryLabel(i.recovery.score), parts: i.recovery.parts.map((p) => ({ name: p.name, detail: p.text, score: p.score })) } : undefined,
    trends30Days: t.days.flatMap((date, k) => {
      const row = { date, restingHeartRate: t.resting[k] ?? undefined, asleepMinutes: t.sleep[k] === null ? undefined : Math.round(t.sleep[k]!), weightKg: t.weight[k] === null ? undefined : r1(t.weight[k]!) };
      return row.restingHeartRate === undefined && row.asleepMinutes === undefined && row.weightKg === undefined ? [] : [row];
    }),
    workoutHeart: workouts.flatMap((w) => {
      const d = i.workouts.get(w.startDate);
      return d ? [{ start: w.startDate, type: w.workoutType, averageBpm: Math.round(d.avg), maxBpm: Math.round(d.max), minutesInZones: Object.fromEntries(ZONES.map((z, k) => [z, Math.round(d.zoneMinutes[k])])), estimatedMaxBpm: Math.round(d.maxHr) }] : [];
    }),
  };
}
