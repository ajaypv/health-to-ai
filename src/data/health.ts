import { Health as NativeHealth } from '@capgo/capacitor-health';
import type { HealthDataType, HealthSample, SleepStage, Workout } from '@capgo/capacitor-health';
import { DAY, DEMO, dayKey, errText, num, pool, prettify, startOfDay } from '../core/util';
import { demoHealth } from './demo';
import { METRICS } from './metrics';
import type { Metric } from './metrics';
import { readInsights } from './insights';
import type { Insights } from './insights';
import { readSpo2 } from './spo2';
import type { Spo2Data } from './spo2';
import { readStress } from './stress';
import type { StressData } from './stress';
import type { MetricResult, SleepSession } from './types';

export const Health = (DEMO ? demoHealth : NativeHealth) as typeof NativeHealth;
export const READ_TYPES: HealthDataType[] = [...METRICS.map((m) => m.id), 'sleep', 'workouts'];

const iso = (d: Date) => d.toISOString();
const newest = (a: HealthSample, b: HealthSample) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime();

async function aggDaily(id: HealthDataType, from: Date, to: Date) {
  const res = await Health.queryAggregated({ dataType: id, startDate: iso(from), endDate: iso(to), bucket: 'day', aggregation: 'sum' });
  return res.samples.filter((s) => num(s.value)).map((s) => ({ date: dayKey(s.startDate), value: s.value }));
}

async function samplesDaily(id: HealthDataType, from: Date, to: Date) {
  const { samples } = await Health.readSamples({ dataType: id, startDate: iso(from), endDate: iso(to), limit: 5000 });
  const byDay = new Map<string, number>();
  for (const s of samples) byDay.set(dayKey(s.startDate), (byDay.get(dayKey(s.startDate)) ?? 0) + s.value);
  return [...byDay].map(([date, value]) => ({ date, value }));
}

async function readMetric(m: Metric, from: Date, to: Date): Promise<MetricResult> {
  const r: MetricResult = { id: m.id, label: m.label, group: m.group, kind: m.kind, count: 0 };

  if (m.kind === 'sum') {
    const daily = m.aggregated ? await aggDaily(m.id, from, to) : await samplesDaily(m.id, from, to);
    r.daily = daily;
    r.count = daily.length;
    r.today = daily.find((d) => d.date === dayKey(to))?.value ?? 0;
    return r;
  }

  // 'latest' metrics are rare, so always look back 30 days (Health Connect's default access window).
  const windowFrom = m.kind === 'latest' ? new Date(to.getTime() - 30 * DAY) : from;
  const { samples } = await Health.readSamples({
    dataType: m.id,
    startDate: iso(windowFrom),
    endDate: iso(to),
    limit: m.kind === 'stat' ? 1000 : 50,
    ascending: false,
  });
  const sorted = [...samples].sort(newest);
  r.count = sorted.length;
  const last = sorted[0];
  if (last) {
    const text = m.id === 'bloodPressure' && num(last.systolic) && num(last.diastolic) ? `${Math.round(last.systolic)}/${Math.round(last.diastolic)} mmHg` : undefined;
    r.latest = { value: last.value, text, at: last.endDate, source: last.sourceName };
  }

  if (m.kind === 'stat') {
    if (m.aggregated) {
      // Exact avg/min/max from Health Connect, one bucket per day.
      const res = await Health.queryAggregated({ dataType: m.id, startDate: iso(from), endDate: iso(to), bucket: 'day', aggregation: ['average', 'min', 'max'] });
      const avgs = res.samples.map((s) => s.values.average).filter(num);
      const mins = res.samples.map((s) => s.values.min).filter(num);
      const maxs = res.samples.map((s) => s.values.max).filter(num);
      if (avgs.length) r.avg = avgs.reduce((a, b) => a + b, 0) / avgs.length;
      if (mins.length) r.min = Math.min(...mins);
      if (maxs.length) r.max = Math.max(...maxs);
    } else if (sorted.length) {
      const vals = sorted.map((s) => s.value);
      r.avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      r.min = Math.min(...vals);
      r.max = Math.max(...vals);
    }
    if (m.id === 'heartRate') {
      const res = await Health.queryAggregated({ dataType: 'heartRate', startDate: iso(startOfDay(to)), endDate: iso(to), bucket: 'hour', aggregation: 'average' });
      const hourly: (number | null)[] = Array.from({ length: 24 }, () => null);
      for (const s of res.samples) if (num(s.value)) hourly[new Date(s.startDate).getHours()] = s.value;
      if (hourly.some((v) => v !== null)) r.hourly = hourly;
    }
  }
  return r;
}

async function readSleep(from: Date, to: Date): Promise<SleepSession[]> {
  const { samples } = await Health.readSamples({ dataType: 'sleep', startDate: iso(from), endDate: iso(to), limit: 100, ascending: false });
  return [...samples].sort(newest).map((s) => {
    const stages: Record<string, number> = {};
    for (const st of (s.stages ?? []) as SleepStage[]) stages[st.stage] = (stages[st.stage] ?? 0) + st.durationMinutes;
    const asleep = s.hasStageData
      ? Object.entries(stages).filter(([k]) => k !== 'awake' && k !== 'inBed').reduce((a, [, v]) => a + v, 0)
      : s.value;
    return { start: s.startDate, end: s.endDate, totalMinutes: s.value, asleepMinutes: asleep, stages, source: s.sourceName };
  });
}

async function readWorkouts(from: Date, to: Date): Promise<Workout[]> {
  const res = await Health.queryWorkouts({ startDate: iso(from), endDate: iso(to), limit: 100, ascending: false });
  return res.workouts;
}

/** Everything the screens draw from, read in one pass. */
export interface AppData {
  now: Date;
  days: number;
  results: MetricResult[];
  withData: MetricResult[];
  byId: Map<HealthDataType, MetricResult>;
  sleep: SleepSession[];
  workouts: Workout[];
  /** Estimated body stress, or null when there is no heart rate to work from. */
  stress: StressData | null;
  /** Blood oxygen by hour, by day and while asleep, or null when there are no readings. */
  spo2: Spo2Data | null;
  /** Sleep score, trends, workout zones and recovery, or null if they could not be worked out. */
  insights: Insights | null;
  empty: string[];
  denied: string[];
  problems: string[];
}

const hasData = (r: MetricResult) => (r.kind === 'sum' ? (r.daily?.some((d) => d.value > 0) ?? false) : r.count > 0);

export async function fetchAll(allowed: Set<HealthDataType>, days: number): Promise<AppData> {
  const now = new Date();
  const from = startOfDay(new Date(now.getTime() - (days - 1) * DAY));
  const sleepFrom = new Date(Math.min(from.getTime(), now.getTime() - 36 * 3_600_000));
  const problems: string[] = [];

  const wanted = METRICS.filter((m) => allowed.has(m.id));
  const settled = await pool(wanted, 4, async (m) => {
    try {
      return await readMetric(m, from, now);
    } catch (e) {
      problems.push(`${m.label}: ${errText(e)}`);
      return null;
    }
  });
  const results = settled.filter((r): r is MetricResult => r !== null);

  let sleep: SleepSession[] = [];
  if (allowed.has('sleep')) {
    try { sleep = await readSleep(sleepFrom, now); } catch (e) { problems.push(`Sleep: ${errText(e)}`); }
  }
  let workouts: Workout[] = [];
  if (allowed.has('workouts')) {
    try { workouts = await readWorkouts(from, now); } catch (e) { problems.push(`Workouts: ${errText(e)}`); }
  }

  // The stress estimate needs heart rate; steps (to tell when you were still) and sleep make it better.
  let stress: StressData | null = null;
  if (allowed.has('heartRate')) {
    try {
      const rest = results.find((r) => r.id === 'restingHeartRate');
      stress = await readStress(from, now, sleep, rest?.avg ?? rest?.latest?.value);
    } catch (e) { problems.push(`Stress estimate: ${errText(e)}`); }
  }

  // Reaches back far enough to include last night's sleep, even on the Today range.
  let spo2: Spo2Data | null = null;
  if (allowed.has('oxygenSaturation')) {
    try { spo2 = await readSpo2(sleepFrom, now, sleep); } catch (e) { problems.push(`Blood oxygen detail: ${errText(e)}`); }
  }

  // Sleep score, 30-day trends, workout heart-rate zones and recovery all build on the reads above.
  let insights: Insights | null = null;
  try {
    let sleep30 = sleep;
    if (allowed.has('sleep') && days < 30) sleep30 = await readSleep(new Date(now.getTime() - 30 * DAY), now);
    insights = await readInsights({ allowed, now, sleep30: allowed.has('sleep') ? sleep30 : [], workouts, stress, results });
  } catch (e) { problems.push(`Insights: ${errText(e)}`); }

  const withData = results.filter(hasData);
  return {
    insights,
    stress,
    spo2,
    now,
    days,
    results,
    withData,
    byId: new Map(withData.map((r) => [r.id, r])),
    sleep,
    workouts,
    empty: results.filter((r) => !hasData(r)).map((r) => r.label),
    denied: [...METRICS.filter((m) => !allowed.has(m.id)).map((m) => m.label), ...(['sleep', 'workouts'] as const).filter((t) => !allowed.has(t)).map(prettify)],
    problems,
  };
}
