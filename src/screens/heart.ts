import { el } from '../core/util';
import type { AppData } from '../data/health';
import { METRICS } from '../data/metrics';
import { accessCard, metricCard, note, section } from '../ui/components';

const metricById = new Map(METRICS.map((m) => [m.id, m]));

export function renderHeart(d: AppData): Node[] {
  const rs = d.withData.filter((r) => r.group === 'Heart & stress');
  if (!rs.length) {
    const heart = METRICS.filter((m) => m.group === 'Heart & stress');
    const notAllowed = heart.filter((m) => d.denied.includes(m.label));
    return [accessCard(notAllowed.length
      ? `Health Connect has not been told this app may read: ${notAllowed.map((m) => m.label).join(', ')}.`
      : 'Allowed, but no heart data in this range. Make sure your watch app is writing heart rate to Health Connect, or try 7 or 30 days.')];
  }
  const grid = el('div', 'grid');
  for (const r of rs) grid.append(metricCard(r, metricById.get(r.id)!, d.days, d.now));
  grid.append(note('Stress scores from Samsung Health, Fitbit or Garmin are not available: Health Connect has no stress type. HRV and resting heart rate are the closest signals.'));
  return [section('heart', 'Heart & stress', grid)];
}
