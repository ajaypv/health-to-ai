import { el } from '../core/util';
import type { AppData } from '../data/health';
import { METRICS } from '../data/metrics';
import { metricCard, note, section } from '../ui/components';

const metricById = new Map(METRICS.map((m) => [m.id, m]));

export function renderHeart(d: AppData): Node[] {
  const rs = d.withData.filter((r) => r.group === 'Heart & stress');
  if (!rs.length) return [note('No heart data in this range yet. Allow heart rate, HRV and blood oxygen in Health Connect, and make sure your watch is writing them.')];
  const grid = el('div', 'grid');
  for (const r of rs) grid.append(metricCard(r, metricById.get(r.id)!, d.days, d.now));
  grid.append(note('Stress scores from Samsung Health, Fitbit or Garmin are not available: Health Connect has no stress type. HRV and resting heart rate are the closest signals.'));
  return [section('heart', 'Heart & stress', grid)];
}
