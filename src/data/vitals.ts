/** The four vitals the Health Monitor compares with a person's own usual range. */
import type { AppData } from './health';
import { readingsLeft, readingsOf, statusOf, typicalRange } from './baseline';
import type { Range, Status } from './baseline';

export type VitalId = 'resting' | 'hrv' | 'breathing' | 'spo2';
export type Tone = 'good' | 'warn' | 'muted';

export interface Vital {
  id: VitalId;
  label: string;
  unit: string;
  digits: number;
  value: number;
  series: (number | null)[];
  range: Range | null;
  status: Status | null;
  /** More readings needed before a range can be shown. */
  left: number;
  tone: Tone;
}

interface Spec { id: VitalId; label: string; unit: string; digits: number; pick: (d: AppData) => (number | null)[] | undefined; bad: Status[] }

const SPECS: Spec[] = [
  { id: 'resting', label: 'Resting heart rate', unit: 'bpm', digits: 0, pick: (d) => d.insights?.trends.resting, bad: ['above'] },
  { id: 'hrv', label: 'Heart rate variability', unit: 'ms', digits: 0, pick: (d) => d.insights?.trends.hrv, bad: ['below'] },
  { id: 'breathing', label: 'Breathing rate', unit: '/min', digits: 1, pick: (d) => d.insights?.trends.breathing, bad: ['above', 'below'] },
  { id: 'spo2', label: 'Blood oxygen', unit: '%', digits: 0, pick: (d) => d.insights?.trends.spo2, bad: ['below'] },
];

export function vitals(d: AppData): Vital[] {
  const out: Vital[] = [];
  for (const s of SPECS) {
    const series = s.pick(d);
    if (!series) continue;
    const have = readingsOf(series);
    if (!have.length) continue;
    const value = have[have.length - 1];
    const range = typicalRange(series);
    const status = range ? statusOf(value, range) : null;
    out.push({ id: s.id, label: s.label, unit: s.unit, digits: s.digits, value, series, range, status, left: readingsLeft(series), tone: status === null ? 'muted' : s.bad.includes(status) ? 'warn' : 'good' });
  }
  return out;
}

export const fmtVital = (v: number, digits: number) => (digits ? (Math.round(v * 10 ** digits) / 10 ** digits).toFixed(digits) : String(Math.round(v)));
export const STATUS_TEXT: Record<Status, string> = { below: 'Below usual', within: 'In your range', above: 'Above usual' };
