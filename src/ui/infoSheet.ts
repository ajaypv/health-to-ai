/** The small "i" next to a number, and the sheet it opens. */
import { haptics } from '../core/haptics';
import { el } from '../core/util';
import { INFO } from '../data/info';
import type { InfoKey } from '../data/info';
import { svg } from './icons';
import { makeSheet } from './sheet';

export function openInfo(key: InfoKey) {
  const i = INFO[key];
  const s = makeSheet(i.title);
  s.body.classList.add('info-sheet');
  s.body.append(
    el('h3', undefined, 'What it is'), el('p', undefined, i.what),
    el('h3', undefined, 'What is usual'), el('p', undefined, i.usual),
    el('h3', undefined, 'What moves it'), el('ul', undefined, undefined, ...i.moves.map((m) => el('li', undefined, m))),
    el('p', 'note', 'General information, not medical advice. Ask a clinician about anything that worries you.'),
  );
  s.open();
}

export function infoButton(key: InfoKey): HTMLButtonElement {
  const b = el('button', 'info-btn');
  b.type = 'button';
  b.setAttribute('aria-label', `About ${INFO[key].title}`);
  b.append(svg('info'));
  b.addEventListener('click', (ev) => { ev.stopPropagation(); haptics.tap(); openInfo(key); });
  return b;
}
