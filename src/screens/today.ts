import type { HealthDataType } from '@capgo/capacitor-health';
import { dayKey, el, prefersReducedMotion } from '../core/util';
import { currentWalking, stepGoal } from '../data/walking';
import type { AppData } from '../data/health';
import { METRICS, fmtMinutes } from '../data/metrics';
import { LEVELS, levelOf } from '../data/stress';
import { spo2Level } from '../data/spo2';
import { requestRefresh } from '../core/ui';
import { dayBrief, homeTools, moreDetails } from './dayBrief';
import { dayPager, homeHeader, mealList, weekStrip } from './homePager';
import { nutritionCard } from './nutritionRings';
import { getBodyViewer } from '../ui/bodyViewer';
import { bars, lastSleepCard, linkTo, metricCard, note, section } from '../ui/components';
import { countUp } from '../ui/motion';
import { icon } from '../ui/icons';
import { recoveryDetail, trendCards } from '../ui/insights';
import { stressCard } from '../ui/stress';
import { foodMini } from './foodView';
import { bodyUi } from './bodyView';
import { homeHero } from './homeHero';
import { placesMini } from './placesView';
import { doseStrip } from './recordsView';

const metricById = new Map(METRICS.map((m) => [m.id, m]));

const HIGHLIGHTS: HealthDataType[] = ['heartRate', 'restingHeartRate', 'heartRateVariability', 'oxygenSaturation'];

export function renderToday(d: AppData): Node[] {
  // Calm by default: the day's read, the three numbers, the body. The rest is folded under "More details".
  const nodes: Node[] = [];
  const briefRow = dayBrief((id) => {
    getBodyViewer(prefersReducedMotion).select(id);
    bodyUi.selected = id;
    document.querySelector('.home-hero')?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  });
  nodes.push(homeHeader(), weekStrip(d), dayPager(d), briefRow, mealList(), homeHero(d));
  const more: Node[] = [homeTools(), nutritionCard(requestRefresh)];

  const grid = el('div', 'grid');
  const dose = doseStrip();
  if (dose) grid.append(dose);
  const sleep = lastSleepCard(d.sleep, true);
  if (sleep) { sleep.dataset.g = 'sleep'; sleep.classList.add('wide'); grid.append(linkTo(sleep, 'sleep', 'Sleep details')); }
  const rec = recoveryDetail(d);
  if (rec) grid.append(rec);
  const stress = stressCard(d, true);
  if (stress) grid.append(linkTo(stress, 'heart', 'Estimated body stress, open Heart'));
  for (const id of HIGHLIGHTS) {
    const r = d.byId.get(id);
    if (r) grid.append(linkTo(metricCard(r, metricById.get(id)!, d.days, d.now), 'heart', `${r.label}, open Heart`));
  }
  const places = placesMini();
  if (places) { places.dataset.g = 'places'; grid.append(places); }
  const food = foodMini();
  if (food) { food.dataset.g = 'food'; grid.append(food); }
  if (grid.childElementCount) more.push(section('today', 'Highlights', grid));
  const trends = trendCards(d);
  if (trends.length) {
    const tg = el('div', 'grid');
    tg.append(...trends);
    more.push(section('today', '30-day trends', tg));
  }
  const fold = moreDetails(...more);
  if (fold) nodes.push(fold);

  if (nodes.length === 1) nodes.push(note('No data found in this range yet. Make sure your watch or fitness app is writing to Health Connect, then refresh.'));
  return nodes;
}
