import type { HealthDataType } from '@capgo/capacitor-health';
import type { AppData } from '../data/health';
import type { ExportData } from '../data/types';
import { DAY, startOfDay } from './util';

export type TabId = 'today' | 'heart' | 'sleep' | 'activity' | 'body' | 'more';

/** The one shared state of the app: what range is shown, what is allowed, and what was last read. */
export const app = {
  days: 1,
  tab: 'today' as TabId,
  allowed: new Set<HealthDataType>(),
  data: null as AppData | null,
  exportData: null as ExportData | null,
};

/** Start of the selected range, in ms. */
export const rangeFrom = (nowMs: number) => startOfDay(new Date(nowMs - (app.days - 1) * DAY)).getTime();
