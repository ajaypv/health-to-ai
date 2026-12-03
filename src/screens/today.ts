import type { HealthDataType } from '@capgo/capacitor-health';
import { el } from '../core/util';
import { currentWalking, stepGoal } from '../data/walking';
import type { AppData } from '../data/health';
import { METRICS, fmtMinutes } from '../data/metrics';
import { bars, lastSleepCard, linkTo, metricCard, note, section } from '../ui/components';
import { countUp } from '../ui/motion';
import { icon } from '../ui/icons';
import { recoveryDetail, trendCards } from '../ui/insights';
import { stressCard } from '../ui/stress';
import { foodMini } from './foodView';
import { homeHero } from './homeHero';
import { placesMini } from './placesView';
import { doseStrip } from './recordsView';

const metricById = new Map(METRICS.map((m) => [m.id, m]));

function heroCard(d: AppData): HTMLElement | null {
  const GOAL_STEPS = stepGoal();
  const steps = d.byId.get('steps');
  if (!steps) return null;
  const n = steps.today ?? 0;
  const pct = Math.min(1, n / GOAL_STEPS);
  const C = 2 * Math.PI * 54;

  const ringBox = el('div', 'ring');
  ringBox.setAttribute('role', 'img');
  ringBox.setAttribute('aria-label', `${Math.round(n)} steps today, ${Math.round(pct * 100)} percent of the ${GOAL_STEPS.toLocaleString()} goal`);
  ringBox.innerHTML = `<svg viewBox="0 0 138 138"><circle class="track" cx="69" cy="69" r="54"/><circle class="fill" cx="69" cy="69" r="54" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>`;
  const big = el('b');
  countUp(big, Math.round(n));
  ringBox.append(el('div', 'ring-c', undefined, big, el('span', undefined, pct >= 1 ? 'goal reached' : `of ${GOAL_STEPS.toLocaleString()} steps`)));
  requestAnimationFrame(() => requestAnimationFrame(() => ringBox.querySelector('.fill')?.setAttribute('stroke-dashoffset', String(C * (1 - pct)))));

  const list = el('div', 'mini-list');
  const mini = (name: Parameters<typeof icon>[0], big: string, small: string) =>
    list.append(el('div', 'mini', undefined, icon(name), el('div', undefined, undefined, el('b', undefined, big), el('span', undefined, small))));
  const dist = d.byId.get('distance');
  const cal = d.byId.get('calories');
  if (dist) mini('walk', metricById.get('distance')!.format(dist.today ?? 0), 'walked today');
  if (cal) mini('flame', metricById.get('calories')!.format(cal.today ?? 0), 'active energy');
  if (d.sleep[0]) mini('moon', fmtMinutes(d.sleep[0].asleepMinutes), 'last sleep');

  const week = currentWalking()?.days.slice(-7).map((x) => x.steps ?? 0);
  const strip = week && week.some((v) => v > 0) ? el('div', 'hero-week', undefined, bars(week), el('span', 'sub', 'Last 7 days')) : null;
  const hero = el('section', 'hero', undefined, ringBox, list);
  if (strip) hero.append(strip);
  hero.setAttribute('data-go', 'activity');
  hero.setAttribute('role', 'link');
  hero.tabIndex = 0;
  hero.setAttribute('aria-label', 'Steps today, open Activity for the walking charts');
  return hero;
}

const HIGHLIGHTS: HealthDataType[] = ['heartRate', 'restingHeartRate', 'heartRateVariability', 'oxygenSaturation'];

export function renderToday(d: AppData): Node[] {
  const nodes: Node[] = [homeHero(d)];
  const hero = heroCard(d);
  if (hero) nodes.push(hero);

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
  if (grid.childElementCount) nodes.push(section('today', 'Highlights', grid));
  const trends = trendCards(d);
  if (trends.length) {
    const tg = el('div', 'grid');
    tg.append(...trends);
    nodes.push(section('today', '30-day trends', tg));
  }

  if (nodes.length === 1) nodes.push(note('No data found in this range yet. Make sure your watch or fitness app is writing to Health Connect, then refresh.'));
  return nodes;
}
