/**
 * Small motion helpers on top of Motion (motion.dev), loaded the first time something animates so the first screen does not
 * wait for it. Everything is skipped when the phone asks for reduced motion.
 */
import { prefersReducedMotion } from '../core/util';

type MotionApi = typeof import('motion');
let api: Promise<MotionApi> | null = null;
const motion = () => (api ??= import('motion'));

/** Count a number up to its value, for example steps today. */
export function countUp(node: HTMLElement, to: number, format: (n: number) => string = (n) => Math.round(n).toLocaleString(), seconds = 0.9) {
  node.textContent = format(prefersReducedMotion() ? to : 0);
  if (prefersReducedMotion() || to <= 0) { node.textContent = format(to); return; }
  void motion().then(({ animate }) => {
    animate(0, to, { duration: seconds, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => { node.textContent = format(v); }, onComplete: () => { node.textContent = format(to); } });
  }).catch(() => { node.textContent = format(to); });
}

/** Rise and fade in, one after another. */
export function stagger(nodes: Element[], from = 10, gap = 0.05) {
  if (prefersReducedMotion() || !nodes.length) return;
  void motion().then(({ animate, stagger: st }) => {
    animate(nodes, { opacity: [0, 1], transform: [`translateY(${from}px)`, 'translateY(0px)'] }, { duration: 0.45, delay: st(gap), ease: [0.16, 1, 0.3, 1] });
  }).catch(() => { /* just show it */ });
}

/** A small springy pop, for a new chat bubble or a saved card. */
export function pop(node: Element) {
  if (prefersReducedMotion()) return;
  void motion().then(({ animate }) => {
    animate(node, { opacity: [0, 1], transform: ['scale(0.92) translateY(8px)', 'scale(1) translateY(0px)'] }, { type: 'spring', stiffness: 420, damping: 28 });
  }).catch(() => { /* just show it */ });
}
