import { el } from '../core/util';
import type { AppData } from '../data/health';
import { METRICS } from '../data/metrics';
import { GROUP_SLUG, metricCard, note, section } from '../ui/components';
import { workoutSection } from '../ui/insights';
import { activityHero } from './sectionHeroes';
import { walkingCard } from './walkingCard';

const metricById = new Map(METRICS.map((m) => [m.id, m]));
const GROUPS_HERE = ['Activity', 'Body', 'Nutrition'] as const;

export function renderActivity(d: AppData): Node[] {
  const nodes: Node[] = [];
  const hero = activityHero(d);
  if (hero) nodes.push(hero);
  const walk = walkingCard();
  if (walk) nodes.push(section('activity', 'Walking', walk));
  for (const g of GROUPS_HERE) {
    const rs = d.withData.filter((r) => r.group === g);
    if (!rs.length) continue;
    const grid = el('div', 'cards');
    for (const r of rs) grid.append(metricCard(r, metricById.get(r.id)!, d.days, d.now));
    nodes.push(section(GROUP_SLUG[g], g, grid));
  }
  if (d.workouts.length) nodes.push(section('workout', 'Workouts', ...workoutSection(d)));
  if (!nodes.length) nodes.push(note('No activity data in this range yet.'));
  return nodes;
}
