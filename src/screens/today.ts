import type { HealthDataType } from '@capgo/capacitor-health';
import { dayKey, el, prefersReducedMotion } from '../core/util';
import { currentWalking, stepGoal } from '../data/walking';
import { nextMilestone } from '../data/milestones';
import { celebrate } from '../ui/celebrate';
import type { AppData } from '../data/health';
import { METRICS, fmtMinutes } from '../data/metrics';
import { LEVELS, levelOf } from '../data/stress';
import { spo2Level } from '../data/spo2';
import { requestRefresh } from '../core/ui';
import { dayBrief, homeTools, moreDetails } from './dayBrief';
import { dayPager, homeUi, mealList, streak, weekStrip } from './homePager';
import { checkinCard } from '../ui/checkinCard';
import { overviewRings } from './overview';
import { homeViewToggle, timelineView } from './timeline';
import { homeOrder, openHomeLayout } from '../ui/homeLayout';
import type { HomeKey } from '../ui/homeLayout';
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

/** The folded "More details": tools, nutrition, highlights and the 30-day trends. */
function buildMore(d: AppData): Node | null {
  const more: Node[] = [homeTools(), nutritionCard(requestRefresh)];

  const grid = el('div', 'cards');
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
    const tg = el('div', 'cards');
    tg.append(...trends);
    more.push(section('today', '30-day trends', tg));
  }
  return moreDetails(...more);
}

export function renderToday(d: AppData): Node[] {
  // Calm by default: the day's read, the three numbers, the body. The rest is folded under "More details".
  // Which sections show, and in what order, is up to the person (Customise Home).
  if (homeUi.view === 'timeline') return [homeViewToggle(), timelineView(d)];
  const nodes: Node[] = [homeViewToggle(), weekStrip(d)];
  const parts: Record<HomeKey, () => Node | null> = {
    rings: () => overviewRings(d),
    pager: () => dayPager(d),
    brief: () => dayBrief((id) => {
      getBodyViewer(prefersReducedMotion).select(id);
      bodyUi.selected = id;
      document.querySelector('.home-hero')?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }),
    checkin: () => checkinCard(),
    meals: () => mealList(),
    body: () => homeHero(d),
    more: () => buildMore(d),
  };
  for (const k of homeOrder()) {
    const n = parts[k]();
    if (n) nodes.push(n);
  }

  if (dayKey(homeUi.day) === dayKey(new Date())) {
    const steps = d.byId.get('steps')?.today ?? null;
    const tryCelebrate = (attempt: number) => window.setTimeout(() => {
      const m = nextMilestone(streak(), steps, stepGoal(), dayKey(new Date()));
      if (m && !celebrate(m) && attempt < 3) tryCelebrate(attempt + 1);
    }, attempt === 0 ? 900 : 2500);
    tryCelebrate(0);
  }

  if (nodes.length === 2) nodes.push(note('No data found in this range yet. Make sure your watch or fitness app is writing to Health Connect, then refresh.'));
  const edit = el('button', 'link-btn home-edit', 'Customise Home');
  edit.type = 'button';
  edit.addEventListener('click', openHomeLayout);
  nodes.push(edit);
  return nodes;
}
