/**
 * A small food table so a logged meal can be turned into vitamins and minerals.
 *
 * The food log holds calories and macros only, so micronutrients have to come from somewhere. These are
 * ROUGH per-serving values, rounded from typical USDA FoodData Central and ICMR figures. They are good enough to
 * show which nutrients a day leans on, and nowhere near good enough for anything medical. The screen says so.
 *
 * Each row is: label, words that match it, serving, kcal, then the 15 nutrients in the order of NUTRIENT_ORDER.
 */
import type { NutrientId } from './nutrients';

export const NUTRIENT_ORDER: NutrientId[] = [
  'protein', 'fibre', 'vitA', 'vitC', 'vitD', 'vitE', 'vitK', 'calcium', 'iron', 'potassium', 'magnesium', 'zinc', 'omega3', 'b12', 'folate',
];

export type Amounts = Record<NutrientId, number>;

export interface Food {
  label: string;
  words: string[];
  serving: string;
  kcal: number;
  per: Amounts;
}

// prettier-ignore
const ROWS: [string, string[], string, number, number[]][] = [
  // label, match words, serving, kcal, [protein, fibre, A, C, D, E, K, calcium, iron, potassium, magnesium, zinc, omega3, B12, folate]
  ['Oats', ['oat', 'porridge', 'daliya'], '1 bowl', 150, [6, 4, 0, 0, 0, 0.3, 1, 21, 2, 164, 57, 2.3, 0.1, 0, 14]],
  ['Cereal', ['cereal', 'cornflake', 'muesli'], '1 bowl', 150, [3, 1, 150, 10, 2, 0.5, 1, 100, 8, 60, 10, 3, 0, 1.5, 150]],
  ['Banana', ['banana'], '1 medium', 105, [1.3, 3.1, 4, 10, 0, 0.1, 0.6, 6, 0.3, 422, 32, 0.2, 0, 0, 24]],
  ['Apple', ['apple'], '1 medium', 95, [0.5, 4.4, 5, 8, 0, 0.3, 4, 11, 0.2, 195, 9, 0.1, 0, 0, 5]],
  ['Orange', ['orange', 'mosambi', 'citrus', 'lemon'], '1 medium', 62, [1.2, 3.1, 14, 70, 0, 0.2, 0, 52, 0.1, 237, 13, 0.1, 0, 0, 39]],
  ['Mango', ['mango'], '1 cup', 100, [1.4, 2.6, 89, 60, 0, 1.5, 6, 18, 0.3, 277, 19, 0.1, 0.1, 0, 71]],
  ['Papaya', ['papaya'], '1 cup', 62, [0.7, 2.5, 68, 88, 0, 0.4, 3, 31, 0.2, 264, 33, 0.1, 0, 0, 53]],
  ['Watermelon', ['watermelon', 'melon'], '1 cup', 46, [0.9, 0.6, 43, 12, 0, 0.1, 0.2, 11, 0.4, 170, 15, 0.1, 0, 0, 4]],
  ['Grapes', ['grape'], '1 cup', 104, [1.1, 1.4, 5, 16, 0, 0.3, 22, 15, 0.5, 288, 11, 0.1, 0, 0, 4]],
  ['Berries', ['berry', 'berries', 'strawberr', 'blueberr'], '1 cup', 70, [1, 3.6, 4, 40, 0, 0.8, 15, 15, 0.4, 114, 15, 0.2, 0.1, 0, 15]],
  ['Mixed fruit', ['fruit'], '1 cup', 80, [1, 2.5, 40, 30, 0, 0.4, 5, 20, 0.4, 250, 15, 0.2, 0, 0, 25]],
  ['Dates', ['date', 'raisin'], '2 pieces', 130, [1, 3, 0, 0, 0, 0, 1, 30, 0.4, 330, 26, 0.2, 0, 0, 6]],
  ['Avocado', ['avocado'], 'half', 160, [2, 6.7, 7, 10, 0, 2.1, 21, 12, 0.6, 485, 29, 0.6, 0.1, 0, 81]],
  ['Tomato', ['tomato'], '1 medium', 22, [1.1, 1.5, 52, 17, 0, 0.7, 10, 12, 0.3, 292, 15, 0.2, 0, 0, 18]],
  ['Carrot', ['carrot', 'gajar'], '1 medium', 25, [0.6, 1.7, 509, 4, 0, 0.3, 8, 20, 0.2, 195, 7, 0.1, 0, 0, 10]],
  ['Broccoli', ['broccoli'], '1 cup', 55, [3.7, 5.1, 120, 101, 0, 2.3, 220, 62, 1, 457, 33, 0.7, 0.1, 0, 168]],
  ['Cauliflower or cabbage', ['cauliflower', 'gobi', 'cabbage'], '1 cup', 29, [2.3, 2.9, 0, 55, 0, 0.1, 17, 20, 0.4, 176, 12, 0.3, 0, 0, 55]],
  ['Leafy greens', ['spinach', 'palak', 'saag', 'methi', 'kale', 'greens'], '1 cup cooked', 41, [5.3, 4.3, 943, 18, 0, 3.7, 889, 245, 6.4, 839, 157, 1.4, 0.2, 0, 263]],
  ['Salad vegetables', ['salad', 'cucumber', 'lettuce'], '1 cup', 16, [0.7, 0.5, 5, 3, 0, 0.1, 17, 16, 0.3, 152, 13, 0.2, 0, 0, 14]],
  ['Mixed vegetables', ['sabzi', 'subzi', 'vegetable', 'mixed veg', 'bhindi', 'brinjal', 'baingan'], '1 cup', 150, [4, 4, 200, 15, 0, 2, 30, 50, 1.5, 400, 30, 0.6, 0.05, 0, 50]],
  ['Green peas', ['pea ', 'peas', 'matar'], '1 cup', 134, [8.6, 8.8, 95, 23, 0, 0.2, 41, 43, 2.5, 354, 62, 1.9, 0.1, 0, 101]],
  ['Sprouts', ['sprout'], '1 cup', 31, [3, 1.9, 2, 14, 0, 0.1, 34, 14, 0.8, 155, 21, 0.4, 0, 0, 63]],
  ['Potato', ['potato', 'aloo'], '1 medium', 160, [4, 4, 2, 17, 0, 0.1, 3, 26, 1.9, 900, 50, 0.6, 0, 0, 48]],
  ['Sweet potato', ['sweet potato'], '1 medium', 112, [2, 3.9, 1096, 22, 0, 0.3, 3, 40, 0.8, 438, 33, 0.4, 0, 0, 18]],
  ['Fries', ['fries', 'chips'], '1 portion', 365, [4, 4, 0, 10, 0, 2, 10, 20, 1, 700, 40, 0.5, 0, 0, 35]],
  ['Egg', ['egg', 'omelette', 'omelet'], '2 eggs', 144, [12.6, 0, 160, 0, 2.2, 1, 0.4, 56, 1.8, 138, 12, 1.1, 0.1, 1.1, 47]],
  ['Chicken', ['chicken'], '100 g', 165, [31, 0, 6, 0, 0.1, 0.3, 0.3, 15, 1, 256, 29, 1, 0.03, 0.3, 4]],
  ['Chicken biryani', ['biryani', 'pulao'], '1 plate', 450, [22, 2, 30, 2, 0.3, 2, 15, 50, 2.5, 350, 45, 2.5, 0.1, 0.4, 35]],
  ['Chicken curry', ['chicken curry', 'tikka'], '1 cup', 300, [28, 2, 60, 10, 0.3, 3, 10, 40, 1.8, 450, 40, 2.3, 0.1, 0.3, 15]],
  ['Butter chicken', ['butter chicken', 'makhani'], '1 cup', 440, [27, 2, 150, 12, 0.3, 3, 10, 90, 2, 500, 40, 2.5, 0.1, 0.5, 15]],
  ['Red meat', ['mutton', 'lamb', 'beef', 'goat', 'keema'], '100 g', 250, [25, 0, 0, 0, 0.1, 0.2, 2, 17, 2.5, 330, 23, 5, 0.05, 2.5, 6]],
  ['Salmon', ['salmon'], '100 g', 206, [22, 0, 13, 0, 11, 0.6, 0.1, 15, 0.3, 384, 30, 0.6, 2, 3.2, 29]],
  ['Fish', ['fish', 'rohu', 'pomfret', 'hilsa', 'sardine', 'mackerel'], '100 g', 150, [20, 0, 20, 0, 3, 1, 0.1, 60, 1, 400, 30, 0.8, 0.5, 2, 15]],
  ['Tuna', ['tuna'], '100 g', 130, [28, 0, 20, 0, 3, 0.5, 0.1, 15, 1.3, 240, 30, 0.9, 0.3, 2.5, 4]],
  ['Prawns', ['shrimp', 'prawn'], '100 g', 99, [24, 0, 54, 0, 0.1, 1.3, 0.2, 70, 0.5, 260, 37, 1.6, 0.3, 1.2, 3]],
  ['Milk', ['milk', 'latte', 'cappuccino'], '1 cup', 150, [8, 0, 112, 0, 3, 0.1, 0.3, 300, 0.1, 390, 26, 1, 0.1, 1.2, 12]],
  ['Curd or yogurt', ['curd', 'yogurt', 'yoghurt', 'dahi'], '1 cup', 150, [8.5, 0, 30, 1, 0, 0.1, 0.4, 300, 0.1, 380, 32, 1.5, 0, 1, 28]],
  ['Raita', ['raita'], '1 small bowl', 80, [3, 0.5, 15, 1, 0, 0.1, 3, 100, 0.2, 150, 12, 0.5, 0, 0.4, 10]],
  ['Lassi or buttermilk', ['lassi', 'buttermilk', 'chaas'], '1 glass', 150, [6, 0, 25, 1, 0, 0.1, 0.5, 200, 0.1, 280, 25, 0.9, 0, 0.8, 15]],
  ['Paneer', ['paneer', 'cottage cheese'], '60 g', 180, [11, 0, 60, 0, 0.2, 0.3, 1, 130, 0.3, 60, 15, 1.2, 0, 0.5, 8]],
  ['Cheese', ['cheese'], '30 g', 110, [7, 0, 75, 0, 0.2, 0.1, 0.5, 200, 0.1, 30, 8, 0.9, 0, 0.3, 5]],
  ['Rice', ['rice'], '1 cup cooked', 205, [4.3, 0.6, 0, 0, 0, 0.1, 0, 16, 0.8, 55, 19, 0.8, 0, 0, 30]],
  ['Roti or chapati', ['roti', 'chapati', 'phulka', 'chapathi'], '1 piece', 120, [3.1, 2, 0, 0, 0, 0.1, 1, 13, 1, 60, 25, 0.6, 0, 0, 10]],
  ['Paratha', ['paratha', 'naan', 'kulcha'], '1 piece', 260, [5, 2, 10, 0, 0, 0.5, 3, 20, 1.4, 80, 30, 0.8, 0, 0, 15]],
  ['Dosa', ['dosa', 'uttapam', 'uthappam'], '1 piece', 130, [3, 1, 0, 0, 0, 0.2, 1, 15, 1, 80, 20, 0.6, 0, 0, 20]],
  ['Idli', ['idli', 'idly'], '2 pieces', 116, [4, 1, 0, 0, 0, 0.1, 1, 15, 1, 70, 20, 0.5, 0, 0, 25]],
  ['Sambar', ['sambar', 'sambhar'], '1 cup', 130, [6, 5, 60, 8, 0, 1, 20, 70, 2.3, 500, 45, 1, 0, 0, 80]],
  ['Chutney', ['chutney'], '2 tbsp', 60, [1, 1.5, 0, 0.5, 0, 0.1, 0.3, 8, 0.5, 80, 10, 0.4, 0, 0, 8]],
  ['Dal', ['dal', 'daal', 'lentil'], '1 cup', 200, [9, 6, 3, 2, 0, 0.2, 2, 25, 3, 400, 35, 1.3, 0.05, 0, 150]],
  ['Beans or chickpeas', ['rajma', 'chana', 'chole', 'chickpea', 'bean', 'hummus'], '1 cup', 240, [12, 9, 2, 2, 0, 0.4, 5, 70, 3.5, 500, 60, 2, 0.1, 0, 200]],
  ['Tofu or soy', ['tofu', 'soy', 'tempeh'], '100 g', 80, [8, 0.3, 0, 0, 0, 0, 2, 350, 2.7, 120, 30, 1, 0.1, 0, 15]],
  ['Khichdi', ['khichdi', 'khichri'], '1 bowl', 300, [10, 5, 20, 3, 0, 0.5, 5, 40, 2.5, 350, 45, 1.5, 0, 0, 90]],
  ['Upma', ['upma'], '1 cup', 230, [6, 3, 10, 3, 0, 1, 5, 20, 1.5, 150, 30, 0.8, 0, 0, 30]],
  ['Poha', ['poha'], '1 plate', 250, [4, 2, 10, 5, 0, 0.5, 3, 20, 3, 180, 25, 0.6, 0, 0, 20]],
  ['Samosa', ['samosa', 'pakora', 'bhaji'], '1 piece', 260, [4, 2, 10, 3, 0, 2, 5, 20, 1.2, 250, 20, 0.6, 0, 0, 25]],
  ['Bread', ['bread', 'toast', 'bun'], '2 slices', 150, [6, 2.5, 0, 0, 0, 0.3, 2, 90, 2, 120, 30, 1, 0.05, 0, 70]],
  ['Sandwich', ['sandwich'], '1 whole', 300, [12, 3, 60, 5, 0.5, 1, 10, 120, 2, 250, 30, 1.5, 0.05, 0.5, 60]],
  ['Wrap', ['wrap', 'roll', 'tortilla', 'burrito'], '1 wrap', 200, [5, 2, 0, 0, 0, 0.3, 1, 60, 2, 90, 20, 0.7, 0, 0, 60]],
  ['Pizza', ['pizza'], '1 slice', 285, [12, 2.5, 100, 2, 0.5, 1, 5, 200, 2.5, 200, 25, 1.5, 0.1, 0.6, 70]],
  ['Burger', ['burger'], '1 burger', 500, [26, 2, 60, 2, 0.5, 1, 5, 150, 4, 400, 40, 5, 0.1, 1.5, 80]],
  ['Pasta or noodles', ['pasta', 'noodle', 'spaghetti', 'macaroni'], '1 cup cooked', 220, [8, 2.5, 0, 0, 0, 0.1, 0.2, 10, 1.8, 60, 25, 1.3, 0, 0, 100]],
  ['Soup', ['soup'], '1 bowl', 100, [4, 2, 100, 8, 0, 1, 10, 30, 1, 300, 20, 0.6, 0, 0.1, 30]],
  ['Smoothie', ['smoothie', 'shake'], '1 glass', 200, [5, 3, 40, 40, 0, 1, 5, 150, 1, 500, 40, 0.8, 0, 0.6, 50]],
  ['Almonds', ['almond', 'badam'], '28 g', 165, [6, 3.5, 0, 0, 0, 7.3, 0, 76, 1, 208, 76, 0.9, 0, 0, 12]],
  ['Walnuts', ['walnut', 'akhrot'], '28 g', 185, [4.3, 1.9, 0, 0.4, 0, 0.2, 0.8, 28, 0.8, 125, 45, 0.9, 2.5, 0, 28]],
  ['Nuts', ['nut', 'cashew', 'pista', 'peanut', 'dry fruit'], '28 g', 165, [6, 2, 0, 0, 0, 2, 5, 25, 1.5, 190, 60, 1.2, 0, 0, 30]],
  ['Peanut butter', ['peanut butter'], '2 tbsp', 190, [7, 2, 0, 0, 0, 2.9, 0.3, 17, 0.6, 210, 50, 0.9, 0, 0, 24]],
  ['Flax or chia seeds', ['flax', 'chia', 'seeds'], '1 tbsp', 55, [1.9, 2.8, 0, 0, 0, 0.1, 0.3, 26, 0.6, 57, 40, 0.4, 2.4, 0, 9]],
  ['Chocolate', ['chocolate', 'cocoa'], '30 g', 170, [2, 2, 5, 0, 0, 0.3, 2, 30, 2, 200, 50, 0.8, 0, 0.1, 5]],
];

export const FOODS: Food[] = ROWS.map(([label, words, serving, kcal, v]) => ({
  label,
  words,
  serving,
  kcal,
  per: Object.fromEntries(NUTRIENT_ORDER.map((id, i) => [id, v[i]])) as Amounts,
}));

// Longest words first, so "peanut butter" is taken before "butter" or "nut", and "sweet potato" before "potato".
const WORDS = FOODS.flatMap((f) => f.words.map((w) => ({ w, food: f }))).sort((a, b) => b.w.length - a.w.length);

/** The foods a meal name mentions. Matches the start of a word, so "eggs" finds "egg" but "ham" never finds "hamburger". */
export function matchFoods(name: string): Food[] {
  let rest = ` ${name.toLowerCase().replace(/[^a-z ]+/g, ' ')} `;
  const found: Food[] = [];
  for (const { w, food } of WORDS) {
    const needle = ` ${w.trim()}`;
    const at = rest.indexOf(needle);
    if (at === -1) continue;
    // A trailing space in the word means "this whole word"; otherwise any ending is fine (plurals).
    if (w.endsWith(' ') && rest[at + needle.length] !== ' ') continue;
    rest = rest.slice(0, at) + ' '.repeat(needle.length) + rest.slice(at + needle.length);
    if (!found.includes(food)) found.push(food);
  }
  return found;
}
