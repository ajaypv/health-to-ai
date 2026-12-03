/** Moments worth a small celebration: a run of days logging meals, and reaching the step goal. Each is shown once. */
import { r0 } from '../core/util';
import type { IconName } from '../ui/icons';

const KEY = 'h2ai.milestones.v1';
export const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100];

export interface Milestone { title: string; sub: string; icon: IconName; /** What to record once it has actually been shown. */ keys: string[] }

const read = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]); } catch { return new Set(); } };
export const markSeen = (keys: string[]) => {
  try { localStorage.setItem(KEY, JSON.stringify([...new Set([...read(), ...keys])].slice(-200))); } catch { /* blocked */ }
};

/** The milestone to show now, if there is a new one. It counts as seen only once markSeen is called, so a pop-up that could not open is not lost. */
export function nextMilestone(streak: number, stepsToday: number | null, goal: number, today: string): Milestone | null {
  const seen = read();
  const reached = STREAK_MILESTONES.filter((n) => n <= streak);
  const fresh = reached.filter((n) => !seen.has(`streak:${n}`));
  if (fresh.length) {
    const n = fresh[fresh.length - 1];
    return { title: `${n} days in a row`, sub: 'You have logged your meals every day. A steady rhythm is what makes the numbers useful.', icon: 'flame', keys: reached.map((k) => `streak:${k}`) };
  }
  if (stepsToday !== null && goal > 0 && stepsToday >= goal && !seen.has(`goal:${today}`)) {
    return { title: 'Step goal reached', sub: `${r0(stepsToday)} steps today, past your goal of ${r0(goal)}.`, icon: 'steps', keys: [`goal:${today}`] };
  }
  return null;
}
