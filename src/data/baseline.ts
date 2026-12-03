/**
 * "Your usual range": the middle of a person's own recent readings, so a number can be shown against their normal instead of a
 * textbook one. Needs a week of readings before it means anything; until then the screens say they are still calibrating.
 */
import { num } from '../core/util';

export interface Range { lo: number; hi: number; mean: number; n: number }
export type Status = 'below' | 'within' | 'above';

/** Earlier readings needed before a range is shown. */
export const MIN_READINGS = 7;

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
export const readingsOf = (values: (number | null)[]) => values.filter(num);

/** The usual range of a series, worked out from every reading except the latest one, which is what gets compared with it. */
export function typicalRange(values: (number | null)[]): Range | null {
  const have = readingsOf(values);
  if (have.length < MIN_READINGS + 1) return null;
  const base = have.slice(0, -1);
  const m = mean(base);
  const sd = Math.sqrt(mean(base.map((x) => (x - m) ** 2)));
  const half = Math.max(sd, Math.abs(m) * 0.03);
  return { lo: m - half, hi: m + half, mean: m, n: base.length };
}

export const statusOf = (v: number, r: Range): Status => (v < r.lo ? 'below' : v > r.hi ? 'above' : 'within');

/** How many more days of readings until a range can be shown. */
export const readingsLeft = (values: (number | null)[]) => Math.max(0, MIN_READINGS + 1 - readingsOf(values).length);
