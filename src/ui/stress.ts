import { DAY, dayKey, el } from '../core/util';
import type { AppData } from '../data/health';
import { LEVELS, levelOf } from '../data/stress';
import { cardHead } from './components';
import { icon } from './icons';
import { openBreathing } from './breathing';
import { infoButton } from './infoSheet';

const hourLabel = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric' }).toLowerCase();

/** Bars coloured by level. Day view: one bar per hour of today. Range view: one per day. */
function chart(d: AppData): HTMLElement {
  const s = d.stress!;
  const wrap = el('div', 'bars sbars');
  wrap.setAttribute('aria-hidden', 'true');
  const add = (score: number | null, kind = '', i = 0) => {
    const bar = el('i', score === null ? `empty ${kind}`.trim() : `lv-${levelOf(score)}`);
    bar.style.height = score === null ? '8%' : `${Math.max(14, score)}%`;
    bar.style.setProperty('--i', String(i));
    wrap.append(bar);
  };
  if (d.days === 1) {
    const today = dayKey(d.now);
    const byHour = new Map(s.hours.filter((h) => dayKey(h.start) === today).map((h) => [new Date(h.start).getHours(), h]));
    for (let h = 0; h < 24; h++) {
      const x = byHour.get(h);
      add(x ? x.score : null, x?.asleep ? 'asleep' : '', h);
    }
  } else {
    const byDay = new Map(s.days.map((x) => [x.date, x.score]));
    for (let i = 0; i < d.days; i++) add(byDay.get(dayKey(new Date(d.now.getTime() - (d.days - 1 - i) * DAY))) ?? null, '', i);
  }
  return wrap;
}

function legend(): HTMLElement {
  const box = el('div', 'legend slegend');
  LEVELS.forEach((name, i) => box.append(el('span', `lv-${i}`, name)));
  return box;
}

/** The estimated stress card. `compact` is the Today version: no legend, no footnote. */
export function stressCard(d: AppData, compact = false): HTMLElement | null {
  const s = d.stress;
  if (!s) return null;
  const headline = d.days === 1 ? s.now?.score : s.days.length ? Math.round(s.days.reduce((a, x) => a + x.score, 0) / s.days.length) : undefined;
  const card = el('div', 'card wide stress');
  card.dataset.g = 'stress';
  const head = cardHead(icon('brain'), 'Body stress · estimated');
  head.append(infoButton('stress'));
  card.append(head);

  if (headline === undefined) {
    card.append(el('span', 'value', 'Not enough calm time'), el('span', 'sub', 'Needs a few hours when you were awake and sitting still, with heart rate recorded.'));
    return card;
  }
  const level = levelOf(headline);
  const value = el('span', `value lv-text-${level}`, LEVELS[level], el('small', undefined, `${headline} / 100`));
  card.append(value);
  const sub = d.days === 1
    ? `${s.now ? `as of ${hourLabel(s.now.at)}` : ''}${s.today !== null ? ` · today so far ${s.today}` : ''}`
    : `average of ${s.days.length} ${s.days.length === 1 ? 'day' : 'days'}`;
  card.append(el('span', 'sub', sub), chart(d));
  if (d.days === 1) card.append(el('span', 'sub', 'by hour, today. Gaps are sleep or moving about.'));
  if (compact) return card;
  const breathe = el('button', 'breathe-btn', 'Breathe for 2 minutes');
  breathe.type = 'button';
  breathe.addEventListener('click', openBreathing);
  card.append(legend(), breathe);
  card.append(el('span', 'src', `Your heart rate compared with your ${s.baselineFrom === 'resting' ? 'resting rate' : 'lowest hours'} (${s.baseline} bpm), only in hours you were awake and still. It is not the stress score in Samsung Health: Samsung does not share that with other apps.`));
  return card;
}
