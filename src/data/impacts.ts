/**
 * Impacts: what usually follows the days you did something. For each habit, the next night's sleep and the next morning's resting heart
 * rate on days with it are compared with days without it. It is a pattern in your own numbers, not a cause, so a habit needs at least
 * three days on each side and a difference big enough to matter before it is shown.
 */
import { dayKey } from '../core/util';
import { HABITS, readLog } from './checkin';
import type { AppData } from './health';
import { currentWalking, stepGoal } from './walking';
import { WATER_GOAL, waterOn } from './water';

export const MIN_DAYS = 3;
const SLEEP_MIN = 15; // minutes
const REST_MIN = 1; // beats per minute

export interface Impact {
  key: string;
  label: string;
  /** Days with / without the habit that had a next-day reading. */
  nWith: number;
  nWithout: number;
  /** With minus without; null when there are too few days or the gap is too small to matter. */
  sleep: number | null;
  resting: number | null;
}

const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const parse = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };

function compare(did: boolean[], next: (number | null)[], min: number): { diff: number | null; a: number; b: number } {
  const yes: number[] = [];
  const no: number[] = [];
  did.forEach((x, i) => {
    const v = next[i];
    if (v === null || v === undefined) return;
    (x ? yes : no).push(v);
  });
  const diff = yes.length >= MIN_DAYS && no.length >= MIN_DAYS ? avg(yes) - avg(no) : null;
  return { diff: diff !== null && Math.abs(diff) >= min ? diff : null, a: yes.length, b: no.length };
}

export function impacts(d: AppData): Impact[] {
  const t = d.insights?.trends;
  if (!t) return [];
  const days = t.days.slice(0, -1); // the last day has no next day yet
  const nextSleep = t.sleep.slice(1);
  const nextRest = t.resting.slice(1);

  const log = readLog();
  const steps = new Map((currentWalking()?.days ?? []).map((x) => [dayKey(x.date), x.steps]));
  const goal = stepGoal();

  const habits: { key: string; label: string; did: (boolean | null)[] }[] = [
    ...HABITS.map((h) => ({ key: h.key, label: h.label, did: days.map((k) => log[k]?.[h.key] ?? null) })),
    { key: 'steps', label: 'Reaching your step goal', did: days.map((k) => { const s = steps.get(k); return s === null || s === undefined ? null : s >= goal; }) },
    { key: 'water', label: 'Reaching your water goal', did: days.map((k) => { const ml = waterOn(parse(k)); return ml > 0 ? ml >= WATER_GOAL : null; }) },
  ];

  const out: Impact[] = [];
  for (const h of habits) {
    const keep = h.did.map((x) => x !== null);
    const did = h.did.filter((x): x is boolean => x !== null);
    const pick = (v: (number | null)[]) => v.filter((_, i) => keep[i]);
    const s = compare(did, pick(nextSleep), SLEEP_MIN);
    const r = compare(did, pick(nextRest), REST_MIN);
    if (s.diff === null && r.diff === null) continue;
    out.push({ key: h.key, label: h.label, nWith: Math.max(s.a, r.a), nWithout: Math.max(s.b, r.b), sleep: s.diff, resting: r.diff });
  }
  const size = (i: Impact) => Math.abs(i.sleep ?? 0) / 30 + Math.abs(i.resting ?? 0) / 2;
  return out.sort((a, b) => size(b) - size(a)).slice(0, 4);
}
