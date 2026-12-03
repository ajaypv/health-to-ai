/**
 * Turns logged meals into "how well is each body region supported".
 *
 *   meal name ──► foods it mentions ──► nutrients ──► share of the daily target ──► score per region
 *
 * Pure functions, no DOM and no storage, so it can be tested on its own.
 *
 * Choices worth knowing:
 *  - Intake is averaged over the days that have at least one meal logged. A day with no log is "not logged", not "ate nothing".
 *  - Meal logs are rarely complete, so targets are scaled to the calories actually logged (down to 35% of a 2,000 kcal day).
 *    That makes the score about how nutrient-rich the logged food is, instead of punishing a log that only has two meals.
 *  - A nutrient counts at most 100% of its target. Eating twice the vitamin C does not make up for no calcium.
 *  - A meal's nutrients are scaled by its logged calories against the calories of the foods matched, so a big plate counts more.
 *  - Protein uses the logged grams, not the table, because the log has the real number.
 */
import type { FoodEntry } from './food';
import { FOODS, NUTRIENT_ORDER, matchFoods } from './foodDb';
import type { Amounts, Food } from './foodDb';
import { NUTRIENTS, REGIONS } from './nutrients';
import type { NutrientId, RegionId } from './nutrients';

export const zero = (): Amounts => Object.fromEntries(NUTRIENT_ORDER.map((id) => [id, 0])) as Amounts;

export interface Contribution {
  food: string;
  amounts: Amounts;
}

export interface MealNutrients {
  entry: FoodEntry;
  /** False when no food in the table matched the meal's name. */
  recognised: boolean;
  parts: Contribution[];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const scale = (a: Amounts, k: number): Amounts => Object.fromEntries(NUTRIENT_ORDER.map((id) => [id, a[id] * k])) as Amounts;

/** Nutrients of one logged meal, split by the food they came from. */
export function mealNutrients(entry: FoodEntry, foods: Food[] = matchFoods(entry.name)): MealNutrients {
  if (!foods.length) return { entry, recognised: false, parts: [] };
  const tableKcal = foods.reduce((a, f) => a + f.kcal, 0);
  const k = entry.kcal > 0 ? clamp(entry.kcal / tableKcal, 0.5, 2.5) : 1;
  const parts = foods.map((f) => ({ food: f.label, amounts: scale(f.per, k) }));
  const tableProtein = parts.reduce((a, p) => a + p.amounts.protein, 0);
  if (tableProtein > 0 && entry.protein > 0) {
    const fix = entry.protein / tableProtein;
    for (const p of parts) p.amounts.protein *= fix;
  }
  return { entry, recognised: true, parts };
}

export type Level = 'strong' | 'ok' | 'low' | 'none';
export const levelOf = (score: number | null): Level => (score === null ? 'none' : score >= 0.8 ? 'strong' : score >= 0.6 ? 'ok' : 'low');

export interface NutrientCover {
  id: NutrientId;
  /** Average per logged day, in the nutrient's own unit. */
  perDay: number;
  /** The full-day target. */
  target: number;
  /** The target after scaling to the calories logged. Shares are measured against this. */
  fair: number;
  /** perDay / fair, capped at 1. */
  share: number;
  /** The foods that gave the most of it, per logged day. */
  top: { food: string; amount: number }[];
}

export interface RegionCover {
  id: RegionId;
  /** 0 to 1, or null when no tracked nutrient maps to this region or nothing is logged. */
  score: number | null;
  level: Level;
  nutrients: NutrientCover[];
}

export interface Analysis {
  loggedDays: number;
  /** Average calories logged per logged day. */
  kcalPerDay: number;
  /** What fraction of a full day the targets were scaled to. */
  dayFraction: number;
  meals: number;
  recognisedMeals: number;
  nutrients: Record<NutrientId, NutrientCover>;
  regions: Record<RegionId, RegionCover>;
  /** Up to three regions that are least supported, lowest first. Empty when nothing is below the line. */
  focus: RegionId[];
}

const dayOf = (at: number) => {
  const d = new Date(at);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** Protein target: 0.8 g per kg of body weight when weight is known, else the 50 g Daily Value. */
export const proteinTarget = (weightKg: number | null) => (weightKg && weightKg > 30 && weightKg < 300 ? Math.round(weightKg * 0.8) : 50);

export const FOCUS_BELOW = 0.6;
const FULL_DAY_KCAL = 2000;
const MIN_DAY_FRACTION = 0.35;

export function analyse(entries: FoodEntry[], weightKg: number | null = null): Analysis {
  const meals = entries.map((e) => mealNutrients(e));
  const days = new Set(entries.map((e) => dayOf(e.at)));
  const n = Math.max(1, days.size);
  const kcalPerDay = entries.reduce((a, e) => a + e.kcal, 0) / n;
  const dayFraction = clamp(kcalPerDay / FULL_DAY_KCAL, MIN_DAY_FRACTION, 1);

  const total = zero();
  const byFood = new Map<NutrientId, Map<string, number>>(NUTRIENT_ORDER.map((id) => [id, new Map()]));
  for (const m of meals) {
    for (const p of m.parts) {
      for (const id of NUTRIENT_ORDER) {
        total[id] += p.amounts[id];
        const map = byFood.get(id)!;
        map.set(p.food, (map.get(p.food) ?? 0) + p.amounts[id]);
      }
    }
  }

  const nutrients = {} as Record<NutrientId, NutrientCover>;
  for (const def of NUTRIENTS) {
    const target = def.id === 'protein' ? proteinTarget(weightKg) : def.target;
    const perDay = total[def.id] / n;
    const fair = target * dayFraction;
    const top = [...byFood.get(def.id)!.entries()]
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([food, v]) => ({ food, amount: v / n }));
    nutrients[def.id] = { id: def.id, perDay, target, fair, share: clamp(perDay / fair, 0, 1), top };
  }

  const have = entries.length > 0;
  const regions = {} as Record<RegionId, RegionCover>;
  for (const r of REGIONS) {
    const list = NUTRIENTS.filter((def) => def.links.some((l) => l.region === r.id)).map((def) => nutrients[def.id]);
    const score = have && list.length ? list.reduce((a, c) => a + c.share, 0) / list.length : null;
    regions[r.id] = { id: r.id, score, level: levelOf(score), nutrients: list };
  }

  const focus = REGIONS.filter((r) => (regions[r.id].score ?? 1) < FOCUS_BELOW)
    .sort((a, b) => (regions[a.id].score ?? 1) - (regions[b.id].score ?? 1))
    .slice(0, 3)
    .map((r) => r.id);

  return { loggedDays: have ? days.size : 0, kcalPerDay, dayFraction, meals: entries.length, recognisedMeals: meals.filter((m) => m.recognised).length, nutrients, regions, focus };
}

export function fmtAmount(v: number, unit: string): string {
  const digits = v >= 100 ? 0 : v >= 10 ? 0 : v >= 1 ? 1 : 2;
  return `${v.toFixed(digits).replace(/\.0+$/, '')} ${unit}`;
}

/** Everyday foods that give the most of a nutrient per serving, for "try more of" suggestions. Skips heavy, calorie-dense ones. */
export function topSources(id: NutrientId, count = 3): Food[] {
  return FOODS.filter((f) => f.kcal <= 250 && f.per[id] > 0)
    .sort((a, b) => b.per[id] - a.per[id])
    .slice(0, count);
}
