/**
 * The AI summary of today: one card on Home and the same panel in a sheet from the Add menu. Nothing is sent until the button is
 * tapped. The last summary of the day is kept, so opening the app again shows it for free.
 */
import { haptics } from '../core/haptics';
import { app } from '../core/store';
import { requestRefresh, toast } from '../core/ui';
import { DEMO, el, errText } from '../core/util';
import { apiKey } from '../data/gemini';
import type { AppData } from '../data/health';
import { REGION } from '../data/nutrients';
import type { RegionId } from '../data/nutrients';
import { cachedSummary, clearSummary, makeSummary } from '../data/summary';
import type { Insight, Stored } from '../data/summary';
import { svg } from '../ui/icons';
import { pop } from '../ui/motion';
import { aiCharts } from './aiCharts';
import { bodyState, paintBody } from './bodyView';

const NOTICE = 'Sends today’s numbers (steps, sleep, heart, oxygen, stress, meals and medicine names, no location) to Google Gemini with your own key. On the free tier Google may use them to improve its products.';

const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

function keyBox(done: () => void): HTMLElement {
  const inp = el('input');
  inp.type = 'password';
  inp.placeholder = 'Gemini API key (free at aistudio.google.com/apikey)';
  inp.autocomplete = 'off';
  inp.setAttribute('aria-label', 'Gemini API key');
  const b = el('button', 'secondary', 'Save key');
  b.type = 'button';
  b.addEventListener('click', () => {
    if (!inp.value.trim()) return;
    apiKey.set(inp.value);
    toast('Key saved on this phone.');
    done();
  });
  return el('div', 'ai-key', undefined, inp, b);
}

function insights(title: string, items: Insight[], cls: string, empty: string): HTMLElement {
  const box = el('div', `ai-group ai-ins ${cls}`, undefined, el('h5', undefined, title));
  if (!items.length) { box.append(el('p', 'sub', empty)); return box; }
  for (const i of items) box.append(el('div', 'ai-in', undefined, el('b', undefined, i.name), ...(i.uses ? [el('p', undefined, undefined, el('span', undefined, 'What it does: '), document.createTextNode(i.uses))] : []), ...(i.effect ? [el('p', undefined, undefined, el('span', undefined, 'Effect on you: '), document.createTextNode(i.effect))] : [])));
  return box;
}

function list(title: string, items: string[], cls: string): HTMLElement | null {
  if (!items.length) return null;
  const ul = el('ul', `ai-list ${cls}`);
  for (const t of items) ul.append(el('li', undefined, t));
  return el('div', 'ai-group', undefined, el('h5', undefined, title), ul);
}

export interface PanelOptions {
  /** A body part chip was tapped. */
  onArea?: (id: RegionId) => void;
  /** Start straight away when there is no summary for today yet (used from the Add menu). */
  auto?: boolean;
}

export function aiPanel(d: AppData, opts: PanelOptions = {}): HTMLElement {
  const root = el('div', 'ai-panel');
  let busy = false;

  async function run() {
    if (busy) return;
    const key = apiKey.get();
    if (!key && !DEMO) { paint(null, 'key'); return; }
    busy = true;
    haptics.tap();
    paint(null, 'busy');
    try {
      const s = await makeSummary(key, app.data ?? d);
      busy = false;
      paintBody(bodyState(app.data ?? d));
      paint(s, 'done');
      requestRefresh();
    } catch (e) {
      busy = false;
      paint(null, 'idle', errText(e));
    }
  }

  function paint(s: Stored | null, state: 'idle' | 'key' | 'busy' | 'done', error = '') {
    root.replaceChildren();
    if (state === 'busy') {
      const b = el('div', 'ai-busy', undefined, el('i'), el('i'), el('i'), el('span', undefined, 'Reading your day…'));
      b.setAttribute('role', 'status');
      root.append(b);
      return;
    }
    if (!s) {
      root.append(el('p', 'ai-lead', 'A plain-language read of today: what is going well, what to watch and three things to do next. It looks at your steps, food, sleep, heart, blood oxygen and stress together.'));
      if (error) root.append(el('p', 'ai-error', error));
      if (state === 'key') root.append(el('p', 'sub', 'Add your Gemini key to use the summary. It is saved only on this phone.'), keyBox(() => void run()));
      else {
        const go = el('button', 'primary', error ? 'Try again' : 'Summarise my day');
        go.type = 'button';
        go.prepend(svg('sparkles'));
        go.addEventListener('click', () => void run());
        root.append(go, el('p', 'sub ai-notice', NOTICE));
      }
      return;
    }
    const x = s.summary;
    const body = el('div', 'ai-body');
    const top = el('div', 'ai-top');
    if (typeof x.score === 'number') {
      const tone = x.score >= 80 ? 'good' : x.score >= 50 ? 'warn' : 'bad';
      const C = 2 * Math.PI * 26;
      const sc = el('div', `ai-score ${tone}`);
      sc.setAttribute('role', 'img');
      sc.setAttribute('aria-label', `Day score ${x.score} out of 100`);
      sc.innerHTML = `<svg viewBox="0 0 60 60" aria-hidden="true"><circle class="track" cx="30" cy="30" r="26"/><circle class="fill" cx="30" cy="30" r="26" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>`;
      sc.append(el('b', undefined, String(x.score)));
      requestAnimationFrame(() => requestAnimationFrame(() => sc.querySelector('.fill')?.setAttribute('stroke-dashoffset', String(C * (1 - x.score! / 100)))));
      top.append(sc, el('div', 'ai-top-t', undefined, el('span', 'ai-kicker', x.score >= 80 ? 'A good day' : x.score >= 50 ? 'A mixed day' : 'A day to look after'), el('h4', 'ai-headline', x.headline)));
    } else top.append(el('h4', 'ai-headline', x.headline));
    body.append(top, el('p', 'ai-today', x.today));
    const charts = aiCharts(app.data ?? d);
    if (charts) body.append(charts);
    body.append(insights('Food today', x.food ?? [], 'food', 'No meals logged today yet. Add one with the camera.'), insights('Exercise today', x.exercise ?? [], 'move', 'No workout or long walk yet today.'));
    const todo = list('Do next', x.todo, 'todo');
    const watch = list('Watch', x.watch, 'watch');
    const wins = list('Going well', x.wins, 'wins');
    for (const g of [todo, watch, wins]) if (g) body.append(g);
    if (x.areas.length) {
      const detail = el('div', 'ai-area-detail');
      detail.hidden = true;
      const chips = el('div', 'ai-areas');
      for (const a of x.areas) {
        const b = el('button', `ai-chip ${a.level}`, REGION[a.region].label);
        b.type = 'button';
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', () => {
          haptics.select();
          for (const c of chips.querySelectorAll('button')) c.setAttribute('aria-pressed', String(c === b));
          detail.hidden = false;
          detail.replaceChildren(el('b', undefined, REGION[a.region].label), el('p', undefined, a.note), ...(a.tip ? [el('p', 'sub', `Try: ${a.tip}`)] : []));
          opts.onArea?.(a.region);
        });
        chips.append(b);
      }
      body.append(el('div', 'ai-group', undefined, el('h5', undefined, 'On your body'), chips, detail));
    }
    const redo = el('button', 'link-btn', 'Summarise again');
    redo.type = 'button';
    redo.addEventListener('click', () => { clearSummary(); paintBody(bodyState(app.data ?? d)); void run(); });
    body.append(el('p', 'sub ai-foot', `Updated ${clock(s.at)}. A coach’s read of your numbers, not medical advice.`), redo);
    root.append(body);
    pop(body);
  }

  const have = cachedSummary();
  if (have) paint(have, 'done');
  else if (opts.auto) void run();
  else paint(null, 'idle');
  return root;
}

/** The card on Home. */
export function aiHomeCard(d: AppData, onArea: (id: RegionId) => void): HTMLElement {
  const head = el('div', 'card-head', undefined, el('span', 'ai-badge', undefined, svg('sparkles')), el('span', 'label', 'Today’s AI summary'));
  const card = el('section', 'card wide ai-card', undefined, head, aiPanel(d, { onArea }));
  card.dataset.g = 'body';
  return card;
}

/** A full-screen page for the summary: its own top bar with a close button, and the whole day to scroll. */
export function openSummarySheet(onArea?: (id: RegionId) => void) {
  const d = app.data;
  if (!d) { toast('Connect your health data first.'); return; }
  const dlg = el('dialog', 'page');
  dlg.setAttribute('aria-label', 'AI summary of today');
  const x = el('button', 'icon-btn');
  x.type = 'button';
  x.setAttribute('aria-label', 'Close summary');
  x.append(svg('close'));
  x.addEventListener('click', () => { haptics.tap(); dlg.close(); });
  const bar = el('header', 'page-bar', undefined, el('h2', undefined, 'Today’s summary'), x);
  const main = el('div', 'page-body', undefined, aiPanel(d, { auto: !!apiKey.get() || DEMO, onArea: (id) => { dlg.close(); onArea?.(id); } }));
  dlg.append(bar, main);
  // The Home brief shows the latest summary, so redraw it once the page is closed. Nothing reads from a closed page: drop it.
  dlg.addEventListener('close', () => { dlg.remove(); requestRefresh(); });
  document.body.append(dlg);
  dlg.showModal();
}
