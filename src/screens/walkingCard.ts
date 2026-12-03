/**
 * Daily walking: steps against a goal, hour by hour for today and day by day for a week or a month. A chart for the shape,
 * a few numbers for the story, and the full list behind a "Show the numbers" fold for screen readers and for curiosity.
 */
import { haptics } from '../core/haptics';
import { toast } from '../core/ui';
import { el } from '../core/util';
import { currentWalking, setStepGoal, statsFor, stepGoal } from '../data/walking';
import { barChart } from '../ui/charts';
import { countUp } from '../ui/motion';
import { field, makeSheet } from '../ui/sheet';

type View = 'today' | '7' | '30';
let view: View = 'today';

const n0 = (v: number) => Math.round(v).toLocaleString();
const hour12 = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'am' : 'pm'}`;
const dayName = (d: Date) => d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });

function ring(pct: number): HTMLElement {
  const C = 2 * Math.PI * 44;
  const box = el('div', 'ring walk-ring');
  box.innerHTML = `<svg viewBox="0 0 108 108" aria-hidden="true"><circle class="track" cx="54" cy="54" r="44"/><circle class="fill" cx="54" cy="54" r="44" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>`;
  box.append(el('div', 'ring-c', undefined, el('b', undefined, `${Math.round(Math.min(1, pct) * 100)}%`)));
  requestAnimationFrame(() => requestAnimationFrame(() => box.querySelector('.fill')?.setAttribute('stroke-dashoffset', String(C * (1 - Math.min(1, pct))))));
  return box;
}

function openGoal(done: () => void) {
  const s = makeSheet('Daily step goal');
  const inp = el('input');
  inp.type = 'number';
  inp.inputMode = 'numeric';
  inp.min = '1000';
  inp.max = '50000';
  inp.step = '500';
  inp.value = String(stepGoal());
  const save = el('button', 'primary', 'Save goal');
  save.type = 'button';
  save.addEventListener('click', () => {
    const v = Number(inp.value);
    if (!(v >= 1000 && v <= 50_000)) { toast('Pick a goal between 1,000 and 50,000 steps.'); return; }
    setStepGoal(v);
    haptics.tap();
    s.close();
    done();
  });
  s.body.append(field('Steps a day', inp), el('p', 'sub', 'About 8,000 steps a day is a common reference. The best goal is one you can keep.'), save);
  s.open();
}

export function walkingCard(): HTMLElement | null {
  const w = currentWalking();
  if (!w || (!w.days.some((d) => d.steps !== null) && !w.hourly.some((v) => v))) return null;
  const card = el('div', 'card wide walk-card');
  card.dataset.g = 'activity';
  const body = el('div', 'walk-body');

  const seg = el('div', 'seg');
  seg.setAttribute('role', 'group');
  seg.setAttribute('aria-label', 'Walking range');
  for (const [v, label] of [['today', 'Today'], ['7', '7 days'], ['30', '30 days']] as const) {
    const b = el('button', undefined, label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(view === v));
    b.addEventListener('click', () => {
      view = v;
      haptics.select();
      for (const x of seg.querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b));
      paint();
    });
    seg.append(b);
  }

  function paint() {
    const goal = stepGoal();
    body.replaceChildren();
    if (view === 'today') {
      const today = w!.days[w!.days.length - 1].steps ?? w!.hourly.reduce<number>((a, v) => a + (v ?? 0), 0);
      const big = el('b', 'walk-num');
      countUp(big, today);
      const goalBtn = el('button', 'link-btn', `Goal ${n0(goal)}`);
      goalBtn.type = 'button';
      goalBtn.addEventListener('click', () => openGoal(paint));
      const left = Math.max(0, goal - today);
      body.append(el('div', 'walk-top', undefined, ring(today / goal),
        el('div', 'grow', undefined, big, el('span', 'sub', 'steps today'),
          el('p', 'sub', today >= goal ? 'Goal reached.' : `${n0(left)} to go, about ${Math.max(1, Math.round(left / 100))} min of walking.`), goalBtn)));
      const hours = w!.hourly;
      const peak = hours.reduce<number>((b, v, i) => ((v ?? 0) > (hours[b] ?? 0) ? i : b), 0);
      if ((hours[peak] ?? 0) > 0) {
        body.append(
          barChart({
            key: 'walk', labels: hours.map((_, h) => (h % 6 === 0 ? hour12(h) : String(h))), values: hours, mark: peak, height: 150,
            showLabel: (i) => i % 6 === 0, title: (i) => `${hour12(i)} to ${hour12((i + 1) % 24)}`, body: (_i, v) => `${n0(v)} steps`,
          }),
          el('p', 'sub', `Most steps ${hour12(peak)} to ${hour12((peak + 1) % 24)}, ${n0(hours[peak] ?? 0)} steps.`),
        );
      } else body.append(el('p', 'sub', 'No steps counted yet today.'));
    } else {
      const count = view === '7' ? 7 : 30;
      const days = w!.days.slice(-count);
      const st = statsFor(days, goal);
      const tile = (label: string, value: string, sub = '') => el('div', 'walk-tile', undefined, el('span', 'sub', label), el('b', undefined, value), ...(sub ? [el('span', 'sub', sub)] : []));
      body.append(el('div', 'walk-tiles', undefined,
        tile('Average a day', n0(st.avg), `${Math.round((st.avg / goal) * 100)}% of goal`),
        tile('Best day', st.best ? n0(st.best.steps) : '–', st.best ? dayName(st.best.date) : ''),
        tile('Days on goal', `${st.onGoal} of ${st.counted}`),
        tile('Streak', `${st.streak} day${st.streak === 1 ? '' : 's'}`, 'in a row'),
      ));
      body.append(barChart({
        key: 'walk', labels: days.map((d) => (count === 7 ? d.date.toLocaleDateString([], { weekday: 'short' }) : String(d.date.getDate()))),
        values: days.map((d) => d.steps), goal, mark: undefined, height: 190,
        showLabel: count === 7 ? undefined : (i) => i % 5 === 0 || i === days.length - 1,
        title: (i) => dayName(days[i].date), body: (_i, v) => `${n0(v)} steps${v >= goal ? ' · goal reached' : ` · ${n0(goal - v)} short`}`,
      }));
      const goalBtn = el('button', 'link-btn', `Goal ${n0(goal)} steps a day · change`);
      goalBtn.type = 'button';
      goalBtn.addEventListener('click', () => openGoal(paint));
      body.append(goalBtn);
      const list = el('ul', 'list');
      for (const d of [...days].reverse()) list.append(el('li', undefined, undefined, el('div', 'grow', undefined, el('b', undefined, dayName(d.date))), el('span', 'end', d.steps === null ? 'no data' : `${n0(d.steps)} steps`)));
      body.append(el('details', 'more', undefined, el('summary', undefined, 'Show the numbers'), list));
    }
  }
  paint();
  card.append(seg, body);
  return card;
}
