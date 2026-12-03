/**
 * Deep-dive pages: tap a ring on Home for the whole story behind it. What the number is made of, how the last two weeks looked next
 * to your usual range, and a way into the full section. Everything here is read from data the app already has.
 */
import { haptics } from '../core/haptics';
import { el } from '../core/util';
import { typicalRange } from '../data/baseline';
import type { AppData } from '../data/health';
import { SLEEP_TARGET, recoveryAdvice, recoveryLabel, sleepLabel } from '../data/insights';
import { fmtMinutes } from '../data/metrics';
import { currentWalking, stepGoal } from '../data/walking';
import { infoButton } from '../ui/infoSheet';
import { svg } from '../ui/icons';
import { spark } from '../ui/spark';

export type DeepKind = 'sleep' | 'recovery' | 'activity';

const DAYS = 14;

function trend(title: string, values: (number | null)[], label: string, fmt: (v: number) => string): HTMLElement {
  const recent = values.slice(-DAYS);
  const have = recent.filter((v): v is number => v !== null);
  const band = typicalRange(values);
  const box = el('section', 'dd-block');
  box.append(el('h3', undefined, title));
  if (have.length < 2) {
    box.append(el('p', 'sub', 'Not enough days yet to draw a line.'));
    return box;
  }
  box.append(spark(recent, label, band));
  const avg = have.reduce((a, b) => a + b, 0) / have.length;
  box.append(el('p', 'sub', `Average ${fmt(avg)} over ${have.length} days${band ? `. Your usual range is ${fmt(band.lo)} to ${fmt(band.hi)}.` : '.'}`));
  return box;
}

function parts(rows: { name: string; text: string; pct: number }[]): HTMLElement {
  const ul = el('ul', 'dd-parts');
  for (const r of rows) {
    const fill = el('i');
    fill.style.width = `${Math.max(3, Math.min(100, Math.round(r.pct)))}%`;
    ul.append(el('li', undefined, undefined,
      el('span', 'dd-name', r.name), el('span', 'dd-text', r.text), el('span', 'dd-bar', undefined, fill)));
  }
  return el('section', 'dd-block', undefined, el('h3', undefined, 'What it is made of'), ul);
}

function build(kind: DeepKind, d: AppData): { title: string; big: string; label: string; note: string; blocks: HTMLElement[]; tab: string } {
  const t = d.insights?.trends;
  if (kind === 'sleep') {
    const s = d.insights?.sleep;
    const night = d.sleep[0];
    const blocks: HTMLElement[] = [];
    if (s) blocks.push(parts(s.parts.map((p) => ({ name: p.name, text: p.text, pct: (p.points / p.of) * 100 }))));
    if (t) blocks.push(trend('Last 14 nights', t.sleep, 'Time asleep, last 14 nights', (v) => fmtMinutes(v)));
    if (s) {
      const bits: string[] = [];
      if (s.avg7 !== null) bits.push(`7-night average ${fmtMinutes(s.avg7)}`);
      bits.push(s.debt7 > 0 ? `${fmtMinutes(s.debt7)} short in total of ${fmtMinutes(SLEEP_TARGET)} a night` : 'No sleep debt this week');
      if (s.bedtime) bits.push(`Usual bedtime ${s.bedtime.avg}`);
      blocks.push(el('section', 'dd-block', undefined, el('h3', undefined, 'This week'), el('p', 'sub', `${bits.join('. ')}.`)));
    }
    return {
      title: 'Sleep',
      big: s ? String(s.score) : night ? fmtMinutes(night.asleepMinutes) : '–',
      label: s ? sleepLabel(s.score) : night ? 'asleep last night' : 'No sleep yet',
      note: 'An estimate from your sleep sessions. It is not a device score.',
      blocks, tab: 'sleep',
    };
  }
  if (kind === 'recovery') {
    const r = d.insights?.recovery;
    const blocks: HTMLElement[] = [];
    if (r) blocks.push(parts(r.parts.map((p) => ({ name: p.name, text: p.text, pct: p.score }))));
    if (t) {
      blocks.push(trend('Resting heart rate', t.resting, 'Resting heart rate, last 14 days', (v) => `${Math.round(v)} bpm`));
      blocks.push(trend('Heart rate variability', t.hrv, 'Heart rate variability, last 14 days', (v) => `${Math.round(v)} ms`));
    }
    return {
      title: 'Recovery',
      big: r ? String(r.score) : '–',
      label: r ? `${recoveryLabel(r.score)}. ${recoveryAdvice(r.score)}` : 'Calibrating. It needs a few days of sleep and heart rate.',
      note: 'An estimate from sleep, resting heart rate and stress. It is not medical advice.',
      blocks, tab: 'heart',
    };
  }
  const steps = d.byId.get('steps')?.today ?? null;
  const goal = stepGoal();
  const days = currentWalking()?.days ?? [];
  const series = days.map((x) => x.steps);
  const last = days.slice(-DAYS).filter((x) => x.steps !== null);
  const met = last.filter((x) => (x.steps ?? 0) >= goal).length;
  const blocks: HTMLElement[] = [];
  blocks.push(trend('Steps, last 14 days', series, 'Steps, last 14 days', (v) => Math.round(v).toLocaleString()));
  if (last.length) blocks.push(el('section', 'dd-block', undefined, el('h3', undefined, 'Your goal'), el('p', 'sub', `You reached ${goal.toLocaleString()} steps on ${met} of the last ${last.length} days.`)));
  return {
    title: 'Activity',
    big: steps !== null ? Math.round(steps).toLocaleString() : '–',
    label: steps !== null ? `steps today, ${Math.round((steps / goal) * 100)}% of ${goal.toLocaleString()}` : 'No steps yet today',
    note: 'Steps come from your watch or phone through Health Connect.',
    blocks, tab: 'activity',
  };
}

export function openDeepDive(kind: DeepKind, d: AppData) {
  const v = build(kind, d);
  const dlg = el('dialog', 'page dd');
  dlg.setAttribute('aria-label', `${v.title} in depth`);
  const x = el('button', 'icon-btn');
  x.type = 'button';
  x.setAttribute('aria-label', `Close ${v.title}`);
  x.append(svg('close'));
  x.addEventListener('click', () => { haptics.tap(); dlg.close(); });
  const head = el('h2', undefined, v.title);
  if (kind !== 'activity') head.append(infoButton(kind === 'sleep' ? 'sleepScore' : 'recovery'));
  const bar = el('header', 'page-bar', undefined, head, x);

  const open = el('button', 'primary', `Open ${v.title}`);
  open.type = 'button';
  open.addEventListener('click', () => {
    dlg.close();
    document.querySelector<HTMLElement>(`button.tab[data-tab="${v.tab}"]`)?.click();
  });
  const main = el('div', 'page-body', undefined,
    el('div', 'dd-hero', undefined, el('b', undefined, v.big), el('span', undefined, v.label)),
    ...v.blocks,
    el('p', 'sub', v.note),
    open);
  dlg.append(bar, main);
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}
