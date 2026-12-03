/** "Tonight" on the Sleep page: a suggested bedtime, how the amount of sleep is worked out, and last night against it. */
import { el } from '../core/util';
import type { AppData } from '../data/health';
import { fmtMinutes } from '../data/metrics';
import { clock, sleepNeed } from '../data/sleepNeed';
import { cardHead } from './components';
import { icon } from './icons';
import { infoButton } from './infoSheet';

const row = (name: string, value: string, strong = false) => el('li', `sn-row${strong ? ' total' : ''}`, undefined, el('span', undefined, name), el('b', undefined, value));

export function sleepNeedCard(d: AppData): HTMLElement | null {
  const n = sleepNeed(d);
  if (!n) return null;
  const card = el('section', 'card wide sn');
  card.dataset.g = 'sleep';
  const head = cardHead(icon('bed'), 'Tonight');
  head.append(infoButton('sleepNeed'));

  const main = n.bedtime !== null ? el('span', 'value', clock(n.bedtime), el('small', undefined, ' bedtime')) : el('span', 'value', fmtMinutes(n.needed), el('small', undefined, ' of sleep'));
  const sub = n.bedtime !== null && n.wake !== null
    ? `For ${fmtMinutes(n.needed)} of sleep and your usual ${clock(n.wake)} wake-up.`
    : `Aim for ${fmtMinutes(n.needed)} tonight.`;

  const pct = Math.min(100, Math.round((n.lastAsleep / n.needed) * 100));
  const fill = el('i');
  fill.style.width = `${Math.max(3, pct)}%`;

  card.append(
    head, main, el('span', 'sub', sub),
    el('ul', 'sn-rows', undefined,
      row('Baseline', fmtMinutes(n.baseline)),
      row('Catch-up from this week', n.catchUp > 0 ? `+${fmtMinutes(n.catchUp)}` : 'None needed'),
      row('Sleep needed', fmtMinutes(n.needed), true)),
    el('div', 'sn-last', undefined, el('span', undefined, 'Last night'), el('b', undefined, `${fmtMinutes(n.lastAsleep)} of ${fmtMinutes(n.needed)}`)),
    el('div', 'pbar', undefined, fill),
    el('span', 'src', 'Catch-up is a quarter of the sleep you missed over the last 7 nights, up to 1 hour. Naps are not counted. A rough guide, not medical advice.'),
  );
  return card;
}
