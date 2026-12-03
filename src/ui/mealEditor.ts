/**
 * The result of a meal photo: one row per ingredient with an amount the user can change. Totals recompute as the amounts move, and
 * nothing is saved until Save is tapped.
 */
import { haptics } from '../core/haptics';
import { requestRefresh } from '../core/ui';
import { el } from '../core/util';
import * as Food from '../data/food';
import type { FoodEstimate } from '../data/gemini';
import { svg } from './icons';

const STEPS = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3];
const fmtQty = (q: number) => (q === 0 ? '0' : q === 0.25 ? '¼' : q === 0.5 ? '½' : q === 0.75 ? '¾' : q === 1.25 ? '1¼' : q === 1.5 ? '1½' : String(q));
const r0 = (n: number) => Math.round(n).toLocaleString();

interface Row { name: string; portion: string; kcal: number; protein: number; carbs: number; fat: number; at: number }

export function mealEditor(est: FoodEstimate, onSaved?: () => void): HTMLElement {
  const rows: Row[] = (est.items.length ? est.items : [{ name: est.name, portion: '', calories: est.calories, protein: est.protein, carbs: est.carbs, fat: est.fat }])
    .map((i) => ({ name: i.name, portion: i.portion, kcal: i.calories, protein: i.protein, carbs: i.carbs, fat: i.fat, at: 4 }));

  const box = el('div', 'act-card meal-edit');
  const kcal = el('b', 'me-kcal');
  const macros = el('div', 'me-macros');
  const list = el('ul', 'me-list');
  const head = el('div', 'me-head', undefined, el('div', undefined, undefined, el('h5', undefined, 'Meal'), el('h4', undefined, est.name)), el('div', 'me-total', undefined, kcal, el('span', undefined, 'kcal')));
  box.append(head, macros, list);

  function totals() {
    const t = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
    for (const r of rows) { const q = STEPS[r.at]; t.kcal += r.kcal * q; t.protein += r.protein * q; t.carbs += r.carbs * q; t.fat += r.fat * q; }
    return t;
  }

  function paint() {
    const t = totals();
    kcal.textContent = r0(t.kcal);
    macros.replaceChildren(...([['Protein', t.protein], ['Carbs', t.carbs], ['Fat', t.fat]] as const).map(([l, v]) => el('div', 'me-macro', undefined, el('b', undefined, `${r0(v)} g`), el('span', undefined, l))));
    list.replaceChildren(...rows.map((r) => {
      const q = STEPS[r.at];
      const minus = el('button', 'me-step');
      minus.type = 'button';
      minus.setAttribute('aria-label', `Less ${r.name}`);
      minus.textContent = '−';
      minus.disabled = r.at === 0;
      const plus = el('button', 'me-step');
      plus.type = 'button';
      plus.setAttribute('aria-label', `More ${r.name}`);
      plus.textContent = '+';
      plus.disabled = r.at === STEPS.length - 1;
      minus.addEventListener('click', () => { r.at--; haptics.select(); paint(); });
      plus.addEventListener('click', () => { r.at++; haptics.select(); paint(); });
      const li = el('li', q === 0 ? 'off' : '', undefined,
        el('div', 'grow', undefined, el('b', undefined, r.name), el('small', undefined, r.portion ? `${r.portion} × ${fmtQty(q)}` : `× ${fmtQty(q)}`)),
        el('span', 'me-k', `${r0(r.kcal * q)} kcal`),
        el('div', 'me-stepper', undefined, minus, el('span', undefined, fmtQty(q)), plus));
      return li;
    }));
  }
  paint();

  if (est.notes) box.append(el('p', 'sub', est.notes));
  const row = el('div', 'sheet-actions');
  const save = el('button', 'primary', 'Save meal');
  save.type = 'button';
  const skip = el('button', 'secondary', 'Not this');
  skip.type = 'button';
  skip.addEventListener('click', () => box.remove());
  save.addEventListener('click', () => {
    const t = totals();
    if (t.kcal <= 0) return;
    Food.addFood({ at: Date.now(), name: est.name, kcal: Math.round(t.kcal), protein: Math.round(t.protein * 10) / 10, carbs: Math.round(t.carbs * 10) / 10, fat: Math.round(t.fat * 10) / 10, source: 'photo', confidence: est.confidence });
    haptics.tap();
    box.replaceChildren(el('p', 'sub saved', 'Saved.'), svg('check'));
    requestRefresh();
    onSaved?.();
  });
  row.append(save, skip);
  box.append(row);
  return box;
}
