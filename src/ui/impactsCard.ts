/** "What affects your sleep": habits whose next night or next morning looked different in your own numbers. */
import { el } from '../core/util';
import type { AppData } from '../data/health';
import { MIN_DAYS, impacts } from '../data/impacts';
import { fmtMinutes } from '../data/metrics';
import { cardHead } from './components';
import { icon } from './icons';

export function impactsCard(d: AppData): HTMLElement | null {
  if (!d.insights?.trends) return null;
  const list = impacts(d);
  const card = el('section', 'card wide imp');
  card.dataset.g = 'sleep';
  card.append(cardHead(icon('trend'), 'What affects your sleep'));
  if (!list.length) {
    card.append(el('p', 'sub', `Nothing stands out yet. Answer the daily check-in on Home. A habit needs at least ${MIN_DAYS} days with it and ${MIN_DAYS} without before it shows here.`));
    return card;
  }
  const ul = el('ul', 'imp-list');
  for (const i of list) {
    const bits: string[] = [];
    if (i.sleep !== null) bits.push(`${fmtMinutes(Math.abs(i.sleep))} ${i.sleep < 0 ? 'less' : 'more'} sleep`);
    if (i.resting !== null) bits.push(`resting heart rate ${Math.abs(i.resting).toFixed(1)} bpm ${i.resting > 0 ? 'higher' : 'lower'}`);
    const worse = (i.sleep ?? 0) < 0 || (i.resting ?? 0) > 0;
    ul.append(el('li', `imp-row ${worse ? 'warn' : 'good'}`, undefined,
      el('b', undefined, i.label),
      el('span', 'imp-text', `Next day: ${bits.join(', ')}.`),
      el('small', undefined, `${i.nWith} days with, ${i.nWithout} without`)));
  }
  card.append(ul, el('p', 'sub', 'A pattern in your own numbers. It may be linked, and it does not prove a cause.'));
  return card;
}
