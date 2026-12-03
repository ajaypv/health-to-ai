import { haptics } from '../core/haptics';
import { el } from '../core/util';
import type { AppData } from '../data/health';
import { accessCard, section } from '../ui/components';
import { icon } from '../ui/icons';
import { foodNode } from './foodView';
import { placesNode } from './placesView';
import { recordsNode } from './recordsView';

function settings(d: AppData | null): HTMLElement {
  const sw = el('input');
  sw.type = 'checkbox';
  sw.className = 'switch';
  sw.checked = haptics.enabled();
  sw.setAttribute('aria-label', 'Haptic feedback');
  sw.addEventListener('change', () => { haptics.set(sw.checked); haptics.tap(); });

  const list = el('ul', 'list');
  list.append(
    el('li', undefined, undefined, icon('vibrate'),
      el('div', 'grow', undefined, el('b', undefined, 'Haptic feedback'), el('small', undefined, 'A small tap when you press things')), sw),
    el('li', undefined, undefined, icon('shield'),
      el('div', 'grow', undefined, el('b', undefined, 'Your data stays here'), el('small', undefined, 'Read from Health Connect on this phone. Nothing is uploaded unless you copy or share it.'))),
    el('li', undefined, undefined, icon('info'),
      el('div', 'grow', undefined, el('b', undefined, 'Health to AI'), el('small', undefined, `Version ${__APP_VERSION__}. Not medical advice.`))),
  );

  const kids: Node[] = [accessCard(d && d.denied.length
    ? `Not allowed yet: ${d.denied.join(', ')}.`
    : 'Health Connect access. Change what this app may read.'), list];
  if (d) {
    const foot: string[] = [];
    if (d.empty.length) foot.push(`No data in this range: ${d.empty.join(', ')}.`);
    if (d.denied.length) foot.push(`Not allowed: ${d.denied.join(', ')}.`);
    if (d.problems.length) foot.push(`Errors: ${d.problems.join('; ')}`);
    if (foot.length) kids.push(el('details', 'more', undefined, el('summary', undefined, 'Data not shown'), ...foot.map((f) => el('p', undefined, f))));
  }
  return section('settings', 'Settings', ...kids);
}

/** Shortcuts to the sections of this long page. */
function jumpBar(): HTMLElement {
  const bar = el('div', 'jump');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Jump to a section');
  for (const [label, title] of [['Medicines', 'Medicines'], ['Food', 'Food'], ['Places', 'Places'], ['Settings', 'Settings']] as const) {
    const b = el('button', undefined, label);
    b.type = 'button';
    b.addEventListener('click', () => {
      haptics.select();
      const h = [...bar.closest('[data-screen]')!.querySelectorAll('h3')].find((x) => (x.textContent ?? '').startsWith(title));
      h?.closest('.group')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    bar.append(b);
  }
  return bar;
}

export function renderMore(d: AppData | null): Node[] {
  return [jumpBar(), recordsNode(), foodNode(), placesNode(), settings(d)];
}
