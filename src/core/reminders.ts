/**
 * Local reminders (nothing leaves the phone): medicine doses with Taken / Snooze / Skip buttons, and gentle nudges to log meals.
 *
 * Android notes: 13 and later need the notification permission; exact timing needs the "alarms" permission, which the user can
 * take away, so a dose reminder can arrive a few minutes late when it is off. The plugin re-creates schedules after a reboot.
 */
import { LocalNotifications } from '@capacitor/local-notifications';
import type { LocalNotificationSchema } from '@capacitor/local-notifications';
import * as Food from '../data/food';
import { activeMedications, logIntake } from '../data/records';
import { requestRefresh } from './ui';
import { DAY, NATIVE } from './util';

export interface MealSlot { id: 'breakfast' | 'lunch' | 'dinner'; label: string; time: string; on: boolean }
export interface ReminderPrefs { meds: boolean; meals: boolean; slots: MealSlot[] }

/** At most three nudges a day, one per meal slot. */
const DEFAULT: ReminderPrefs = {
  meds: true,
  meals: false,
  slots: [
    { id: 'breakfast', label: 'Breakfast', time: '09:30', on: true },
    { id: 'lunch', label: 'Lunch', time: '14:00', on: true },
    { id: 'dinner', label: 'Dinner', time: '20:30', on: true },
  ],
};
const KEY = 'h2ai.reminders.v1';

export function prefs(): ReminderPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<ReminderPrefs>;
      return { meds: p.meds ?? DEFAULT.meds, meals: p.meals ?? DEFAULT.meals, slots: DEFAULT.slots.map((s) => ({ ...s, ...(p.slots?.find((x) => x.id === s.id) ?? {}) })) };
    }
  } catch { /* use defaults */ }
  return structuredClone(DEFAULT);
}
export function savePrefs(p: ReminderPrefs) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* blocked */ }
}

export const remindersAvailable = () => NATIVE;

// Stable numeric ids, so a schedule can be replaced without piling up copies.
const hash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 1000 + (h % 1_000_000); };
const MEAL_BASE = 2_000_000;
const SNOOZE_BASE = 3_000_000;

const hm = (t: string) => { const [h, m] = t.split(':').map(Number); return { hour: h || 0, minute: m || 0 }; };
const atTime = (day: Date, t: string) => { const { hour, minute } = hm(t); return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute).getTime(); };

export async function permissionState(): Promise<'granted' | 'denied' | 'prompt' | 'unavailable'> {
  if (!NATIVE) return 'unavailable';
  try { return (await LocalNotifications.checkPermissions()).display as 'granted' | 'denied' | 'prompt'; } catch { return 'unavailable'; }
}

/** Ask for the notification permission. Call this only from a tap that says why. */
export async function askPermission(): Promise<boolean> {
  if (!NATIVE) return false;
  try {
    const cur = await LocalNotifications.checkPermissions();
    if (cur.display === 'granted') return true;
    return (await LocalNotifications.requestPermissions()).display === 'granted';
  } catch { return false; }
}

/** Whether exact alarms are allowed. false means reminders may be a few minutes late. */
export async function exactAllowed(): Promise<boolean> {
  if (!NATIVE) return false;
  try { return (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted'; } catch { return false; }
}
export async function openExactSettings() {
  try { await LocalNotifications.changeExactNotificationSetting(); } catch { /* not on this device */ }
}

let typesRegistered = false;
async function registerTypes() {
  if (typesRegistered) return;
  typesRegistered = true;
  await LocalNotifications.registerActionTypes({
    types: [{ id: 'dose', actions: [{ id: 'taken', title: 'Taken' }, { id: 'snooze', title: 'Snooze 15 min' }, { id: 'skip', title: 'Skip' }] }],
  });
}

/** Re-create every schedule from what is stored. Safe to call as often as needed (app open, after any change). */
export async function syncReminders(): Promise<void> {
  if (!NATIVE) return;
  try {
    if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
    await registerTypes();
    const pending = await LocalNotifications.getPending();
    // Leave snoozes alone, replace everything else.
    const mine = pending.notifications.filter((n) => n.id < SNOOZE_BASE);
    if (mine.length) await LocalNotifications.cancel({ notifications: mine.map((n) => ({ id: n.id })) });

    const p = prefs();
    const list: LocalNotificationSchema[] = [];

    if (p.meds) {
      for (const med of activeMedications()) {
        for (const t of med.times) {
          list.push({
            id: hash(`${med.id}@${t}`),
            title: `Time for ${med.name}`,
            body: med.dose ? `${med.dose}. Tap Taken when done.` : 'Tap Taken when done.',
            actionTypeId: 'dose',
            extra: { kind: 'dose', medId: med.id, time: t },
            schedule: { on: hm(t), allowWhileIdle: true },
          });
        }
      }
    }

    if (p.meals) {
      // One-off nudges for the next three days, skipping a slot that already has a meal logged near it.
      const now = Date.now();
      const slots = p.slots.filter((s) => s.on).slice(0, 3);
      for (let day = 0; day < 3; day++) {
        const d = new Date(now + day * DAY);
        slots.forEach((s, i) => {
          const when = atTime(d, s.time);
          if (when <= now + 60_000) return;
          const near = Food.inRange(when - 90 * 60_000, when + 90 * 60_000).length > 0;
          if (near) return;
          list.push({
            id: MEAL_BASE + day * 10 + i,
            title: `${s.label}: log it?`,
            body: 'A photo or a few words is enough.',
            extra: { kind: 'meal' },
            schedule: { at: new Date(when), allowWhileIdle: true },
          });
        });
      }
    }
    if (list.length) await LocalNotifications.schedule({ notifications: list });
  } catch { /* reminders are a convenience: never break the app over them */ }
}

let listening = false;
/** Make the Taken / Snooze / Skip buttons work. Call once at start. */
export async function initReminders() {
  if (!NATIVE || listening) return;
  listening = true;
  try {
    await LocalNotifications.addListener('localNotificationActionPerformed', async (ev) => {
      const x = ev.notification.extra as { kind?: string; medId?: string; time?: string; at?: number } | undefined;
      if (x?.kind !== 'dose' || !x.medId) return;
      const when = x.at ?? (x.time ? atTime(new Date(), x.time) : Date.now());
      if (ev.actionId === 'taken') logIntake(x.medId, when, 'taken');
      else if (ev.actionId === 'skip') logIntake(x.medId, when, 'skipped');
      else if (ev.actionId === 'snooze') {
        await LocalNotifications.schedule({
          notifications: [{
            id: SNOOZE_BASE + (hash(x.medId) % 1000), title: ev.notification.title, body: ev.notification.body, actionTypeId: 'dose',
            extra: { kind: 'dose', medId: x.medId, at: when },
            schedule: { at: new Date(Date.now() + 15 * 60_000), allowWhileIdle: true },
          }],
        });
        return;
      }
      requestRefresh();
    });
    await syncReminders();
  } catch { /* no notifications on this device */ }
}
