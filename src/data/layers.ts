/**
 * What the body shows for each layer (Overview, Nutrition, Activity, Recovery, Health notes): a colour per part, which parts
 * pulse, and the one-line reason for the sheet. Parts without data behind them are drawn as faint outlines, and the parts the
 * next best step would light up carry a beacon.
 */
import { activityScores } from './activityMap';
import { analyse } from './coverage';
import type { Analysis } from './coverage';
import * as Food from './food';
import { SLEEP_REGIONS } from './gaps';
import type { Assessment } from './gaps';
import type { AppData } from './health';
import { REGIONS } from './nutrients';
import type { RegionId } from './nutrients';
import { activeNotes } from './records';
import { currentWeek } from './week';
import { DAY, startOfDay } from '../core/util';
import type { RegionLook } from '../ui/bodyViewer';

export type Layer = 'overview' | 'nutrition' | 'activity' | 'recovery' | 'notes';
export const LAYERS: { id: Layer; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'nutrition', label: 'Nutrition' },
  { id: 'activity', label: 'Activity' },
  { id: 'recovery', label: 'Recovery' },
  { id: 'notes', label: 'Notes' },
];

export type Status = 'strong' | 'ok' | 'low' | 'none';
export const statusOf = (s: number | null): Status => (s === null ? 'none' : s >= 0.8 ? 'strong' : s >= 0.6 ? 'ok' : 'low');
export const STATUS_COLOR: Record<Status, string> = { strong: '#22c55e', ok: '#2dd4bf', low: '#f59e0b', none: '#94a3b8' };
export const BEACON = '#378ADD';
export const NOTE_COLOR = '#7F77DD';
const GLOW: Record<Status, number> = { strong: 0.8, ok: 0.5, low: 0.55, none: 0 };

export interface Scores {
  nutrition: Analysis;
  /** per layer: score 0 to 1 for a part, or undefined when there is no data for it */
  by: Record<'nutrition' | 'activity' | 'recovery', Partial<Record<RegionId, number>>>;
  overview: Partial<Record<RegionId, number>>;
}

export function computeScores(d: AppData | null, a: Assessment): Scores {
  const now = Date.now();
  const weightKg = (() => {
    const s = (d?.insights?.trends.weight ?? []).filter((v): v is number => v !== null);
    return s.length ? s[s.length - 1] : null;
  })();
  const nutrition = analyse(Food.inRange(startOfDay(new Date(now - 6 * DAY)).getTime(), now), weightKg);

  const nut: Partial<Record<RegionId, number>> = {};
  if (a.domains.food.level >= 2) for (const r of REGIONS) { const s = nutrition.regions[r.id].score; if (s !== null) nut[r.id] = s; }

  const act: Partial<Record<RegionId, number>> = {};
  if (a.domains.activity.level >= 2) Object.assign(act, activityScores(currentWeek()));

  const rec: Partial<Record<RegionId, number>> = {};
  const sleepScore = d?.insights?.sleep?.score;
  if (a.domains.sleep.level >= 2 && sleepScore !== undefined) for (const r of SLEEP_REGIONS) rec[r] = sleepScore / 100;

  const overview: Partial<Record<RegionId, number>> = {};
  for (const r of REGIONS) {
    const v = [nut[r.id], act[r.id], rec[r.id]].filter((x): x is number => x !== undefined);
    if (v.length) overview[r.id] = v.reduce((p, c) => p + c, 0) / v.length;
  }
  return { nutrition, by: { nutrition: nut, activity: act, recovery: rec }, overview };
}

export interface LayerView {
  looks: Record<RegionId, RegionLook>;
  /** parts to pay attention to (amber pulse), lowest first */
  focus: RegionId[];
  scoreOf: (r: RegionId) => number | null;
}

export function layerView(layer: Layer, s: Scores, a: Assessment): LayerView {
  const notes = activeNotes();
  const noted = new Set(notes.flatMap((n) => (n.region ? [n.region] : [])));
  const table = layer === 'overview' ? s.overview : layer === 'notes' ? {} : s.by[layer];
  const beacons = new Set(a.next?.regions ?? []);

  const scored = REGIONS.filter((r) => table[r.id] !== undefined && !noted.has(r.id));
  const focus = layer === 'notes' ? [] : scored.filter((r) => (table[r.id] as number) < 0.6).sort((x, y) => (table[x.id] as number) - (table[y.id] as number)).slice(0, 3).map((r) => r.id);

  const looks = {} as Record<RegionId, RegionLook>;
  for (const r of REGIONS) {
    const score = table[r.id] ?? null;
    if (noted.has(r.id) && (layer === 'notes' || layer === 'overview')) {
      looks[r.id] = { color: NOTE_COLOR, glow: 0.9, pulse: true };
    } else if (layer === 'notes') {
      looks[r.id] = { color: STATUS_COLOR.none, glow: 0, pulse: false, dim: true };
    } else if (r.id === 'liver') {
      // No tracked data can reach this part, so it stays a calm neutral instead of a permanent "missing" beacon.
      looks[r.id] = { color: STATUS_COLOR.none, glow: 0, pulse: false };
    } else if (score === null) {
      looks[r.id] = { color: beacons.has(r.id) && layer === 'overview' ? BEACON : STATUS_COLOR.none, glow: 0, pulse: layer === 'overview' && beacons.has(r.id), dim: true };
    } else {
      const st = statusOf(score);
      looks[r.id] = { color: STATUS_COLOR[st], glow: GLOW[st], pulse: focus.includes(r.id) };
    }
  }
  return { looks, focus, scoreOf: (r) => table[r] ?? null };
}
