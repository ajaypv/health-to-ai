import type { HealthDataType } from '@capgo/capacitor-health';
import { dayKey, el, prefersReducedMotion } from '../core/util';
import { currentWalking, stepGoal } from '../data/walking';
import type { AppData } from '../data/health';
import { METRICS, fmtMinutes } from '../data/metrics';
import { LEVELS, levelOf } from '../data/stress';
import { spo2Level } from '../data/spo2';
import { requestRefresh } from '../core/ui';
import { aiHomeCard } from './aiSummary';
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
  ringBox.append(el('div', 'ring-c', undefined, big, el('span', undefined, pct >= 1 ? 'goal reached' : `of ${GOAL_STEPS.toLocaleString()}`)));
  requestAnimationFrame(() => requestAnimationFrame(() => ringBox.querySelector('.fill')?.setAttribute('stroke-dashoffset', String(C * (1 - pct)))));

  const left = Math.max(0, GOAL_STEPS - n);
  const head = el('div', 'hero-text', undefined,
    el('b', undefined, 'Steps today'),
    el('p', 'sub', pct >= 1 ? 'Goal reached. Anything more is a bonus.' : `${Math.round(left).toLocaleString()} to go, about ${Math.max(1, Math.round(left / 100))} min of walking.`));

  // A tile per thing worth knowing now, each with a word on how it is going.
  const tiles = el('div', 'glance');
  type Tone = 'good' | 'warn' | 'bad' | '';
  const tile = (name: Parameters<typeof icon>[0], label: string, value: string, sub: string, o: { bar?: number; tone?: Tone } = {}) => {
    const t = el('div', `tile ${o.tone ?? ''}`, undefined, el('div', 'tile-top', undefined, icon(name), el('span', undefined, label)), el('b', undefined, value), el('span', 'tile-sub', sub));
    if (o.bar !== undefined) {
      const bar = el('div', 'tile-bar');
      const fill = el('i');
      fill.style.width = `${Math.round(Math.min(1, o.bar) * 100)}%`;
      bar.append(fill);
      t.append(bar);
    }
    tiles.append(t);
  };
  const dist = d.byId.get('distance');
  const cal = d.byId.get('calories');
  const sl = d.sleep[0];
  if (sl) {
    const m = sl.asleepMinutes;
    const target = 450;
    const night = dayKey(sl.end) === dayKey(d.now);
    tile('moon', night ? 'Slept last night' : 'Last sleep', fmtMinutes(m), m >= target ? 'Target met' : `${fmtMinutes(target - m)} under 7 h 30 m`, { bar: m / target, tone: m >= 420 ? 'good' : m >= 300 ? 'warn' : 'bad' });
  }
  if (dist) tile('walk', 'Distance', metricById.get('distance')!.format(dist.today ?? 0), 'walked today');
  if (cal) tile('flame', 'Active energy', metricById.get('calories')!.format(cal.today ?? 0), 'burned moving');
  const st = d.stress ? (d.stress.today ?? d.stress.now?.score ?? null) : null;
  if (st !== null) tile('zap', 'Body stress', `${Math.round(st)}`, LEVELS[levelOf(st)], { tone: levelOf(st) <= 1 ? 'good' : levelOf(st) === 2 ? 'warn' : 'bad' });
  const rhr = d.byId.get('restingHeartRate')?.latest;
  if (rhr) tile('pulse', 'Resting heart rate', `${Math.round(rhr.value)} bpm`, 'latest reading');
  if (d.spo2) tile('wind', 'Blood oxygen', `${Math.round(d.spo2.latest.value)}%`, `lowest ${Math.round(d.spo2.lowest.value)}%`, { tone: spo2Level(d.spo2.latest.value) === 0 ? 'good' : 'warn' });

  const week = currentWalking()?.days.slice(-7).map((x) => x.steps ?? 0);
  const strip = week && week.some((v) => v > 0) ? el('div', 'hero-week', undefined, bars(week), el('span', 'sub', 'Last 7 days')) : null;
  const hero = el('section', 'hero', undefined, ringBox, head);
  if (tiles.childElementCount) hero.append(tiles);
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
  nodes.push(aiHomeCard(d, (id) => {
    getBodyViewer(prefersReducedMotion).select(id);
    bodyUi.selected = id;
    document.querySelector('.home-hero')?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }));
  nodes.push(nutritionCard(requestRefresh));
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
