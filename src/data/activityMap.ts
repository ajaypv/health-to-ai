/**
 * How much each body part was used this week, from steps and workouts.
 *
 * A small hand-made table: what a kind of activity loads. The load is minutes times weight, scored against 150 weighted
 * minutes a week (the usual "150 minutes of moderate activity" reference). It says how much a part was used, not whether
 * that is right for you.
 */
import type { Workout } from '@capgo/capacitor-health';
import type { RegionId } from './nutrients';
import type { Week } from './week';

type Weights = Partial<Record<RegionId, number>>;

const WALK: Weights = { muscles: 0.6, bones: 0.7, heart: 0.5, lungs: 0.4 };
const MAP: [RegExp, Weights][] = [
  [/walk|hik/i, WALK],
  [/run|jog/i, { muscles: 0.8, bones: 0.9, heart: 0.9, lungs: 0.9 }],
  [/cycl|bik|spinning/i, { muscles: 0.8, heart: 0.8, lungs: 0.7, bones: 0.3 }],
  [/swim/i, { muscles: 0.8, heart: 0.8, lungs: 0.9, bones: 0.2 }],
  [/strength|weight|gym|crossfit|calisthen|lifting/i, { muscles: 1, bones: 0.7, heart: 0.4 }],
  [/yoga|pilates|stretch|tai/i, { muscles: 0.5, bones: 0.3, nerves: 0.3, brain: 0.2 }],
  [/dance|aerobic|hiit|row|elliptical|stair|boxing|martial/i, { muscles: 0.7, heart: 0.8, lungs: 0.7, bones: 0.4 }],
];
const FALLBACK: Weights = { muscles: 0.4, heart: 0.5, lungs: 0.4 };
export const WEEK_TARGET = 150;
export const STEP_TARGET = 8000;

export const ACTIVITY_REGIONS: RegionId[] = ['muscles', 'bones', 'heart', 'lungs', 'nerves', 'brain'];

const weightsOf = (w: Workout) => MAP.find(([re]) => re.test(String(w.workoutType)))?.[1] ?? FALLBACK;

export function activityScores(week: Week | null): Partial<Record<RegionId, number>> {
  if (!week) return {};
  const load: Partial<Record<RegionId, number>> = {};
  const add = (w: Weights, minutes: number) => {
    for (const [r, k] of Object.entries(w) as [RegionId, number][]) load[r] = (load[r] ?? 0) + minutes * k;
  };
  for (const w of week.workouts) add(weightsOf(w), w.duration / 60);
  const stepDays = week.steps.filter((v): v is number => v !== null);
  if (stepDays.length) {
    const avg = stepDays.reduce((a, b) => a + b, 0) / stepDays.length;
    add(WALK, Math.min(1, avg / STEP_TARGET) * WEEK_TARGET);
  }
  return Object.fromEntries(Object.entries(load).map(([r, v]) => [r, Math.min(1, (v as number) / WEEK_TARGET)]));
}

/** What a part was used for, in words, for the sheet. */
export function activityReasons(week: Week | null, region: RegionId): string[] {
  if (!week) return [];
  const out: string[] = [];
  const stepDays = week.steps.filter((v): v is number => v !== null);
  if (stepDays.length && WALK[region]) out.push(`Walking: about ${Math.round(stepDays.reduce((a, b) => a + b, 0) / stepDays.length).toLocaleString()} steps a day`);
  const byType = new Map<string, number>();
  for (const w of week.workouts) if (weightsOf(w)[region]) byType.set(String(w.workoutType), (byType.get(String(w.workoutType)) ?? 0) + w.duration / 60);
  for (const [t, m] of byType) out.push(`${t.replace(/([A-Z])/g, ' $1').toLowerCase()}: ${Math.round(m)} min this week`);
  return out;
}
