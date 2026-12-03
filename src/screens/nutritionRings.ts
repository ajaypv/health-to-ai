/**
 * Home card: calories left today as one big ring, and protein, carbs and fat as three small rings against targets worked out
 * from the calorie goal. Tap to open the food log; the goal can be changed.
 */
import { haptics } from '../core/haptics';
import { toast } from '../core/ui';
import { el, startOfDay } from '../core/util';
import * as Food from '../data/food';
import { calorieGoal, macroTargets, setCalorieGoal } from '../data/goals';
import { icon } from '../ui/icons';
import { field, makeSheet } from '../ui/sheet';
import { countUp } from '../ui/motion';

const r0 = (n: number) => Math.round(n).toLocaleString();

export function ring(pct: number, size: number, stroke: number, over: boolean, tone: string): { box: HTMLElement; centre: HTMLElement } {
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const box = el('div', 'nring');
  box.style.width = box.style.height = `${size}px`;
  box.style.setProperty('--tone', over ? '#e03e3e' : tone);
  box.innerHTML = `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle class="track" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"/><circle class="fill" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>`;
  const centre = el('div', 'nring-c');
  box.append(centre);
  requestAnimationFrame(() => requestAnimationFrame(() => box.querySelector('.fill')?.setAttribute('stroke-dashoffset', String(C * (1 - Math.min(1, pct))))));
  return { box, centre };
}

function openGoal(done: () => void) {
  const s = makeSheet('Daily calorie goal');
  const inp = el('input');
  inp.type = 'number';
  inp.inputMode = 'numeric';
  inp.min = '800';
  inp.max = '6000';
  inp.step = '50';
  inp.value = String(calorieGoal());
  const save = el('button', 'primary', 'Save goal');
  save.type = 'button';
  save.addEventListener('click', () => {
    const v = Number(inp.value);
    if (!(v >= 800 && v <= 6000)) { toast('Pick a goal between 800 and 6,000 calories.'); return; }
    setCalorieGoal(v);
    haptics.tap();
    s.close();
    done();
  });
  s.body.append(field('Calories a day', inp), el('p', 'sub', 'Protein, carbs and fat targets follow from this (25% protein, 50% carbs, 25% fat). A dietitian can set a better number for you.'), save);
  s.open();
}

export function nutritionCard(onChange: () => void): HTMLElement {
  const goal = calorieGoal();
  const t = macroTargets(goal);
  const today = Food.totalsOf(Food.inRange(startOfDay(new Date()).getTime(), Date.now()));
  const left = goal - today.kcal;
  const over = left < 0;

  const card = el('section', 'card wide nutri-card');
  card.dataset.g = 'food';
  const head = el('div', 'card-head', undefined, icon('food'), el('span', 'label', 'Calories today'));
  const edit = el('button', 'link-btn', `Goal ${r0(goal)}`);
  edit.type = 'button';
  edit.addEventListener('click', () => openGoal(onChange));
  head.append(edit);

  const big = ring(today.kcal / goal, 124, 11, over, 'var(--text)');
  const num = el('b', undefined);
  countUp(num, Math.abs(Math.round(left)));
  big.centre.append(num, el('span', undefined, over ? 'over' : 'left'));

  const macro = (label: string, v: number, target: number, tone: string) => {
    const rg = ring(v / target, 52, 6, false, tone);
    rg.centre.append(el('b', undefined, `${r0(v)}`));
    return el('div', 'nmacro', undefined, rg.box, el('span', undefined, label), el('small', undefined, `of ${target} g`));
  };

  const top = el('div', 'nutri-top', undefined, big.box, el('div', 'nutri-side', undefined,
    el('div', undefined, undefined, el('b', undefined, r0(today.kcal)), el('span', undefined, 'eaten')),
    el('div', undefined, undefined, el('b', undefined, r0(goal)), el('span', undefined, 'goal'))));
  const macros = el('div', 'nmacros', undefined, macro('Protein', today.protein, t.protein, '#2e9d6b'), macro('Carbs', today.carbs, t.carbs, '#d9730d'), macro('Fat', today.fat, t.fat, '#3b82c4'));
  card.append(head, top, macros);
  if (!Food.inRange(startOfDay(new Date()).getTime(), Date.now()).length) card.append(el('p', 'sub', 'Nothing logged yet today. Tap + and take a photo of your meal.'));
  return card;
}
