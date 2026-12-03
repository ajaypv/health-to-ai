/**
 * What the app knows and what it does not.
 *
 * Each domain (food, activity, sleep, weight, medicines, health notes) gets a level from 0 (nothing) to 3 (enough to show),
 * worked out from real records. The body draws known parts as colour and unknown parts as faint outlines, and the single
 * best next thing to add is the one that would light up the most.
 */
import { app } from '../core/store';
import { DAY, startOfDay } from '../core/util';
import { ACTIVITY_REGIONS } from './activityMap';
import * as Food from './food';
import type { AppData } from './health';
import { NUTRIENTS, REGIONS } from './nutrients';
import type { RegionId } from './nutrients';
import { activeMedications, activeNotes } from './records';
import { currentWeek } from './week';

export type DomainId = 'food' | 'activity' | 'sleep' | 'weight' | 'meds' | 'notes';
export type ActionId = 'connect' | 'log-meal' | 'add-medicine' | 'log-weight' | 'add-note';
export type DataLevel = 0 | 1 | 2 | 3;

export interface Domain {
  id: DomainId;
  label: string;
  level: DataLevel;
  /** Parts of the body this domain gives information about. */
  regions: RegionId[];
  /** What to do when it is missing, and what that would show. */
  action: ActionId;
  actionLabel: string;
  why: string;
}

export interface Assessment {
  connected: boolean;
  domains: Record<DomainId, Domain>;
  /** The most useful thing to add next, or null when everything has enough. */
  next: Domain | null;
  /** Parts with enough data behind them to be drawn in colour. */
  known: Set<RegionId>;
}

export const FOOD_REGIONS = REGIONS.map((r) => r.id).filter((id) => NUTRIENTS.some((n) => n.links.some((l) => l.region === id)));
export const SLEEP_REGIONS: RegionId[] = ['brain', 'nerves', 'heart', 'glands', 'muscles'];

/** How many parts a domain lights when it is missing. Used to rank the next best step. */
const VALUE: Record<DomainId, number> = { food: FOOD_REGIONS.length, activity: ACTIVITY_REGIONS.length, sleep: SLEEP_REGIONS.length, meds: 2, weight: 1, notes: 1 };

const level = (n: number, a: number, b: number): DataLevel => (n <= 0 ? 0 : n < a ? 1 : n < b ? 2 : 3);

export function assess(d: AppData | null): Assessment {
  const connected = app.allowed.size > 0;
  const now = Date.now();
  const week = currentWeek();

  const mealDays = new Set(Food.inRange(startOfDay(new Date(now - 6 * DAY)).getTime(), now).map((e) => startOfDay(new Date(e.at)).getTime())).size;
  const stepDays = week?.steps.filter((v) => v !== null).length ?? 0;
  const activityScore = stepDays + (week?.workouts.length ? 2 : 0);
  const nights = d?.sleep.filter((s) => now - new Date(s.end).getTime() < 7 * DAY).length ?? 0;
  const series = d?.insights?.trends.weight ?? [];
  let weightAge: number | null = null;
  series.forEach((v, i) => { if (v !== null) weightAge = series.length - 1 - i; });
  const meds = activeMedications();

  const mk = (id: DomainId, label: string, lv: DataLevel, regions: RegionId[], action: ActionId, actionLabel: string, why: string): Domain => ({ id, label, level: lv, regions, action, actionLabel, why });
  const missingDays = Math.max(1, 3 - mealDays);
  const domains: Record<DomainId, Domain> = {
    food: mk('food', 'Food', level(mealDays, 3, 5), FOOD_REGIONS, 'log-meal', 'Log a meal',
      `Meals on ${missingDays} more day${missingDays > 1 ? 's' : ''} would show how food supports ${FOOD_REGIONS.length} parts of your body.`),
    activity: mk('activity', 'Activity', level(connected ? activityScore : 0, 3, 5), ACTIVITY_REGIONS, 'connect', connected ? 'Allow activity access' : 'Connect Health Connect',
      'Steps and workouts show which muscles, bones and your heart were used.'),
    sleep: mk('sleep', 'Sleep', level(nights, 3, 5), SLEEP_REGIONS, 'connect', connected ? 'Allow sleep access' : 'Connect Health Connect',
      'Sleep shows how well your brain, nerves and muscles can recover.'),
    weight: mk('weight', 'Weight', weightAge === null ? 0 : weightAge <= 14 ? 3 : 1, [], 'log-weight', 'Add your weight',
      'A recent weight sets your protein reference and shows the trend.'),
    meds: mk('meds', 'Medicines and supplements', meds.length ? (meds.some((m) => m.times.length) ? 3 : 2) : 0, [], 'add-medicine', 'Add medicines or supplements',
      'Track doses, set reminders and keep it all in one place.'),
    notes: mk('notes', 'Health notes', activeNotes().length ? 3 : 0, [], 'add-note', 'Add an injury or condition',
      'Notes mark the affected part on your body, next to your activity.'),
  };

  const known = new Set<RegionId>();
  if (domains.food.level >= 2) for (const r of FOOD_REGIONS) known.add(r);
  if (domains.activity.level >= 2) for (const r of ACTIVITY_REGIONS) known.add(r);
  if (domains.sleep.level >= 2) for (const r of SLEEP_REGIONS) known.add(r);
  for (const n of activeNotes()) if (n.region) known.add(n.region);

  let next: Domain | null;
  if (!connected) {
    // One step first, because connecting unlocks activity, sleep and weight together.
    next = { ...domains.activity, label: 'Health Connect', regions: [...ACTIVITY_REGIONS, ...SLEEP_REGIONS], action: 'connect', actionLabel: 'Connect Health Connect',
      why: 'Connect once to show activity, sleep and weight from your watch and apps.' };
  } else {
    const missing = (['food', 'activity', 'sleep', 'weight', 'meds'] as DomainId[]).filter((id) => domains[id].level < 2);
    missing.sort((a, b) => VALUE[b] * (3 - domains[b].level) - VALUE[a] * (3 - domains[a].level));
    next = missing.length ? domains[missing[0]] : domains.notes.level === 0 ? domains.notes : null;
  }
  return { connected, domains, next, known };
}
