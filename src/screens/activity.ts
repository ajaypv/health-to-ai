import { el } from '../core/util';
import type { AppData } from '../data/health';
import { METRICS } from '../data/metrics';
import { GROUP_SLUG, metricCard, note, section, workoutList } from '../ui/components';

const metricById = new Map(METRICS.map((m) => [m.id, m]));
const GROUPS_HERE = ['Activity', 'Body', 'Nutrition'] as const;

export function renderActivity(d: AppData): Node[] {
  const nodes: Node[] = [];
  for (const g of GROUPS_HERE) {
    const rs = d.withData.filter((r) => r.group === g);
    if (!rs.length) continue;
    const grid = el('div', 'grid');
    for (const r of rs) grid.append(metricCard(r, metricById.get(r.id)!, d.days, d.now));
    nodes.push(section(GROUP_SLUG[g], g, grid));
  }
  if (d.workouts.length) nodes.push(section('workout', 'Workouts', workoutList(d.workouts)));
  if (!nodes.length) nodes.push(note('No activity data in this range yet.'));
  return nodes;
}
