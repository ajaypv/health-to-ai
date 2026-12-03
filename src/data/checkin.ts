/**
 * The daily check-in: three quick yes/no questions about the day, kept on the phone. They are the only things the watch cannot see,
 * and Impacts compares them with the sleep and resting heart rate that follow.
 */
import { DAY, DEMO, dayKey } from '../core/util';

export type Habit = 'caffeine' | 'alcohol' | 'lateMeal';

export const HABITS: { key: Habit; ask: string; label: string }[] = [
  { key: 'caffeine', ask: 'Caffeine after 2 PM?', label: 'Caffeine late in the day' },
  { key: 'alcohol', ask: 'Alcohol today?', label: 'Alcohol' },
  { key: 'lateMeal', ask: 'Ate within 3 hours of bed?', label: 'A late meal' },
];

type Answers = Partial<Record<Habit, boolean>>;
type Log = Record<string, Answers>;
const KEY = 'h2ai.checkin.v1';

/** Demo mode shows a made-up month of answers so Impacts has something to show. Nothing is saved. */
function demoLog(): Log {
  const out: Log = {};
  const now = new Date();
  for (let i = 1; i <= 29; i++) {
    out[dayKey(new Date(now.getTime() - i * DAY))] = { caffeine: (i * 7) % 5 < 2, alcohol: (i * 5) % 7 < 2, lateMeal: (i * 3) % 4 === 0 };
  }
  return out;
}

function stored(): Log {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Log; } catch { return {}; }
}

export function readLog(): Log {
  return DEMO ? { ...demoLog(), ...stored() } : stored();
}

export const answersOn = (d: Date): Answers => readLog()[dayKey(d)] ?? {};

export function setAnswer(d: Date, habit: Habit, value: boolean) {
  const log = stored();
  const k = dayKey(d);
  log[k] = { ...log[k], [habit]: value };
  try { localStorage.setItem(KEY, JSON.stringify(log)); } catch { /* storage blocked */ }
}
