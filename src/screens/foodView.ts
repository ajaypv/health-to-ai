import { registerAction } from '../core/actions';
import { haptics } from '../core/haptics';
import { app, rangeFrom } from '../core/store';
import { requestRefresh, toast } from '../core/ui';
import { $, DAY, DEMO, EMPTY, dateTime, dayKey, el, errText, r0, show, startOfDay } from '../core/util';
import * as Food from '../data/food';
import { GeminiError, apiKey, demoEstimate, estimateFromPhoto, estimateFromSearch, modelOverride, photoToJpeg } from '../data/gemini';
import type { FoodEstimate } from '../data/gemini';
import type { FoodExport } from '../data/types';
import { bars, cardHead, linkTo, section, valueEl } from '../ui/components';
import { icon } from '../ui/icons';

export function foodExport(): FoodExport | undefined {
  const nowMs = Date.now();
  const list = Food.inRange(rangeFrom(nowMs), nowMs);
  if (!list.length) return undefined;
  const byDay = new Map<string, Food.FoodEntry[]>();
  for (const e of list) {
    const k = dayKey(new Date(e.at));
    byDay.set(k, [...(byDay.get(k) ?? []), e]);
  }
  return {
    note: 'Calories and macros are AI estimates from photos or web search, so treat them as approximate.',
    byDay: [...byDay].map(([date, es]) => ({ date, ...Food.totalsOf(es) })),
    meals: list.map((e) => ({ at: new Date(e.at).toISOString(), name: e.name, kcal: e.kcal, protein: e.protein, carbs: e.carbs, fat: e.fat, source: e.source })),
  };
}

function todayCard(withChart: boolean) {
  const nowMs = Date.now();
  const list = Food.inRange(rangeFrom(nowMs), nowMs);
  const todayList = Food.inRange(startOfDay(new Date(nowMs)).getTime(), nowMs);
  const t = Food.totalsOf(todayList);
  const card = el('div', 'card');
  card.append(cardHead(icon('food'), 'Calories logged today'));
  card.append(valueEl(`${r0(t.kcal)} kcal`));
  card.append(el('span', 'sub', todayList.length ? `Protein ${r0(t.protein)} g · Carbs ${r0(t.carbs)} g · Fat ${r0(t.fat)} g` : 'Nothing logged yet today'));
  if (withChart && app.days > 1) {
    const per = new Map<string, number>();
    for (const e of list) per.set(dayKey(new Date(e.at)), (per.get(dayKey(new Date(e.at))) ?? 0) + e.kcal);
    const vals = Array.from({ length: app.days }, (_, i) => per.get(dayKey(new Date(nowMs - (app.days - 1 - i) * DAY))) ?? 0);
    const logged = vals.filter((v) => v > 0);
    if (logged.length) card.append(el('span', 'sub', `average ${r0(logged.reduce((a, b) => a + b, 0) / logged.length)} kcal on days you logged`));
    card.append(bars(vals));
  }
  return { card, list };
}

/** Small card for the Today tab, only when something was logged today. */
export function foodMini(): HTMLElement | null {
  const nowMs = Date.now();
  if (!Food.inRange(startOfDay(new Date(nowMs)).getTime(), nowMs).length) return null;
  return linkTo(todayCard(false).card, 'more', 'Food log, open More');
}

export function foodNode(): HTMLElement {
  const sec = section('food', 'Food');
  const { card, list } = todayCard(true);
  const add = el('button', 'primary', 'Add food: photo or search');
  add.style.marginTop = '12px';
  add.addEventListener('click', () => { haptics.tap(); openFood(false); });
  card.append(add);
  sec.append(card);

  if (list.length) {
    const ul = el('ul', 'list');
    for (const e of [...list].reverse().slice(0, 20)) {
      const del = el('button', 'x');
      del.append(icon('close', 'x-ic'));
      del.setAttribute('aria-label', `Delete ${e.name}`);
      del.addEventListener('click', () => {
        haptics.tap();
        const { id, ...rest } = e;
        Food.removeFood(id);
        requestRefresh();
        toast(`Deleted ${e.name}`, { label: 'Undo', run: () => { Food.addFood(rest); requestRefresh(); } });
      });
      ul.append(
        el('li', 'ent', undefined,
          icon(e.source === 'photo' ? 'camera' : 'search'),
          el('div', 'grow', undefined, el('b', undefined, e.name), el('small', undefined, `${dateTime(new Date(e.at).toISOString())} · P ${r0(e.protein)} · C ${r0(e.carbs)} · F ${r0(e.fat)} g`)),
          el('span', 'end', `${r0(e.kcal)} kcal`),
          del),
      );
    }
    sec.append(ul);
  }

  const keyRow = el('div', 'sheet-actions');
  const change = el('button', 'secondary', apiKey.get() ? 'Change key' : 'Add Gemini key');
  change.addEventListener('click', () => openFood(true));
  keyRow.append(change);
  if (apiKey.get()) {
    const rm = el('button', 'secondary', 'Remove key');
    rm.addEventListener('click', () => { apiKey.clear(); requestRefresh(); toast('Key removed from this phone'); });
    keyRow.append(rm);
  }
  sec.append(el('details', 'more', undefined, el('summary', undefined, 'Food settings'),
    el('p', undefined, 'Calories are estimated by Google Gemini with your own free API key from aistudio.google.com/apikey, saved only on this phone. On the free plan Google may use what you send, including photos, to improve its products, and people may read it, so avoid photos of other people or anything private. Estimates are approximate.'), keyRow));
  return sec;
}

export function initFood() {
  if (DEMO && !EMPTY) Food.seedDemoFood();
  else if (DEMO) Food.skipPersist();
  else Food.loadFood();
  registerAction('log-meal', () => openFood(false));
}

// ---------- the "Add food" sheet ----------
const foodDialog = $<HTMLDialogElement>('foodSheet');
const foodText = $<HTMLInputElement>('foodText');
const foodGo = $<HTMLButtonElement>('foodGo');
const foodMsg = $('foodMsg');
const foodImg = $<HTMLImageElement>('foodImg');
let foodMode: 'photo' | 'search' = 'photo';
let photo: { base64: string; dataUrl: string } | null = null;
let estimate: FoodEstimate | null = null;

function setFoodMode(m: 'photo' | 'search') {
  foodMode = m;
  for (const b of $('foodMode').querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.mode === m));
  show($('photoPane'), m === 'photo');
  foodText.placeholder = m === 'photo' ? 'Optional note, for example: 2 rotis, small bowl of dal' : 'What did you eat? For example: 2 dosa with sambar';
  foodGo.textContent = m === 'photo' ? 'Estimate from photo' : 'Search calories';
}

function showKeyBox(on: boolean) {
  show($('keyBox'), on);
  show($('foodMain'), !on);
  if (on) {
    $<HTMLInputElement>('keyInput').value = '';
    $<HTMLInputElement>('modelInput').value = modelOverride.get();
  }
}

function openFood(forceKey: boolean) {
  photo = null;
  estimate = null;
  foodImg.hidden = true;
  foodText.value = '';
  foodMsg.textContent = '';
  show($('foodResult'), false);
  setFoodMode('photo');
  showKeyBox(forceKey || (!DEMO && !apiKey.get()));
  foodDialog.showModal();
}

async function onPhoto(input: HTMLInputElement) {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  foodMsg.textContent = 'Preparing photo…';
  try {
    photo = await photoToJpeg(file);
    foodImg.src = photo.dataUrl;
    foodImg.hidden = false;
    show($('foodResult'), false);
    foodMsg.textContent = 'Add a note if you like, then tap Estimate.';
  } catch (e) {
    photo = null;
    foodMsg.textContent = errText(e);
  }
}

function fillResult(est: FoodEstimate) {
  estimate = est;
  $<HTMLInputElement>('fName').value = est.name;
  $<HTMLInputElement>('fKcal').value = String(Math.round(est.calories));
  $<HTMLInputElement>('fProt').value = String(Math.round(est.protein));
  $<HTMLInputElement>('fCarb').value = String(Math.round(est.carbs));
  $<HTMLInputElement>('fFat').value = String(Math.round(est.fat));
  const ul = $('fItems');
  ul.replaceChildren(...est.items.map((i) => el('li', undefined, undefined,
    el('div', 'grow', undefined, el('b', undefined, i.name), el('small', undefined, [i.portion, `P ${r0(i.protein)} · C ${r0(i.carbs)} · F ${r0(i.fat)} g`].filter(Boolean).join(' · '))),
    el('span', 'end', `${r0(i.calories)} kcal`))));
  ul.hidden = est.items.length === 0;
  $('fMeta').textContent = `Confidence: ${est.confidence}.${est.notes ? ` ${est.notes}` : ''} You can edit the numbers before adding.`;
  const src = $('fSources');
  src.replaceChildren();
  if (est.sources.length) {
    src.append('Sources: ');
    est.sources.slice(0, 4).forEach((s, i) => {
      const a = el('a', undefined, s.title.slice(0, 40));
      a.href = s.uri;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      src.append(...(i ? [', '] : []), a);
    });
  }
  show($('foodResult'), true);
}

async function runEstimate() {
  const text = foodText.value.trim();
  if (foodMode === 'photo' && !photo) { foodMsg.textContent = 'Take or choose a photo first.'; return; }
  if (foodMode === 'search' && !text) { foodMsg.textContent = 'Type what you ate first.'; return; }
  const key = apiKey.get();
  if (!DEMO && !key) { showKeyBox(true); return; }

  foodGo.disabled = true;
  foodMsg.textContent = foodMode === 'photo' ? 'Looking at your food…' : 'Searching the web…';
  show($('foodResult'), false);
  try {
    const est = DEMO
      ? await demoEstimate(foodMode === 'search', text)
      : foodMode === 'photo' ? await estimateFromPhoto(key, photo!.base64, text) : await estimateFromSearch(key, text);
    fillResult(est);
    foodMsg.textContent = '';
    haptics.success();
  } catch (e) {
    foodMsg.textContent = errText(e);
    if (e instanceof GeminiError && (e.status === 400 || e.status === 403)) showKeyBox(true);
  } finally {
    foodGo.disabled = false;
  }
}

function addToLog() {
  const val = (id: string) => Math.max(0, Number($<HTMLInputElement>(id).value) || 0);
  const kcal = val('fKcal');
  if (!kcal) { foodMsg.textContent = 'Enter the calories first.'; return; }
  Food.addFood({
    at: Date.now(),
    name: $<HTMLInputElement>('fName').value.trim() || 'Meal',
    kcal, protein: val('fProt'), carbs: val('fCarb'), fat: val('fFat'),
    source: foodMode, confidence: estimate?.confidence,
  });
  foodDialog.close();
  requestRefresh();
  haptics.success();
  toast('Added to your food log');
}

$('foodClose').addEventListener('click', () => foodDialog.close());
$('foodMode').addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-mode]');
  if (b) { setFoodMode(b.dataset.mode as 'photo' | 'search'); foodMsg.textContent = ''; show($('foodResult'), false); }
});
$<HTMLInputElement>('camInput').addEventListener('change', (ev) => { void onPhoto(ev.target as HTMLInputElement); });
$<HTMLInputElement>('picInput').addEventListener('change', (ev) => { void onPhoto(ev.target as HTMLInputElement); });
foodGo.addEventListener('click', () => { void runEstimate(); });
foodText.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && foodMode === 'search') void runEstimate(); });
$('foodAdd').addEventListener('click', addToLog);
$('keySave').addEventListener('click', () => {
  const k = $<HTMLInputElement>('keyInput').value.trim();
  if (!k && !apiKey.get()) { toast('Paste your key first'); return; }
  if (k) apiKey.set(k);
  modelOverride.set($<HTMLInputElement>('modelInput').value);
  showKeyBox(false);
  foodMsg.textContent = 'Key saved. Now add a photo or description.';
  requestRefresh();
});
