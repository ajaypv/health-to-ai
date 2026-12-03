/**
 * The expanded body: the same 3D body as Home, full size, with a layer for each thing the app knows (food, activity, sleep,
 * health notes), the reason behind each part, what is still missing, and weight. Educational only, see the notes at the bottom.
 */
import { runAction } from '../core/actions';
import { app } from '../core/store';
import { el, num, prefersReducedMotion, r0 } from '../core/util';
import { activityReasons } from '../data/activityMap';
import { fmtAmount, levelOf, proteinTarget, topSources } from '../data/coverage';
import type { RegionCover } from '../data/coverage';
import { assess } from '../data/gaps';
import { aiTags } from '../data/summary';
import type { Assessment } from '../data/gaps';
import type { AppData } from '../data/health';
import { LAYERS, NOTE_COLOR, STATUS_COLOR, computeScores, layerView, statusOf } from '../data/layers';
import type { Layer, LayerView, Scores, Status } from '../data/layers';
import { NUTRIENT, REGION, REGIONS } from '../data/nutrients';
import type { RegionId } from '../data/nutrients';
import { activeNotes } from '../data/records';
import { currentWeek } from '../data/week';
import { getBodyViewer } from '../ui/bodyViewer';
import { cardHead, note, section } from '../ui/components';
import { icon } from '../ui/icons';
import { spark } from '../ui/spark';

const WORD: Record<Status, string> = { strong: 'Well supported', ok: 'Fairly supported', low: 'Needs attention', none: 'Not scored' };

/** Shared by Home and the expanded view, and remembered while the app is open. */
export const bodyUi = { layer: 'overview' as Layer, selected: null as RegionId | null };

const pct = (v: number) => `${Math.round(v * 100)}%`;
const list = (names: string[]) => (names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function latestWeight(d: AppData | null): { kg: number; change: number | null; series: (number | null)[] } | null {
  const series = d?.insights?.trends.weight ?? [];
  const have = series.filter(num);
  if (!have.length) return null;
  return { kg: have[have.length - 1], change: have.length > 1 ? have[have.length - 1] - have[0] : null, series };
}

function link(text: string, url: string) {
  const a = el('a', 'src-link', text);
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}

export interface BodyState {
  a: Assessment;
  scores: Scores;
  view: LayerView;
}

export function bodyState(d: AppData | null): BodyState {
  const a = assess(d);
  const scores = computeScores(d, a);
  return { a, scores, view: layerView(bodyUi.layer, scores, a) };
}

/** Colour the body for the current layer. */
export function paintBody(st: BodyState) {
  let looks = st.view.looks;
  // Parts the AI summary pointed at: amber and pulsing to watch, green and calm when going well. Health notes keep their colour.
  if (bodyUi.layer === 'overview' && aiTags.size) {
    looks = { ...looks };
    for (const [id, t] of aiTags) {
      if (looks[id].color === NOTE_COLOR) continue;
      looks[id] = t.level === 'watch' ? { color: STATUS_COLOR.low, glow: 0.9, pulse: true } : { color: STATUS_COLOR.strong, glow: 0.7, pulse: false };
    }
  }
  const viewer = getBodyViewer(prefersReducedMotion);
  viewer.setLooks(looks);
  // Labels on the body itself: the part, and in a few words why.
  viewer.setPins(bodyUi.layer === 'overview' ? [...aiTags.values()].map((t) => ({ region: t.region, title: REGION[t.region].label, note: t.short || t.note.split(/[.,;]/)[0].slice(0, 26), tone: t.level })) : []);
}

/** The layer switch, shared by Home and the expanded view. `onChange` runs after the layer changed. */
export function layerPills(onChange: () => void): HTMLElement {
  const row = el('div', 'layer-pills');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', 'What to show on the body');
  for (const l of LAYERS) {
    const b = el('button', undefined, l.label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(bodyUi.layer === l.id));
    b.addEventListener('click', () => {
      bodyUi.layer = l.id;
      for (const x of row.querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b));
      onChange();
    });
    row.append(b);
  }
  return row;
}

export function renderBody(d: AppData): Node[] {
  const weight = latestWeight(d);
  const viewer = getBodyViewer(prefersReducedMotion);
  let st = bodyState(d);

  // ---------- the stage ----------
  const stage = el('div', 'body-stage');
  const fail = el('p', 'body-fail');
  fail.hidden = true;
  fail.textContent = 'The 3D view is not available on this device. The list below has the same information.';
  const hint = el('p', 'body-hint', 'Drag sideways to turn · tap a part');
  const pill = el('button', 'body-pill');
  pill.type = 'button';
  pill.hidden = true;
  pill.addEventListener('click', () => detail.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' }));
  stage.append(viewer.host, hint, pill, fail);
  viewer.ready.catch(() => {
    fail.hidden = false;
    hint.hidden = true;
  });

  const pills = layerPills(() => update());

  // ---------- region chips: also the accessible way to use the whole screen ----------
  const chips = el('div', 'body-chips');
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', 'Body parts');
  const chipOf = new Map<RegionId, HTMLButtonElement>();
  for (const r of REGIONS) {
    const b = el('button', 'body-chip');
    b.type = 'button';
    b.append(el('i'), el('span', undefined, r.label));
    b.addEventListener('click', () => choose(bodyUi.selected === r.id ? null : r.id));
    chipOf.set(r.id, b);
    chips.append(b);
  }

  const detail = el('div', 'card wide body-detail');
  detail.setAttribute('aria-live', 'polite');
  const gapCard = el('div', 'card wide body-focus');
  const focusCard = el('div', 'card wide body-focus');

  const statusFor = (id: RegionId): Status => statusOf(st.view.scoreOf(id));
  const notedFor = (id: RegionId) => activeNotes().filter((n) => n.region === id);
  const isNoted = (id: RegionId) => notedFor(id).length > 0;
  const colorFor = (id: RegionId) => st.view.looks[id].color;

  // ---------- painting ----------
  function paintChips() {
    for (const r of REGIONS) {
      const b = chipOf.get(r.id)!;
      const sc = st.view.scoreOf(r.id);
      const noted = isNoted(r.id);
      b.style.setProperty('--lv', noted ? NOTE_COLOR : colorFor(r.id));
      b.setAttribute('aria-pressed', String(bodyUi.selected === r.id));
      b.classList.toggle('focus', st.view.focus.includes(r.id) || noted);
      b.setAttribute('aria-label', `${r.label}, ${noted ? 'has a health note' : sc === null ? 'no data yet' : `${WORD[statusFor(r.id)]}, ${pct(sc)}`}${st.view.focus.includes(r.id) ? ', focus area' : ''}`);
    }
  }

  function nutrientRow(n: RegionCover['nutrients'][number], region: RegionId) {
    const def = NUTRIENT[n.id];
    const why = def.links.find((l) => l.region === region)?.why ?? '';
    const row = el('div', 'bn-row');
    row.style.setProperty('--c', STATUS_COLOR[levelOf(n.share)]);
    const bar = el('div', 'pbar');
    const fill = el('i');
    fill.style.width = `${Math.max(3, n.share * 100)}%`;
    bar.append(fill);
    row.append(
      el('div', 'part-top', undefined, el('b', undefined, def.label), el('span', undefined, `${fmtAmount(n.perDay, def.unit)} of ${fmtAmount(n.fair, def.unit)} · ${pct(n.share)}`)),
      bar,
      el('p', 'sub', `${why}`),
    );
    if (n.top.length) row.append(el('p', 'sub bn-from', `Mostly from ${list(n.top.map((t) => lower(t.food)))}`));
    else if (st.scores.nutrition.meals) row.append(el('p', 'sub bn-from', `Nothing logged gave much ${lower(def.label)}. ${list(topSources(n.id).map((f) => lower(f.label)))} are good sources.`));
    row.append(link(def.source.name, def.source.url));
    return row;
  }

  function block(title: string, ...kids: Node[]) {
    return el('div', 'bd-block', undefined, el('h5', undefined, title), ...kids);
  }

  function paintDetail() {
    detail.replaceChildren();
    const sel = bodyUi.selected;
    pill.hidden = !sel;
    hint.hidden = !!sel;
    if (!sel) {
      detail.hidden = true;
      return;
    }
    detail.hidden = false;
    const r = REGION[sel];
    const sc = st.view.scoreOf(sel);
    const noted = isNoted(sel);
    const lv = noted ? NOTE_COLOR : colorFor(sel);
    pill.style.setProperty('--lv', lv);
    pill.textContent = `${r.label} · ${noted ? 'health note' : sc === null ? 'no data yet' : `${pct(sc)} ${WORD[statusFor(sel)].toLowerCase()}`} · details ↓`;
    detail.style.setProperty('--lv', lv);
    detail.append(el('div', 'bd-head', undefined,
      el('div', undefined, undefined, el('h4', undefined, r.label), el('p', 'sub', r.blurb)),
      el('div', 'bd-score', undefined, el('b', undefined, sc === null ? '–' : pct(sc)), el('span', undefined, sc === null ? 'No data yet' : WORD[statusFor(sel)])),
    ));

    const layer = bodyUi.layer;
    const all = layer === 'overview';

    const tag = aiTags.get(sel);
    if (all && tag) detail.append(block("From today's AI summary", el('p', 'sub', tag.note), ...(tag.tip ? [el('p', 'sub', `Try: ${tag.tip}`)] : [])));
    if (all || layer === 'notes') {
      const ns = notedFor(sel);
      if (ns.length) {
        detail.append(block('Your health notes', ...ns.map((n) => el('p', 'sub', `${n.title}${n.date ? ` · since ${n.date}` : ''}${n.status === 'resolved' ? ' · resolved' : ''}${n.notes ? ` · ${n.notes}` : ''}`))));
      } else if (layer === 'notes') {
        detail.append(el('p', 'sub', 'No injury or condition noted for this part. Add one in the chat and it will show here.'));
      }
    }
    if (all || layer === 'nutrition') {
      const c = st.scores.nutrition.regions[sel];
      if (!c.nutrients.length) {
        if (layer === 'nutrition') detail.append(el('p', 'sub', 'None of the nutrients tracked here maps to this part, so it is not scored. It stays neutral.'));
      } else if (!st.scores.nutrition.meals) {
        detail.append(el('p', 'sub', 'Log a meal and this part will light up.'));
      } else {
        const rows = el('div', 'bn-rows');
        for (const n of [...c.nutrients].sort((a, b) => a.share - b.share)) rows.append(nutrientRow(n, sel));
        detail.append(block('From your meals', rows));
      }
    }
    if (all || layer === 'activity') {
      const why = activityReasons(currentWeek(), sel);
      if (why.length) detail.append(block('From your activity this week', ...why.map((t) => el('p', 'sub', t))));
      else if (layer === 'activity') detail.append(el('p', 'sub', st.a.connected ? 'Nothing this week loads this part, or activity is not allowed yet.' : 'Connect Health Connect to see which parts your steps and workouts used.'));
    }
    if (all || layer === 'recovery') {
      const score = d.insights?.sleep?.score;
      if (st.scores.by.recovery[sel] !== undefined && score !== undefined) detail.append(block('From your sleep', el('p', 'sub', `Sleep score ${score} out of 100. Good sleep gives this part the time it needs to recover.`)));
      else if (layer === 'recovery') detail.append(el('p', 'sub', 'Sleep does not tell us about this part.'));
    }
    detail.append(el('p', 'sub bd-note', 'Describes what the data is generally linked to. It does not say anything about your health.'));
  }

  function paintGaps() {
    gapCard.replaceChildren(cardHead(icon('brain'), 'What would help'));
    const missing = Object.values(st.a.domains).filter((x) => x.level < 2);
    if (!st.a.connected) missing.unshift(st.a.next!);
    const seen = new Set<string>();
    const rows = missing.filter((x) => (seen.has(x.action + x.label) ? false : (seen.add(x.action + x.label), true)));
    if (!rows.length) {
      gapCard.append(el('span', 'value lv-text-0', 'Everything is covered'), el('p', 'sub', 'There is enough data behind every part. Keep logging to keep it current.'));
      return;
    }
    const ul = el('div', 'bf-list');
    for (const dom of rows) {
      const b = el('button', 'bf-item');
      b.type = 'button';
      b.style.setProperty('--lv', STATUS_COLOR.none);
      b.append(el('div', 'part-top', undefined, el('b', undefined, dom.actionLabel), el('span', undefined, dom.regions.length ? `${dom.regions.length} parts` : '')), el('p', 'sub', dom.why));
      b.addEventListener('click', () => runAction(dom.action));
      ul.append(b);
    }
    gapCard.append(ul);
  }

  function paintFocus() {
    const layer = bodyUi.layer;
    focusCard.hidden = layer === 'notes';
    focusCard.replaceChildren(cardHead(icon('brain'), 'Focus areas'));
    const meals = st.scores.nutrition.meals;
    if (layer === 'nutrition' && !meals) {
      focusCard.append(el('p', 'sub', 'No meals logged in the last 7 days yet. Add food to see which parts of the body your meals support.'));
      return;
    }
    if (!st.view.focus.length) {
      focusCard.append(el('span', 'value lv-text-0', Object.keys(st.view.looks).some((k) => st.view.scoreOf(k as RegionId) !== null) ? 'Nothing stands out' : 'Nothing to show yet'), el('p', 'sub', 'Every scored part is at 60% or more of what the data calls for.'));
      return;
    }
    const ul = el('div', 'bf-list');
    for (const id of st.view.focus) {
      const sc = st.view.scoreOf(id) ?? 0;
      const lows = [...st.scores.nutrition.regions[id].nutrients].sort((a, b) => a.share - b.share).filter((n) => n.share < 0.6).slice(0, 2);
      const b = el('button', 'bf-item');
      b.type = 'button';
      b.style.setProperty('--lv', STATUS_COLOR.low);
      const tip = layer === 'activity' ? 'Only a little of this part was used this week.' : layer === 'recovery' ? 'Your last nights were short for this part to recover.'
        : lows.length ? `Low on ${list(lows.map((n) => lower(NUTRIENT[n.id].label)))}. Try ${list([...new Set(lows.flatMap((n) => topSources(n.id, 2).map((f) => lower(f.label))))].slice(0, 4))}.` : 'Scores below 60%.';
      b.append(el('div', 'part-top', undefined, el('b', undefined, REGION[id].label), el('span', undefined, pct(sc))), el('p', 'sub', tip));
      b.addEventListener('click', () => choose(id));
      ul.append(b);
    }
    focusCard.append(ul);
  }

  function choose(id: RegionId | null) {
    bodyUi.selected = id;
    viewer.select(id);
    paintChips();
    paintDetail();
  }

  function update() {
    st = bodyState(d);
    paintBody(st);
    paintChips();
    paintDetail();
    paintGaps();
    paintFocus();
    const n = st.scores.nutrition;
    summary.textContent = bodyUi.layer === 'nutrition' || bodyUi.layer === 'overview'
      ? n.meals
        ? `Food: ${n.meals} meal${n.meals === 1 ? '' : 's'} over ${n.loggedDays} day${n.loggedDays === 1 ? '' : 's'}, ${n.recognisedMeals} matched to the food table. Amounts are daily averages over the last 7 days, scaled to the ${r0(n.kcalPerDay)} kcal a day you logged (a full day is 2,000), because logs are rarely complete.`
        : 'No meals logged in the last 7 days.'
      : bodyUi.layer === 'activity' ? 'Activity: steps and workouts from the last 7 days, scored against 150 weighted minutes a week.'
        : bodyUi.layer === 'recovery' ? 'Recovery: your sleep score from the last nights.' : 'Notes: injuries and conditions you have told the app about.';
  }

  viewer.onPick((id) => choose(id));
  const summary = el('p', 'sub body-summary');

  // ---------- weight ----------
  const wCard = el('div', 'card wide body-weight');
  wCard.dataset.g = 'body';
  wCard.append(cardHead(icon('scale'), 'Weight'));
  if (weight) {
    const rounded = Math.round(weight.kg * 10) / 10;
    wCard.append(el('span', 'value', `${rounded}`, el('small', undefined, 'kg')));
    if (weight.change !== null) {
      const ch = Math.round(weight.change * 10) / 10;
      wCard.append(el('p', 'sub', `${ch === 0 ? 'No change' : `${ch > 0 ? '+' : '−'}${Math.abs(ch)} kg`} over the last 30 days`));
    }
    wCard.append(spark(weight.series, 'Weight over the last 30 days'));
    if (st.scores.nutrition.meals) wCard.append(el('p', 'sub', `A common protein reference for your weight is ${proteinTarget(weight.kg)} g a day (0.8 g per kg).`));
  } else {
    wCard.append(el('p', 'sub', 'No weight yet. Allow weight in Health Connect, or log it in an app that writes to it.'));
  }

  // ---------- notes ----------
  const about = el('div', 'card wide body-about');
  about.append(
    el('p', 'sub', 'Educational only, not medical advice. Colour comes from your logged meals, steps, workouts and sleep, set against standard references. Food values come from a small table matched by meal name, so they are rough. A part showing low means your data is light there, not that anything is wrong. Faint parts have no data behind them yet.'),
    el('p', 'sub', 'The 3D model is a male reference body, simplified for phones.'),
  );
  const credit = el('p', 'sub');
  credit.append('3D anatomy: BodyParts3D © The Database Center for Life Science, ', link('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'), ', packaged by ', link('human-atlas', 'https://github.com/ashemag/human-atlas'), ' (MIT), simplified for this app.');
  about.append(credit);

  update();
  if (bodyUi.selected) viewer.select(bodyUi.selected);

  const wrap = section('body', 'Body', stage, pills, chips, summary, detail, gapCard, focusCard, wCard, about);
  return [wrap, ...(app.allowed.size ? [] : [note('Connect Health Connect to see your weight here.')])];
}
