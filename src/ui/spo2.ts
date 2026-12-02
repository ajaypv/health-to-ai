import { DAY, dayKey, el } from '../core/util';
import type { AppData } from '../data/health';
import { spo2Level } from '../data/spo2';
import { cardHead } from './components';
import { icon } from './icons';

const pct = (v: number) => `${Math.round(v * 10) / 10}%`;
const when = (iso: string) => {
  const d = new Date(iso);
  const day = dayKey(d) === dayKey(new Date()) ? 'today' : d.toLocaleDateString([], { weekday: 'short' });
  return `${day} ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toLowerCase()}`;
};
/** 85% sits at the bottom of the bars and 100% at the top, so small dips are easy to see. */
const height = (v: number) => `${Math.max(10, Math.min(100, ((v - 85) / 15) * 100))}%`;

function chart(d: AppData): HTMLElement {
  const s = d.spo2!;
  const wrap = el('div', 'bars sbars');
  wrap.setAttribute('aria-hidden', 'true');
  const add = (v: number | null, i: number) => {
    const bar = el('i', v === null ? 'empty' : `lv-${spo2Level(v)}`);
    bar.style.height = v === null ? '8%' : height(v);
    bar.style.setProperty('--i', String(i));
    wrap.append(bar);
  };
  if (d.days === 1) s.hours.forEach((v, h) => add(v, h));
  else {
    const byDay = new Map(s.days.map((x) => [x.date, x.min]));
    for (let i = 0; i < d.days; i++) add(byDay.get(dayKey(new Date(d.now.getTime() - (d.days - 1 - i) * DAY))) ?? null, i);
  }
  return wrap;
}

/** Blood oxygen detail card for the Heart tab. */
export function spo2Card(d: AppData): HTMLElement | null {
  const s = d.spo2;
  if (!s) return null;
  const card = el('div', 'card wide spo2');
  card.dataset.g = 'body';
  card.append(cardHead(icon('waves'), 'Blood oxygen (SpO2)'));
  card.append(el('span', `value lv-text-${spo2Level(s.latest.value)}`, pct(s.latest.value), el('small', undefined, `latest · ${when(s.latest.at)}`)));
  card.append(el('span', 'sub', `average ${pct(s.avg)} · lowest ${pct(s.lowest.value)} (${when(s.lowest.at)}) · ${s.count} readings`));
  if (s.sleep) {
    card.append(el('span', 'sub', `While asleep (${when(s.sleep.start)}): lowest ${pct(s.sleep.min.value)}, average ${pct(s.sleep.avg)}, ${s.sleep.readings} readings`));
  }
  card.append(chart(d), el('span', 'sub', d.days === 1 ? 'lowest reading in each hour, today' : 'lowest reading each day'));
  const legend = el('div', 'legend slegend');
  legend.append(el('span', 'lv-0', '95% and up'), el('span', 'lv-2', '90 to 94%'), el('span', 'lv-3', 'under 90%'));
  card.append(legend, el('span', 'src', 'Readings from your watch, which can be off if it was loose or you were moving. Not a medical measure: if you often see under 90%, or feel unwell, talk to a doctor.'));
  return card;
}
