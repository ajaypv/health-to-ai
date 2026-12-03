/**
 * The Body tab: a 3D body that shows which parts are supported by what you eat, the areas that need attention,
 * and your weight. Everything here is educational. See the notes at the bottom of the screen.
 */
import { app } from '../core/store';
import { DAY, el, num, prefersReducedMotion, r0, startOfDay } from '../core/util';
import { analyse, fmtAmount, levelOf, proteinTarget, topSources } from '../data/coverage';
import type { Analysis, Level, RegionCover } from '../data/coverage';
import * as Food from '../data/food';
import type { AppData } from '../data/health';
import { NUTRIENT, REGION, REGIONS } from '../data/nutrients';
import type { NutrientId, RegionId } from '../data/nutrients';
import { cardHead, note, section } from '../ui/components';
import { getBodyViewer } from '../ui/bodyViewer';
import type { RegionLook } from '../ui/bodyViewer';
import { icon } from '../ui/icons';
import { spark } from '../ui/spark';

const LEVEL_COLOR: Record<Level, string> = { strong: '#22c55e', ok: '#2dd4bf', low: '#f59e0b', none: '#94a3b8' };
const LEVEL_WORD: Record<Level, string> = { strong: 'Well supported', ok: 'Fairly supported', low: 'Needs attention', none: 'Not scored' };
const GLOW: Record<Level, number> = { strong: 0.8, ok: 0.5, low: 0.55, none: 0 };

// Remembered while the app is open, so a refresh or a visit to another tab does not reset the view.
let period: 1 | 7 = 7;
let selected: RegionId | null = null;

const pct = (v: number) => `${Math.round(v * 100)}%`;
const list = (names: string[]) => (names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

function latestWeight(d: AppData): { kg: number; change: number | null; series: (number | null)[] } | null {
  const series = d.insights?.trends.weight ?? [];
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

export function renderBody(d: AppData): Node[] {
  const weight = latestWeight(d);
  const viewer = getBodyViewer(prefersReducedMotion);

  const entriesFor = () => {
    const now = Date.now();
    return Food.inRange(startOfDay(new Date(now - (period - 1) * DAY)).getTime(), now);
  };
  let result: Analysis = analyse(entriesFor(), weight?.kg ?? null);

  // ---------- the stage ----------
  const stage = el('div', 'body-stage');
  const seg = el('div', 'seg body-period');
  seg.setAttribute('role', 'group');
  seg.setAttribute('aria-label', 'Period');
  for (const [p, label] of [[1, 'Today'], [7, '7 days']] as const) {
    const b = el('button', undefined, label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(period === p));
    b.addEventListener('click', () => {
      period = p;
      for (const x of seg.querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b));
      update();
    });
    seg.append(b);
  }
  const fail = el('p', 'body-fail');
  fail.hidden = true;
  fail.textContent = 'The 3D view is not available on this device. The list below has the same information.';
  const hint = el('p', 'body-hint', 'Drag sideways to turn · tap a part');
  const pill = el('button', 'body-pill');
  pill.type = 'button';
  pill.hidden = true;
  pill.addEventListener('click', () => detail.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' }));
  stage.append(viewer.host, seg, hint, pill, fail);
  viewer.ready.catch(() => {
    fail.hidden = false;
    hint.hidden = true;
  });

  // ---------- region chips: also the accessible way to use the whole screen ----------
  const chips = el('div', 'body-chips');
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', 'Body parts');
  const chipOf = new Map<RegionId, HTMLButtonElement>();
  for (const r of REGIONS) {
    const b = el('button', 'body-chip');
    b.type = 'button';
    b.append(el('i'), el('span', undefined, r.label));
    b.addEventListener('click', () => choose(selected === r.id ? null : r.id));
    chipOf.set(r.id, b);
    chips.append(b);
  }

  const detail = el('div', 'card wide body-detail');
  detail.setAttribute('aria-live', 'polite');
  const focusCard = el('div', 'card wide body-focus');

  // ---------- painting ----------
  function paintChips() {
    for (const r of REGIONS) {
      const b = chipOf.get(r.id)!;
      const c = result.regions[r.id];
      b.style.setProperty('--lv', LEVEL_COLOR[c.level]);
      b.setAttribute('aria-pressed', String(selected === r.id));
      b.classList.toggle('focus', result.focus.includes(r.id));
      b.setAttribute('aria-label', `${r.label}, ${c.score === null ? LEVEL_WORD.none : `${LEVEL_WORD[c.level]}, ${pct(c.score)}`}${result.focus.includes(r.id) ? ', focus area' : ''}`);
    }
  }

  function paintLooks() {
    const looks: Partial<Record<RegionId, RegionLook>> = {};
    for (const r of REGIONS) {
      const c = result.regions[r.id];
      looks[r.id] = { color: LEVEL_COLOR[c.level], glow: GLOW[c.level], pulse: result.focus.includes(r.id) };
    }
    viewer.setLooks(looks);
  }

  function nutrientRow(n: RegionCover['nutrients'][number], region: RegionId) {
    const def = NUTRIENT[n.id];
    const why = def.links.find((l) => l.region === region)?.why ?? '';
    const lv = levelOf(n.share);
    const row = el('div', 'bn-row');
    row.style.setProperty('--c', LEVEL_COLOR[lv]);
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
    else if (result.meals) row.append(el('p', 'sub bn-from', `Nothing logged gave much ${lower(def.label)}. ${list(topSources(n.id).map((f) => lower(f.label)))} are good sources.`));
    row.append(link(def.source.name, def.source.url));
    return row;
  }

  function paintDetail() {
    detail.replaceChildren();
    pill.hidden = !selected;
    hint.hidden = !!selected;
    if (!selected) {
      detail.hidden = true;
      return;
    }
    {
      const pc = result.regions[selected];
      pill.style.setProperty('--lv', LEVEL_COLOR[pc.level]);
      pill.textContent = `${REGION[selected].label} · ${pc.score === null ? LEVEL_WORD.none : `${pct(pc.score)} ${LEVEL_WORD[pc.level].toLowerCase()}`} · details ↓`;
    }
    detail.hidden = false;
    const r = REGION[selected];
    const c = result.regions[selected];
    detail.style.setProperty('--lv', LEVEL_COLOR[c.level]);
    const head = el('div', 'bd-head');
    head.append(
      el('div', undefined, undefined, el('h4', undefined, r.label), el('p', 'sub', r.blurb)),
      el('div', 'bd-score', undefined, el('b', undefined, c.score === null ? '–' : pct(c.score)), el('span', undefined, LEVEL_WORD[c.level])),
    );
    detail.append(head);
    if (!c.nutrients.length) {
      detail.append(el('p', 'sub', 'None of the nutrients this tab tracks maps to this part, so it is not scored. It stays neutral.'));
    } else if (!result.meals) {
      detail.append(el('p', 'sub', 'Log a meal on the Today tab and this part will light up.'));
    } else {
      const rows = el('div', 'bn-rows');
      for (const n of [...c.nutrients].sort((a, b) => a.share - b.share)) rows.append(nutrientRow(n, selected));
      detail.append(rows);
    }
    detail.append(el('p', 'sub bd-note', 'Describes what these nutrients are generally needed for. It does not say anything about your health.'));
  }

  function paintFocus() {
    focusCard.replaceChildren(cardHead(icon('brain'), 'Focus areas'));
    if (!result.meals) {
      focusCard.append(el('p', 'sub', 'No meals logged in this period yet. Add food on the Today tab to see which parts of the body your meals support.'));
      return;
    }
    if (!result.focus.length) {
      focusCard.append(el('span', 'value lv-text-0', 'Nothing stands out'), el('p', 'sub', 'Every scored part is at 60% or more of what the tracked nutrients call for.'));
      return;
    }
    const ul = el('div', 'bf-list');
    for (const id of result.focus) {
      const c = result.regions[id];
      const lows = [...c.nutrients].sort((a, b) => a.share - b.share).filter((n) => n.share < 0.6).slice(0, 2);
      const b = el('button', 'bf-item');
      b.type = 'button';
      b.style.setProperty('--lv', LEVEL_COLOR.low);
      b.append(
        el('div', 'part-top', undefined, el('b', undefined, REGION[id].label), el('span', undefined, pct(c.score ?? 0))),
        el('p', 'sub', `Low on ${list(lows.map((n) => lower(NUTRIENT[n.id].label)))}. Try ${list([...new Set(lows.flatMap((n) => topSources(n.id, 2).map((f) => lower(f.label))))].slice(0, 4))}.`),
      );
      b.addEventListener('click', () => choose(id));
      ul.append(b);
    }
    focusCard.append(ul);
  }

  function choose(id: RegionId | null) {
    selected = id;
    viewer.select(id);
    paintChips();
    paintDetail();
  }

  function update() {
    result = analyse(entriesFor(), weight?.kg ?? null);
    paintLooks();
    paintChips();
    paintDetail();
    paintFocus();
    summary.textContent = result.meals
      ? `Based on ${result.meals} meal${result.meals === 1 ? '' : 's'} over ${result.loggedDays} day${result.loggedDays === 1 ? '' : 's'}, ${result.recognisedMeals} matched to the food table. Amounts are daily averages. Targets are scaled to the ${r0(result.kcalPerDay)} kcal a day you logged (a full day is 2,000), because logs are rarely complete.`
      : 'No meals logged in this period.';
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
  } else {
    wCard.append(el('p', 'sub', 'No weight yet. Allow weight in Health Connect, or log it in an app that writes to it.'));
  }
  const totals = Food.totalsOf(entriesFor());
  const days = Math.max(1, result.loggedDays);
  if (result.meals) {
    wCard.append(
      el('p', 'sub', `Your logged meals average ${r0(totals.kcal / days)} kcal and ${r0(totals.protein / days)} g protein a day.${weight ? ` A common protein reference for your weight is ${proteinTarget(weight.kg)} g a day (0.8 g per kg).` : ''}`),
    );
  }

  // ---------- notes ----------
  const about = el('div', 'card wide body-about');
  about.append(
    el('p', 'sub', 'Educational only, not medical advice. Which parts light up comes from the vitamins and minerals your logged meals are estimated to contain, set against standard daily values. Food values come from a small table matched by meal name, so they are rough. A part showing low means your log is light on its nutrients, not that anything is wrong.'),
    el('p', 'sub', 'The 3D model is a male reference body, simplified for phones.'),
  );
  const credit = el('p', 'sub');
  credit.append('3D anatomy: BodyParts3D © The Database Center for Life Science, ', link('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'), ', packaged by ', link('human-atlas', 'https://github.com/ashemag/human-atlas'), ' (MIT), simplified for this app.');
  about.append(credit);

  update();

  const wrap = section('body', 'Body benefits', stage, chips, summary, detail, focusCard, wCard, about);
  return [wrap, ...(app.allowed.size ? [] : [note('Connect Health Connect to see your weight here.')])];
}
