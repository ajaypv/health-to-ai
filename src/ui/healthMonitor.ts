/**
 * The Health Monitor: resting heart rate, HRV, breathing rate and blood oxygen, each as a dot on a bar with the shaded band of the
 * person's own usual range behind it. Until there is about a week of readings it says it is still calibrating.
 */
import { el } from '../core/util';
import type { AppData } from '../data/health';
import type { InfoKey } from '../data/info';
import { STATUS_TEXT, fmtVital, vitals } from '../data/vitals';
import type { Vital } from '../data/vitals';
import { cardHead } from './components';
import { icon } from './icons';
import { infoButton } from './infoSheet';

function bar(v: Vital): HTMLElement {
  const have = v.series.filter((x): x is number => x !== null);
  const pts = [...have, ...(v.range ? [v.range.lo, v.range.hi] : [])];
  let lo = Math.min(...pts);
  let hi = Math.max(...pts);
  const pad = Math.max((hi - lo) * 0.12, 0.5);
  lo -= pad;
  hi += pad;
  const pos = (x: number) => Math.max(0, Math.min(100, ((x - lo) / (hi - lo)) * 100));
  const track = el('div', 'hm-bar');
  track.setAttribute('aria-hidden', 'true');
  if (v.range) {
    const band = el('i', 'band');
    band.style.left = `${pos(v.range.lo).toFixed(1)}%`;
    band.style.width = `${(pos(v.range.hi) - pos(v.range.lo)).toFixed(1)}%`;
    track.append(band);
  }
  const dot = el('i', 'dot');
  dot.style.left = `${pos(v.value).toFixed(1)}%`;
  track.append(dot);
  return track;
}

function row(v: Vital): HTMLElement {
  const name = el('span', 'hm-name', v.label);
  name.append(infoButton(v.id as InfoKey));
  const usual = v.range
    ? `Usual ${fmtVital(v.range.lo, v.digits)} to ${fmtVital(v.range.hi, v.digits)} ${v.unit}`
    : `${v.left} more ${v.left === 1 ? 'day' : 'days'} of readings`;
  return el('li', `hm-row ${v.tone}`, undefined,
    el('div', 'hm-top', undefined, name, el('span', 'hm-val', undefined, el('b', undefined, fmtVital(v.value, v.digits)), el('small', undefined, ` ${v.unit}`))),
    bar(v),
    el('div', 'hm-foot', undefined, el('span', 'tag', v.status ? STATUS_TEXT[v.status] : 'Calibrating'), el('small', undefined, usual)));
}

export function healthMonitorCard(d: AppData): HTMLElement | null {
  const vs = vitals(d);
  if (!vs.length) return null;
  const ranged = vs.filter((v) => v.range);
  const within = ranged.filter((v) => v.status === 'within').length;
  const allIn = ranged.length > 0 && within === ranged.length;
  const head = ranged.length ? (allIn ? 'All in your range' : `${within} of ${ranged.length} in your range`) : 'Calibrating';
  const card = el('section', 'card wide hm');
  card.dataset.g = 'heart';
  card.append(
    cardHead(icon('pulse'), 'Health monitor'),
    el('span', `value hm-head${ranged.length && !allIn ? ' warn' : ''}`, head),
    el('span', 'sub', ranged.length ? 'Latest readings against your own usual range over the last 30 days.' : 'Needs about a week of readings to learn what is usual for you.'),
    el('ul', 'hm-list', undefined, ...vs.map(row)),
  );
  return card;
}
