import type { Workout } from '@capgo/capacitor-health';
import { dateTime, el, prettify } from '../core/util';
import type { AppData } from '../data/health';
import { SLEEP_TARGET, ZONES, recoveryAdvice, recoveryLabel, sleepLabel } from '../data/insights';
import type { WorkoutDetail } from '../data/insights';
import { fmtDistance, fmtMinutes } from '../data/metrics';
import { statusOf, typicalRange } from '../data/baseline';
import type { Range } from '../data/baseline';
import type { InfoKey } from '../data/info';
import { STATUS_TEXT, fmtVital } from '../data/vitals';
import { cardHead } from './components';
import { icon, workoutIcon } from './icons';
import { infoButton } from './infoSheet';
import { choice } from './sheet';
import { spark } from './spark';

const hm = (min: number) => fmtMinutes(Math.round(min));
const bar = (pct: number) => {
  const wrap = el('div', 'pbar');
  const fill = el('i');
  fill.style.width = `${Math.max(3, Math.min(100, pct))}%`;
  wrap.append(fill);
  return wrap;
};
const scoreClass = (kind: 'good' | 'mid' | 'low') => (kind === 'good' ? 'lv-text-0' : kind === 'mid' ? 'lv-text-2' : 'lv-text-3');

/** Rows of "name, detail, bar" shared by the sleep score and the recovery card. */
function parts(rows: { name: string; text: string; pct: number }[]): HTMLElement {
  const list = el('div', 'parts');
  for (const r of rows) list.append(el('div', 'part', undefined, el('div', 'part-top', undefined, el('b', undefined, r.name), el('span', undefined, r.text)), bar(r.pct)));
  return list;
}

// ---------- sleep ----------
export function sleepInsightCard(d: AppData): HTMLElement | null {
  const s = d.insights?.sleep;
  if (!s) return null;
  const card = el('div', 'card wide');
  card.dataset.g = 'sleep';
  const sh = cardHead(icon('moon'), 'Sleep score · estimated');
  sh.append(infoButton('sleepScore'));
  card.append(sh);
  const label = sleepLabel(s.score);
  card.append(el('span', `value ${scoreClass(label === 'Good' ? 'good' : label === 'Fair' ? 'mid' : 'low')}`, label, el('small', undefined, `${s.score} / 100`)));
  card.append(parts(s.parts.map((p) => ({ name: p.name, text: p.text, pct: (p.points / p.of) * 100 }))));
  const lines: string[] = [];
  if (s.avg7 !== null) lines.push(`Last 7 nights: average ${hm(s.avg7)}${s.debt7 > 30 ? `, ${hm(s.debt7)} short of the ${SLEEP_TARGET / 60}h target in total` : ', on target'}.`);
  if (s.bedtime) lines.push(`Usual bedtime ${s.bedtime.avg}, varying by about ${Math.round(s.bedtime.spread)} min over ${s.bedtime.nights} nights.`);
  if (s.heart) lines.push(`Heart rate while asleep: lowest ${Math.round(s.heart.min)}, average ${Math.round(s.heart.avg)} bpm${s.heart.belowDay !== null ? `, ${s.heart.belowDay}% below your daytime average` : ''}.`);
  for (const l of lines) card.append(el('span', 'sub', l));
  card.append(el('span', 'src', 'Worked out by this app from your sleep record: time asleep, deep and REM share, time awake and bedtime regularity. It is not the sleep score from your watch app.'));
  return card;
}

// ---------- recovery ----------
function recoveryCard(d: AppData): HTMLElement | null {
  const r = d.insights?.recovery;
  if (!r) return null;
  const label = recoveryLabel(r.score);
  const card = el('div', 'card wide');
  card.dataset.g = 'today';
  const rh = cardHead(icon('battery'), 'Recovery · estimated');
  rh.append(infoButton('recovery'));
  card.append(rh);
  card.append(el('span', `value ${scoreClass(label === 'Good' ? 'good' : label === 'Moderate' ? 'mid' : 'low')}`, label, el('small', undefined, `${r.score} / 100`)));
  card.append(el('span', 'sub', recoveryAdvice(r.score)));
  return card;
}

export function recoveryDetail(d: AppData): HTMLElement | null {
  const r = d.insights?.recovery;
  if (!r) return null;
  const card = recoveryCard(d)!;
  card.append(parts(r.parts.map((p) => ({ name: p.name, text: p.text, pct: p.score }))));
  card.append(el('span', 'src', 'Combines last night\'s sleep, your resting heart rate against your usual, and the stress estimate. A rough guide from this app, not a medical measure.'));
  return card;
}

// ---------- 30-day trends ----------
const rangeSub = (last: number, r: Range | null, unit: string, digits = 0) =>
  r ? `${STATUS_TEXT[statusOf(last, r)]}, usual ${fmtVital(r.lo, digits)} to ${fmtVital(r.hi, digits)} ${unit}` : 'Still learning your usual range';

export function trendCards(d: AppData): HTMLElement[] {
  const t = d.insights?.trends;
  if (!t) return [];
  const out: HTMLElement[] = [];
  const card = (slug: string, ic: Parameters<typeof icon>[0], title: string, value: string, sub: string, values: (number | null)[], label: string, info?: InfoKey) => {
    const band = typicalRange(values);
    const c = el('div', 'card wide trend');
    c.dataset.g = slug;
    const head = cardHead(icon(ic), title);
    if (info) head.append(infoButton(info));
    const plot = el('div', 'trend-plot');
    const paint = (n: number) => plot.replaceChildren(spark(values.slice(-n), `${label}, last ${n} days`, band));
    paint(30);
    const seg = choice<'7' | '14' | '30'>([['7', '7 days'], ['14', '14 days'], ['30', '30 days']], '30', (v) => paint(Number(v)));
    seg.classList.add('trend-seg');
    c.append(head, el('span', 'value', value), el('span', 'sub', sub), plot, seg);
    if (band) c.append(el('span', 'src', 'The shaded band is your usual range.'));
    out.push(c);
  };

  if (t.restingLatest !== null) {
    const diff = t.restingBaseline !== null ? Math.round(t.restingLatest - t.restingBaseline) : null;
    card('heart', 'heart', 'Resting heart rate', `${Math.round(t.restingLatest)} bpm`,
      diff === null ? 'Not enough earlier days to compare yet' : `${diff === 0 ? 'Same as' : `${Math.abs(diff)} bpm ${diff > 0 ? 'above' : 'below'}`} your usual ${Math.round(t.restingBaseline!)} bpm`,
      t.resting, 'Resting heart rate', 'resting');
  }
  const last = (a: (number | null)[]) => { const v = a.filter((x): x is number => x !== null); return v.length ? v[v.length - 1] : null; };
  const hrv = last(t.hrv);
  if (hrv !== null) card('heart', 'trend', 'Heart rate variability', `${Math.round(hrv)} ms`, rangeSub(hrv, typicalRange(t.hrv), 'ms'), t.hrv, 'Heart rate variability', 'hrv');
  const br = last(t.breathing);
  if (br !== null) card('sleep', 'wind', 'Breathing rate', `${fmtVital(br, 1)} /min`, rangeSub(br, typicalRange(t.breathing), '/min', 1), t.breathing, 'Breathing rate', 'breathing');
  const sleeps = t.sleep.filter((v): v is number => v !== null);
  if (sleeps.length) {
    const avg = sleeps.reduce((a, b) => a + b, 0) / sleeps.length;
    card('sleep', 'moon', 'Sleep', `${hm(avg)} a night`, `average over ${sleeps.length} nights with data`, t.sleep, 'Time asleep each night');
  }
  const kg = t.weight.filter((v): v is number => v !== null);
  if (kg.length) {
    const change = kg.length > 1 ? kg[kg.length - 1] - kg[0] : null;
    card('body', 'scale', 'Weight', `${Math.round(kg[kg.length - 1] * 10) / 10} kg`,
      change === null ? 'One reading in the last 30 days' : `${change > 0 ? '+' : change < 0 ? '−' : ''}${Math.abs(Math.round(change * 10) / 10)} kg since the first reading`,
      t.weight, 'Weight');
  }
  return out;
}

// ---------- workouts ----------
function zoneBar(det: WorkoutDetail): HTMLElement {
  const wrap = el('div');
  const total = det.zoneMinutes.reduce((a, b) => a + b, 0) || 1;
  const bar = el('div', 'stages zbar');
  bar.setAttribute('aria-hidden', 'true');
  det.zoneMinutes.forEach((m, i) => {
    if (m <= 0) return;
    const seg = el('i', `z${i}`);
    seg.style.flex = `${m / total} 1 0`;
    bar.append(seg);
  });
  const legend = el('div', 'legend zl');
  det.zoneMinutes.forEach((m, i) => { if (m >= 0.5) legend.append(el('span', `z${i}`, `${ZONES[i]} ${Math.round(m)} min`)); });
  wrap.append(bar, legend);
  return wrap;
}

function workoutRow(w: Workout, det: WorkoutDetail | undefined): HTMLElement {
  const bits = [w.totalDistance ? fmtDistance(w.totalDistance) : '', w.totalEnergyBurned ? `${Math.round(w.totalEnergyBurned)} kcal` : '', det ? `avg ${Math.round(det.avg)} bpm` : '', w.sourceName ?? ''].filter(Boolean);
  const head = el('div', 'wk-head', undefined,
    icon(workoutIcon(w.workoutType)),
    el('div', 'grow', undefined, el('b', undefined, prettify(w.workoutType)), el('small', undefined, [dateTime(w.startDate), ...bits].join(' · '))),
    el('span', 'end', fmtMinutes(w.duration / 60)));
  if (!det) return el('li', undefined, undefined, head);
  const body = el('div', 'wk-body', undefined,
    el('div', 'wk-stats', undefined,
      el('div', undefined, undefined, el('b', undefined, `${Math.round(det.avg)}`), el('span', undefined, 'avg bpm')),
      el('div', undefined, undefined, el('b', undefined, `${Math.round(det.max)}`), el('span', undefined, 'max bpm'))),
    zoneBar(det),
    el('span', 'src', `Zones are shares of an estimated maximum of ${Math.round(det.maxHr)} bpm.`));
  const li = el('li', 'wk');
  li.append(el('details', undefined, undefined, el('summary', undefined, undefined, head), body));
  return li;
}

export function workoutSection(d: AppData): HTMLElement[] {
  if (!d.workouts.length) return [];
  const details = d.insights?.workouts ?? new Map<string, WorkoutDetail>();
  const mins = d.workouts.reduce((a, w) => a + w.duration / 60, 0);
  const kcal = d.workouts.reduce((a, w) => a + (w.totalEnergyBurned ?? 0), 0);
  const zones = [0, 0, 0, 0, 0];
  for (const det of details.values()) det.zoneMinutes.forEach((m, i) => { zones[i] += m; });

  const summary = el('div', 'card wide');
  summary.dataset.g = 'workout';
  summary.append(cardHead(icon('dumbbell'), d.days === 1 ? 'Workouts today' : `Workouts, last ${d.days} days`));
  summary.append(el('span', 'value', `${d.workouts.length} ${d.workouts.length === 1 ? 'workout' : 'workouts'}`, el('small', undefined, fmtMinutes(mins))));
  summary.append(el('span', 'sub', kcal > 0 ? `${Math.round(kcal)} kcal burned in workouts` : 'Time spent in workouts'));
  if (zones.some((z) => z > 0)) {
    const total = zones.reduce((a, b) => a + b, 0);
    const wrap = zoneBar({ avg: 0, max: 0, maxHr: 0, zoneMinutes: zones });
    summary.append(wrap.firstElementChild!, wrap.lastElementChild!, el('span', 'sub', `Heart-rate zones across ${details.size} ${details.size === 1 ? 'workout' : 'workouts'}, ${Math.round(total)} min with heart rate.`));
  }

  const list = el('ul', 'list');
  for (const w of d.workouts.slice(0, 20)) list.append(workoutRow(w, details.get(w.startDate)));
  const hint = details.size ? el('p', 'sub', 'Tap a workout for heart rate and zones.') : el('span');
  return [summary, list, hint];
}
