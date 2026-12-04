import { el } from '../core/util';
import type { AppData } from '../data/health';
import { METRICS } from '../data/metrics';
import { accessCard, metricCard, note, section } from '../ui/components';
import { healthMonitorCard } from '../ui/healthMonitor';
import { spo2Card } from '../ui/spo2';
import { stressCard } from '../ui/stress';
import { heartHero } from './sectionHeroes';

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
  const grid = el('div', 'cards');
  const stress = stressCard(d);
  if (stress) grid.append(stress);
  const spo2 = spo2Card(d);
  if (spo2) grid.append(spo2);
  // The blood oxygen detail card replaces the plain one.
  for (const r of rs) if (!(spo2 && r.id === 'oxygenSaturation')) grid.append(metricCard(r, metricById.get(r.id)!, d.days, d.now));
  grid.append(note('The stress score in Samsung Health, Fitbit or Garmin is kept inside their own app: Health Connect has no stress type, so no other app can read it. The estimate above is worked out here from your heart rate.'));
  const hero = heartHero(d);
  const monitor = healthMonitorCard(d);
  return [...(hero ? [hero] : []), ...(monitor ? [monitor] : []), section('heart', 'Details', grid)];
}
