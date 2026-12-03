import { el } from '../core/util';
import type { AppData } from '../data/health';
import { fmtMinutes } from '../data/metrics';
import { lastSleepCard, note, section, sleepList } from '../ui/components';
import { impactsCard } from '../ui/impactsCard';
import { sleepInsightCard } from '../ui/insights';
import { sleepNeedCard } from '../ui/sleepNeedCard';
import { sleepHero } from './sectionHeroes';

export function renderSleep(d: AppData): Node[] {
  const card = lastSleepCard(d.sleep);
  if (!card) return [note('No sleep data yet. Make sure your watch or sleep app writes sleep sessions to Health Connect, then refresh.')];
  card.dataset.g = 'sleep';
  const kids: Node[] = [card];
  const score = sleepInsightCard(d);
  if (score) kids.push(score);
  if (d.sleep.length > 1) {
    const avg = d.sleep.reduce((a, s) => a + s.asleepMinutes, 0) / d.sleep.length;
    kids.push(el('p', 'sub', `Average ${fmtMinutes(avg)} over ${d.sleep.length} sessions`), sleepList(d.sleep));
  }
  const hero = sleepHero(d);
  const tonight = sleepNeedCard(d);
  const impact = impactsCard(d);
  return [...(hero ? [hero] : []), ...(tonight ? [tonight] : []), ...(impact ? [impact] : []), section('sleep', 'Last night in detail', ...kids)];
}
