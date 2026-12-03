/**
 * The "next best step" buttons on Home (connect, log a meal, add a medicine…) live far from the screens that do the work.
 * Each screen registers what it can do here, and Home just asks for it by name.
 */
import { requestAccess, toast } from './ui';
import type { ActionId } from '../data/gaps';

const table: Partial<Record<ActionId, () => void>> = {};

export const registerAction = (id: ActionId, fn: () => void) => { table[id] = fn; };

export function runAction(id: ActionId) {
  if (id === 'connect') return requestAccess();
  const fn = table[id];
  if (fn) return fn();
  toast(id === 'log-weight' ? 'Log your weight in an app that writes to Health Connect, then refresh.' : 'Not available yet.');
}
