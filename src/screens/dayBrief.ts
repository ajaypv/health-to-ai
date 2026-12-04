/**
 * The top of Home, kept calm: one brief (the AI read of the day, as a single tappable row) and one card that shows the three
 * numbers that matter (steps, calories, sleep) as rings, with the vitals underneath. Everything else lives under "More details".
 */
import { haptics } from '../core/haptics';
import { statusStore } from '../core/ui';
import { DEMO, dayKey, el } from '../core/util';
import { cachedSummary } from '../data/summary';
import { apiKey } from '../data/gemini';
import { svg } from '../ui/icons';
import type { RegionId } from '../data/nutrients';
import { openSummarySheet } from './aiSummary';
import { ring } from './nutritionRings';

const r0 = (n: number) => Math.round(n).toLocaleString();

/** One row: the day's score and headline, or an invitation to make one. Opens the full summary. */
export function dayBrief(onArea: (id: RegionId) => void): HTMLElement {
  const s = cachedSummary();
  const row = el('button', 'brief');
  row.type = 'button';
  row.dataset.g = 'body';
  const open = () => { haptics.tap(); openSummarySheet(onArea); };
  row.addEventListener('click', open);

  if (!s) {
    row.classList.add('empty');
    const hasKey = !!apiKey.get() || DEMO;
    row.append(
      el('span', 'brief-badge', undefined, svg('sparkles')),
      el('span', 'brief-text', undefined, el('b', undefined, 'Read my day'), el('span', undefined, hasKey ? 'A plain summary of food, movement and sleep, with what to do next.' : 'Add a Gemini key to get a plain summary of your day.')),
      el('span', 'brief-go', undefined, svg('chevron')));
    return row;
  }
  const x = s.summary;
  const score = typeof x.score === 'number' ? x.score : null;
  const tone = score === null ? 'good' : score >= 80 ? 'good' : score >= 50 ? 'warn' : 'bad';
  let lead: HTMLElement;
  if (score !== null) {
    const r = ring(score / 100, 56, 6, false, tone === 'good' ? 'var(--good)' : tone === 'warn' ? 'var(--warn)' : 'var(--bad)');
    r.centre.append(el('b', undefined, String(score)));
    lead = r.box;
  } else lead = el('span', 'brief-badge', undefined, svg('sparkles'));
  const kicker = score === null ? 'Today’s read' : score >= 80 ? 'A good day' : score >= 50 ? 'A mixed day' : 'A day to look after';
  const counts = [x.todo.length ? `${x.todo.length} to do` : '', x.watch.length ? `${x.watch.length} to watch` : ''].filter(Boolean).join(' · ');
  row.append(lead,
    el('span', 'brief-text', undefined, el('small', undefined, kicker), el('h3', undefined, x.headline), ...(counts ? [el('span', undefined, counts)] : [])),
    el('span', 'brief-go', undefined, svg('chevron')));
  return row;
}

/** Range switch, last sync time and the export, moved here from the header so Home stays quiet. */
export function homeTools(): HTMLElement {
  const box = el('div', 'tools');
  const seg = el('div', 'seg');
  seg.setAttribute('role', 'group');
  seg.setAttribute('aria-label', 'Time range for the details below');
  const real = [...document.querySelectorAll<HTMLButtonElement>('[data-role="range"] button')];
  for (const r of real) {
    const b = el('button', undefined, r.textContent ?? '');
    b.type = 'button';
    b.setAttribute('aria-pressed', r.getAttribute('aria-pressed') ?? 'false');
    b.addEventListener('click', () => { haptics.select(); r.click(); });
    seg.append(b);
  }
  const copy = el('button', 'secondary', 'Copy my data for AI');
  copy.type = 'button';
  copy.addEventListener('click', () => { haptics.tap(); document.querySelector<HTMLElement>('[data-role="copy"]')?.click(); });
  box.append(seg, copy, el('p', 'sub', statusStore.get().message));
  return box;
}

let moreOpen = false;

/** Everything else on Home, folded away until asked for. */
export function moreDetails(...kids: Node[]): HTMLElement | null {
  if (!kids.length) return null;
  const box = el('details', 'fold');
  box.open = moreOpen;
  box.addEventListener('toggle', () => { moreOpen = box.open; });
  box.append(el('summary', undefined, undefined, el('span', undefined, 'More details'), svg('chevron')), ...kids);
  return box;
}
