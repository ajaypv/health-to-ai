export type StatusState = 'busy' | 'ok' | 'err' | 'idle';

// Status line and toast are small external stores. React draws them (see app/Header and app/Toast); old screens keep calling
// setStatus() and toast() exactly as before.
type Listener = () => void;
function makeStore<T>(initial: T) {
  let value = initial;
  const listeners = new Set<Listener>();
  return {
    get: () => value,
    set(next: T) { value = next; for (const fn of listeners) fn(); },
    subscribe(fn: Listener) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  };
}

export interface Status { message: string; state: StatusState }
export const statusStore = makeStore<Status>({ message: 'Starting…', state: 'busy' });
export const setStatus = (message: string, state: StatusState = 'idle') => statusStore.set({ message, state });

export interface ToastState { id: number; message: string; action?: { label: string; run: () => void } }
export const toastStore = makeStore<ToastState | null>(null);
let toastId = 0;
let toastTimer = 0;
export function toast(message: string, action?: { label: string; run: () => void }) {
  toastId += 1;
  toastStore.set({ id: toastId, message, action });
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastStore.set(null), action ? 5500 : 2400);
}
export function dismissToast() {
  clearTimeout(toastTimer);
  toastStore.set(null);
}

/** Screens tell the shell that a part of them changed (a place was named, a meal added). */
export const REFRESH_EVENT = 'h2ai:refresh';
export const requestRefresh = () => document.dispatchEvent(new Event(REFRESH_EVENT));

/** A screen asks the shell to show the Health Connect permission dialog again. */
export const ACCESS_EVENT = 'h2ai:access';
export const requestAccess = () => document.dispatchEvent(new Event(ACCESS_EVENT));
