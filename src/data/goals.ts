/** Daily calorie goal and the macro targets worked out from it. Kept on the phone. */
const KEY = 'h2ai.calgoal';
export const DEFAULT_CAL_GOAL = 2000;

export const calorieGoal = () => {
  try { const v = Number(localStorage.getItem(KEY)); if (v >= 800 && v <= 6000) return v; } catch { /* blocked */ }
  return DEFAULT_CAL_GOAL;
};
export const setCalorieGoal = (v: number) => { try { localStorage.setItem(KEY, String(Math.round(v))); } catch { /* blocked */ } };

/** A common balanced split: 25% of calories from protein, 50% from carbs, 25% from fat (4, 4 and 9 kcal per gram). */
export function macroTargets(kcal: number) {
  return { protein: Math.round((kcal * 0.25) / 4), carbs: Math.round((kcal * 0.5) / 4), fat: Math.round((kcal * 0.25) / 9) };
}
