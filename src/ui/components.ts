import type { Workout } from '@capgo/capacitor-health';
import { haptics } from '../core/haptics';
import { requestAccess, toast } from '../core/ui';
import { DAY, ago, dateTime, dayKey, el, num, prettify, time } from '../core/util';
import { Health } from '../data/health';
import { fmtDistance, fmtMinutes } from '../data/metrics';
import type { Metric } from '../data/metrics';
import type { MetricResult, SleepSession } from '../data/types';
import { icon, metricIcon, workoutIcon } from './icons';

export const GROUP_SLUG: Record<Metric['group'], string> = { Activity: 'activity', 'Heart & stress': 'heart', Body: 'body', Nutrition: 'nutrition' };

/** A titled block with a coloured dot (colour comes from `data-g`). */
export function section(slug: string, title: string, ...kids: Node[]) {
  const sec = el('section', 'group');
  sec.dataset.g = slug;
  sec.append(el('h3', undefined, title), ...kids);
  return sec;
}

/** Bars for the last `days` days, today highlighted. */
export function bars(values: number[]) {
  const max = Math.max(...values, 1);
  const wrap = el('div', 'bars');
  values.forEach((v, i) => {
    const bar = el('i', i === values.length - 1 ? 'last' : v === 0 ? 'empty' : '');
    bar.style.height = `${Math.max(6, (v / max) * 100)}%`;
    bar.style.setProperty('--i', String(i));
    wrap.append(bar);
  });
  return wrap;
}

export function series(r: MetricResult, days: number, to: Date): number[] {
  const map = new Map((r.daily ?? []).map((d) => [d.date, d.value]));
  return Array.from({ length: days }, (_, i) => map.get(dayKey(new Date(to.getTime() - (days - 1 - i) * DAY))) ?? 0);
}

/** "42.9 ml/kg/min" -> big number, small unit. Text like "6h 44m" is left whole. */
export function splitUnit(text: string): [string, string] {
  const hit = /^(-?[\d.,/]+)\s+(\S.*)$/.exec(text);
  return hit ? [hit[1], hit[2]] : [text, ''];
}

export function valueEl(text: string) {
  const [n, u] = splitUnit(text);
  return el('span', 'value', n, ...(u ? [el('small', undefined, u)] : []));
}

export function cardHead(iconEl: HTMLElement, label: string) {
  return el('div', 'card-head', undefined, iconEl, el('span', 'label', label));
}

export function hourlyBars(hourly: (number | null)[]) {
  const vals = hourly.filter(num);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const wrap = el('div', 'bars');
  wrap.title = 'Average heart rate by hour, today';
  hourly.forEach((v, i) => {
    const bar = el('i', v === null ? 'empty' : i === new Date().getHours() ? 'last' : '');
    bar.style.height = v === null ? '6%' : `${25 + (hi === lo ? 40 : ((v - lo) / (hi - lo)) * 75)}%`;
    bar.style.setProperty('--i', String(i));
    wrap.append(bar);
  });
  return wrap;
}

export function metricCard(r: MetricResult, m: Metric, days: number, to: Date): HTMLElement {
  const card = el('div', 'card');
  card.dataset.g = GROUP_SLUG[m.group];
  card.append(cardHead(icon(metricIcon(m.id)), r.label));

  if (m.kind === 'sum') {
    card.append(valueEl(m.format(r.today ?? 0)));
    const total = (r.daily ?? []).reduce((a, d) => a + d.value, 0);
    card.append(el('span', 'sub', days === 1 ? 'today' : `today · avg ${m.format(total / days)} a day`));
    if (days > 1) card.append(bars(series(r, days, to)));
    return card;
  }

  const l = r.latest;
  card.append(l ? valueEl(l.text ?? m.format(l.value)) : el('span', 'value', '–'));
  if (l) card.append(el('span', 'sub', ago(l.at)));
  if (r.kind === 'stat' && num(r.avg) && num(r.min) && num(r.max)) {
    const [avg, unit] = splitUnit(m.format(r.avg));
    const range = `${splitUnit(m.format(r.min))[0]}–${splitUnit(m.format(r.max))[0]}`;
    card.append(el('span', 'sub', `avg ${avg} · range ${range} ${unit}`.trim()));
  }
  if (r.hourly) card.append(hourlyBars(r.hourly), el('span', 'sub', 'today by hour'));
  if (l?.source) card.append(el('span', 'src', l.source));
  return card;
}

export function stageBar(stages: Record<string, number>) {
  const entries = Object.entries(stages).filter(([, v]) => v > 0);
  if (!entries.length) return null;
  const bar = el('div', 'stages');
  bar.setAttribute('aria-hidden', 'true');
  for (const [k, v] of entries) {
    const seg = el('i', `st-${k}`);
    seg.style.flex = `${v} 1 0`;
    bar.append(seg);
  }
  const legend = el('div', 'legend');
  for (const [k, v] of entries) {
    const item = el('span', `st-${k}`, `${prettify(k)} ${fmtMinutes(v)}`);
    item.style.background = 'none';
    legend.append(item);
  }
  return [bar, legend];
}

export function lastSleepCard(sessions: SleepSession[], compact = false): HTMLElement | null {
  const last = sessions[0];
  if (!last) return null;
  const card = el('div', 'card');
  card.append(cardHead(icon('moon'), 'Last sleep'));
  card.append(el('span', 'value', fmtMinutes(last.asleepMinutes)));
  card.append(el('span', 'sub', `${time(last.start)} to ${time(last.end)}${!compact && last.source ? ` · ${last.source}` : ''}`));
  const sb = stageBar(last.stages);
  if (sb) card.append(...(compact ? [sb[0]] : sb));
  return card;
}

export function sleepList(sessions: SleepSession[]) {
  const list = el('ul', 'list');
  for (const s of sessions.slice(1, 15)) {
    list.append(
      el('li', undefined, undefined,
        el('div', 'grow', undefined, el('b', undefined, dateTime(s.start)), el('small', undefined, `${time(s.start)} to ${time(s.end)}`)),
        el('span', 'end', fmtMinutes(s.asleepMinutes))),
    );
  }
  return list;
}

export function workoutList(workouts: Workout[]) {
  const list = el('ul', 'list');
  for (const w of workouts.slice(0, 20)) {
    const bits = [
      w.totalDistance ? fmtDistance(w.totalDistance) : '',
      w.totalEnergyBurned ? `${Math.round(w.totalEnergyBurned)} kcal` : '',
      w.sourceName ?? '',
    ].filter(Boolean);
    list.append(
      el('li', undefined, undefined,
        icon(workoutIcon(w.workoutType)),
        el('div', 'grow', undefined, el('b', undefined, prettify(w.workoutType)), el('small', undefined, [dateTime(w.startDate), ...bits].join(' · '))),
        el('span', 'end', fmtMinutes(w.duration / 60))),
    );
  }
  return list;
}

export const note = (text: string) => el('p', 'note', text);

/** A message with the two ways to fix missing permissions: ask again, or open Health Connect itself. */
export function accessCard(message: string): HTMLElement {
  const allow = el('button', 'primary', 'Allow access');
  allow.addEventListener('click', () => { haptics.tap(); requestAccess(); });
  const open = el('button', 'secondary', 'Open Health Connect');
  open.addEventListener('click', () => {
    haptics.tap();
    Health.openHealthConnectSettings().catch(() => toast('Open Health Connect from your phone settings.'));
  });
  return el('div', 'note access', undefined,
    el('p', undefined, message),
    el('div', 'sheet-actions', undefined, allow, open),
    el('small', undefined, 'If the allow screen does not appear, Android has stopped asking. Tap Open Health Connect, then App permissions, then Health to AI, and switch the data on.'));
}

/** Marks a card as a shortcut to another tab. */
export function linkTo(node: HTMLElement, tab: string, label: string) {
  node.dataset.go = tab;
  node.tabIndex = 0;
  node.setAttribute('role', 'link');
  node.setAttribute('aria-label', label);
  return node;
}
