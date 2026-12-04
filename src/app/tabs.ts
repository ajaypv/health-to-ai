import { haptics } from '../core/haptics';
import { app, notify } from '../core/store';
import type { TabId } from '../core/store';

/** The tabs that are sections of the body (the icon pill moves between them). The others are the app's own pages. */
export const SECTIONS: TabId[] = ['today', 'heart', 'sleep', 'activity'];
export const inSection = (id: TabId) => SECTIONS.includes(id);

const scrollAt: Partial<Record<TabId, number>> = {};

export function setTab(id: TabId) {
  if (id === app.tab) return;
  scrollAt[app.tab] = window.scrollY;
  haptics.select();
  app.tab = id;
  notify();
  window.scrollTo(0, scrollAt[id] ?? 0);
}
