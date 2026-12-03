/**
 * Customise Home: which sections show under the day strip, and in what order. Two lists, "On Home" and "Not on Home", saved as soon
 * as something changes. The day strip itself always stays at the top.
 */
import { haptics } from '../core/haptics';
import { requestRefresh } from '../core/ui';
import { el } from '../core/util';
import { svg } from './icons';
import { makeSheet } from './sheet';

export type HomeKey = 'rings' | 'pager' | 'brief' | 'checkin' | 'meals' | 'body' | 'more';

export const HOME_PARTS: { key: HomeKey; label: string; sub: string }[] = [
  { key: 'rings', label: 'Sleep, recovery and activity rings', sub: 'Three rings that open each section' },
  { key: 'pager', label: 'Calories, body and movement cards', sub: 'Swipe between three pages' },
  { key: 'brief', label: 'Your day in one line', sub: 'The AI read of today' },
  { key: 'checkin', label: 'Daily check-in', sub: 'Three yes or no questions' },
  { key: 'meals', label: 'Recently logged', sub: 'Meals you added' },
  { key: 'body', label: '3D body', sub: 'Tap a part for what supports it' },
  { key: 'more', label: 'More details', sub: 'Highlights and 30-day trends' },
];

const KEY = 'h2ai.home.layout';
interface Layout { order: HomeKey[]; hidden: HomeKey[] }
const ALL = HOME_PARTS.map((p) => p.key);
const label = new Map(HOME_PARTS.map((p) => [p.key, p]));

function read(): Layout {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Layout> | null;
    const order = (o?.order ?? []).filter((k): k is HomeKey => ALL.includes(k));
    for (const k of ALL) if (!order.includes(k)) order.push(k);
    return { order, hidden: (o?.hidden ?? []).filter((k): k is HomeKey => ALL.includes(k)) };
  } catch { return { order: [...ALL], hidden: [] }; }
}
const save = (l: Layout) => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* blocked */ } };

/** The sections to show, in order. */
export function homeOrder(): HomeKey[] {
  const l = read();
  return l.order.filter((k) => !l.hidden.includes(k));
}

export function openHomeLayout() {
  const s = makeSheet('Customise Home');
  s.body.classList.add('layout-sheet');
  let changed = false;
  const lists = el('div', 'layout-lists');

  const arrow = (dir: -1 | 1, text: string, disabled: boolean, run: () => void) => {
    const b = el('button', `lay-btn ${dir < 0 ? 'up' : 'down'}`);
    b.type = 'button';
    b.disabled = disabled;
    b.setAttribute('aria-label', text);
    b.append(svg('chevron'));
    b.addEventListener('click', run);
    return b;
  };

  const paint = () => {
    const l = read();
    const on = l.order.filter((k) => !l.hidden.includes(k));
    const off = l.order.filter((k) => l.hidden.includes(k));
    const commit = (next: Layout) => { save(next); changed = true; haptics.select(); paint(); };
    const move = (k: HomeKey, dir: -1 | 1) => {
      const shown = on.slice();
      const i = shown.indexOf(k);
      const j = i + dir;
      if (j < 0 || j >= shown.length) return;
      [shown[i], shown[j]] = [shown[j], shown[i]];
      commit({ order: [...shown, ...off], hidden: l.hidden });
    };
    const toggle = (k: HomeKey, show: boolean) => commit({ order: l.order, hidden: show ? l.hidden.filter((x) => x !== k) : [...l.hidden, k] });

    const group = (title: string, keys: HomeKey[], shown: boolean) => {
      const ul = el('ul', 'lay-list');
      if (!keys.length) ul.append(el('li', 'lay-empty', shown ? 'Nothing is on Home. Add a section below.' : 'Everything is on Home.'));
      keys.forEach((k, i) => {
        const p = label.get(k)!;
        const sw = el('button', `lay-btn ${shown ? 'remove' : 'add'}`);
        sw.type = 'button';
        sw.setAttribute('aria-label', `${shown ? 'Remove' : 'Add'} ${p.label}`);
        sw.textContent = shown ? 'Remove' : 'Add';
        sw.addEventListener('click', () => toggle(k, !shown));
        ul.append(el('li', 'lay-row', undefined,
          el('div', 'grow', undefined, el('b', undefined, p.label), el('small', undefined, p.sub)),
          ...(shown ? [arrow(-1, `Move ${p.label} up`, i === 0, () => move(k, -1)), arrow(1, `Move ${p.label} down`, i === keys.length - 1, () => move(k, 1))] : []),
          sw));
      });
      return el('section', undefined, undefined, el('h3', undefined, title), ul);
    };
    lists.replaceChildren(group('On Home', on, true), group('Not on Home', off, false));
  };

  const reset = el('button', 'link-btn', 'Reset to default');
  reset.type = 'button';
  reset.addEventListener('click', () => { save({ order: [...ALL], hidden: [] }); changed = true; haptics.tap(); paint(); });

  paint();
  s.dlg.addEventListener('close', () => { if (changed) requestRefresh(); });
  s.body.append(el('p', 'sub', 'Choose what shows under the day strip, and in what order.'), lists, reset);
  s.open();
}
