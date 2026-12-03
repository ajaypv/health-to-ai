/** A small centred card for a milestone. Tap anywhere or the button to dismiss; it also closes itself. */
import { haptics } from '../core/haptics';
import { el } from '../core/util';
import { markSeen } from '../data/milestones';
import type { Milestone } from '../data/milestones';
import { svg } from './icons';
import { pop } from './motion';

/** Returns false when something else is open, so the caller can try again a little later. */
export function celebrate(m: Milestone): boolean {
  if (document.querySelector('dialog[open]')) return false;
  markSeen(m.keys);
  const dlg = el('dialog', 'celebrate');
  const ring = el('div', 'cel-ring', undefined, svg(m.icon));
  const ok = el('button', undefined, 'Nice');
  ok.type = 'button';
  dlg.append(ring, el('h2', undefined, m.title), el('p', undefined, m.sub), ok);
  const timer = window.setTimeout(() => dlg.open && dlg.close(), 8000);
  dlg.addEventListener('close', () => { clearTimeout(timer); dlg.remove(); });
  dlg.addEventListener('click', () => dlg.close());
  document.body.append(dlg);
  dlg.showModal();
  haptics.success();
  pop(ring);
  return true;
}
