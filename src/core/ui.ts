import { $, el } from './util';

export type StatusState = 'busy' | 'ok' | 'err' | 'idle';

export function setStatus(msg: string, state: StatusState = 'idle') {
  const s = $('status');
  s.dataset.state = state;
  s.querySelector('span')!.textContent = msg;
  $('refresh').classList.toggle('spin', state === 'busy');
}

let toastTimer = 0;
export function toast(msg: string, action?: { label: string; run: () => void }) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.toggle('act', !!action);
  if (action) {
    const b = el('button', undefined, action.label);
    b.type = 'button';
    b.addEventListener('click', () => { clearTimeout(toastTimer); t.classList.remove('on'); action.run(); });
    t.append(b);
  }
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove('on'), action ? 5500 : 2400);
}

/** Screens tell the shell that a part of them changed (a place was named, a meal added). */
export const REFRESH_EVENT = 'h2ai:refresh';
export const requestRefresh = () => document.dispatchEvent(new Event(REFRESH_EVENT));

/** A screen asks the shell to show the Health Connect permission dialog again. */
export const ACCESS_EVENT = 'h2ai:access';
export const requestAccess = () => document.dispatchEvent(new Event(ACCESS_EVENT));
