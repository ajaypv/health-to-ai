/**
 * What the AI may be shown. Everything is on by default, which is how the app already behaved; each switch removes that kind of
 * data from the day summary and the chat. The Copy for AI button is the user's own copy and is not filtered.
 */
import type { ExportData, MetricResult } from './types';
import type { IconName } from '../ui/icons';

export type CtxKey = 'heart' | 'sleep' | 'activity' | 'food' | 'body' | 'records';

export const CTX: { key: CtxKey; label: string; sub: string; icon: IconName }[] = [
  { key: 'heart', label: 'Heart and stress', sub: 'Heart rate, HRV, blood oxygen, breathing, stress estimate', icon: 'pulse' },
  { key: 'sleep', label: 'Sleep', sub: 'Nights, stages and the sleep score', icon: 'moon' },
  { key: 'activity', label: 'Activity', sub: 'Steps, distance, calories burned and workouts', icon: 'steps' },
  { key: 'food', label: 'Food and water', sub: 'Meals you logged and nutrition totals', icon: 'food' },
  { key: 'body', label: 'Body measurements', sub: 'Weight, height, body fat, temperature', icon: 'scale' },
  { key: 'records', label: 'Medicines and health notes', sub: 'Names of medicines and notes you added', icon: 'shield' },
];

const KEY = 'h2ai.ai.context';
const off = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]); } catch { return new Set(); } };

export const ctxOn = (k: CtxKey) => !off().has(k);
export function setCtx(k: CtxKey, on: boolean) {
  const s = off();
  if (on) s.delete(k); else s.add(k);
  try { localStorage.setItem(KEY, JSON.stringify([...s])); } catch { /* blocked */ }
}
export const ctxHidden = () => CTX.filter((c) => !ctxOn(c.key));

const GROUP_KEY: Record<MetricResult['group'], CtxKey> = { 'Heart & stress': 'heart', Activity: 'activity', Body: 'body', Nutrition: 'food' };

/** A copy of the export without the kinds of data the user switched off. */
export function scopeExport(src: ExportData): ExportData {
  const heart = ctxOn('heart');
  const sleep = ctxOn('sleep');
  const activity = ctxOn('activity');
  const body = ctxOn('body');
  const ins = src.insights;
  return {
    ...src,
    metrics: src.metrics.filter((r) => ctxOn(GROUP_KEY[r.group])),
    sleep: sleep ? src.sleep : [],
    workouts: activity ? src.workouts : [],
    food: ctxOn('food') ? src.food : undefined,
    stress: heart ? src.stress : undefined,
    spo2: heart ? src.spo2 : undefined,
    insights: ins ? {
      ...ins,
      sleepScore: sleep ? ins.sleepScore : undefined,
      recovery: sleep && heart ? ins.recovery : undefined,
      trends30Days: ins.trends30Days.flatMap((t) => {
        const row = { date: t.date, restingHeartRate: heart ? t.restingHeartRate : undefined, asleepMinutes: sleep ? t.asleepMinutes : undefined, weightKg: body ? t.weightKg : undefined };
        return row.restingHeartRate === undefined && row.asleepMinutes === undefined && row.weightKg === undefined ? [] : [row];
      }),
      workoutHeart: activity ? ins.workoutHeart : [],
    } : undefined,
  };
}
