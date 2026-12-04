import type { HealthDataType } from '@capgo/capacitor-health';
import type { AppData } from '../data/health';
import type { ExportData } from '../data/types';
import { DAY, startOfDay } from './util';

export type TabId = 'today' | 'heart' | 'sleep' | 'activity' | 'ai' | 'more';

/** The one shared state of the app: what range is shown, what is allowed, and what was last read. */
export const app = {
  days: 1,
  tab: 'today' as TabId,
  allowed: new Set<HealthDataType>(),
  data: null as AppData | null,
  exportData: null as ExportData | null,
  /** Access has been looked up at least once, so "not connected" is a fact and not just "not asked yet". */
  checked: false,
  /** Health Connect access is granted for at least one data type, so the screens can show. */
  ready: false,
  /** Why Health Connect cannot be used on this device, if it cannot. */
  unavailable: null as string | null,
  /** A refresh is running while data is already on screen. */
  busy: false,
};

/** Start of the selected range, in ms. */
export const rangeFrom = (nowMs: number) => startOfDay(new Date(nowMs - (app.days - 1) * DAY)).getTime();

// ---------- change notification, for React ----------
// `app` is mutated in place (old screens read it directly). Whoever mutates it calls `notify()`, and React reads `version`
// through useSyncExternalStore, so a bump is the only signal needed to draw again.
// Three counters: any change (the shell), new health data (every screen), and "a place or meal changed" (Home and More only,
// as before, so a stream of location fixes does not redraw the whole app).
const listeners = new Set<() => void>();
let version = 0;
let dataVersion = 0;
let refreshVersion = 0;

export const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
};
export const getVersion = () => version;
export const getDataVersion = () => dataVersion;
export const getRefreshVersion = () => refreshVersion;
export const notify = (kind: 'shell' | 'data' | 'refresh' = 'shell') => {
  version += 1;
  if (kind === 'data') dataVersion += 1;
  if (kind === 'refresh') refreshVersion += 1;
  for (const fn of listeners) fn();
};
