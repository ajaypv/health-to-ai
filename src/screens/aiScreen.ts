/**
 * The AI page: everything that uses the user's own Gemini key in one place. Ask or log in plain words, photograph a meal, read a
 * prescription or report, try a suggested question, and read the day's summary in full. Nothing is sent until the user taps.
 */
import { haptics } from '../core/haptics';
import { app } from '../core/store';
import { el } from '../core/util';
import { CTX, ctxHidden, ctxOn, setCtx } from '../data/aiContext';
import { apiKey } from '../data/gemini';
import type { AppData } from '../data/health';
import { openChat } from '../sheets/chatSheet';
import type { ChatStart } from '../sheets/chatSheet';
import { icon, svg } from '../ui/icons';
import type { IconName } from '../ui/icons';
import { section } from '../ui/components';
import { aiPanel } from './aiSummary';
import { getBodyViewer } from '../ui/bodyViewer';
import { bodyUi } from './bodyView';
import { prefersReducedMotion } from '../core/util';

const ASKS = [
  'What should I eat for dinner tonight?',
  'Why might my sleep be short?',
  'How can I get my steps up today?',
  'What does my resting heart rate say?',
];

/** One switch for each kind of data the AI may be shown. */
function contextCard(): HTMLElement {
  const list = el('ul', 'list ctx-list');
  const note = el('p', 'sub');
  const paintNote = () => {
    const hidden = ctxHidden();
    note.textContent = hidden.length ? `Hidden from the AI: ${hidden.map((c) => c.label.toLowerCase()).join(', ')}.` : 'The AI can see all of these when you ask it to summarise or chat.';
  };
  for (const c of CTX) {
    const sw = el('input');
    sw.type = 'checkbox';
    sw.className = 'switch';
    sw.checked = ctxOn(c.key);
    sw.setAttribute('aria-label', `Show ${c.label} to the AI`);
    sw.addEventListener('change', () => { setCtx(c.key, sw.checked); haptics.select(); paintNote(); });
    list.append(el('li', undefined, undefined, icon(c.icon), el('div', 'grow', undefined, el('b', undefined, c.label), el('small', undefined, c.sub)), sw));
  }
  paintNote();
  const card = el('div', 'card wide');
  card.dataset.g = 'settings';
  card.append(list, note, el('p', 'sub', 'A new summary or chat only reads what is switched on. Copy for AI is your own copy and always includes everything.'));
  return card;
}

export function renderAI(d: AppData): Node[] {
  // Ask box: looks like a text field, opens the chat.
  const ask = el('button', 'ai-ask');
  ask.type = 'button';
  ask.append(el('span', 'ai-ask-ico', undefined, svg('sparkles')), el('span', undefined, 'Ask or log anything…'), svg('send'));
  ask.addEventListener('click', () => { haptics.tap(); openChat('type'); });

  const keyNote = apiKey.get()
    ? el('p', 'sub', 'Using your Gemini key. Photos are made small on your phone before they are sent.')
    : el('p', 'sub', 'You need a free Gemini key to use these. The chat will ask for it once and keep it on this phone.');

  const hero = el('section', 'ai-hero', undefined,
    el('h2', undefined, 'Your health assistant'),
    el('p', undefined, 'Log meals, read reports and get a plain read of your day.'),
    ask, keyNote);

  const grid = el('div', 'add-grid');
  const tile = (ic: IconName, title: string, sub: string, start: ChatStart) => {
    const b = el('button', 'add-tile');
    b.type = 'button';
    b.append(icon(ic), el('b', undefined, title), el('span', undefined, sub));
    b.addEventListener('click', () => { haptics.tap(); openChat(start); });
    grid.append(b);
  };
  tile('camera', 'Photo of a meal', 'Take a picture, get calories', 'meal');
  tile('file', 'Prescription or report', 'Read a photo or PDF', 'doc');

  const chips = el('div', 'ai-asks');
  for (const q of ASKS) {
    const b = el('button', undefined, q);
    b.type = 'button';
    b.addEventListener('click', () => { haptics.select(); openChat('type', q); });
    chips.append(b);
  }

  const panel = aiPanel(app.data ?? d, {
    onArea: (id) => {
      getBodyViewer(prefersReducedMotion).select(id);
      bodyUi.selected = id;
      document.querySelector<HTMLElement>('.tab[data-tab="today"]')?.click();
      setTimeout(() => document.querySelector('.home-hero')?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' }), 150);
    },
  });
  const read = el('div', 'card wide ai-read', undefined, panel);
  read.dataset.g = 'body';

  return [hero, grid, section('today', 'Try asking', chips), section('body', 'Today’s read', read), section('settings', 'What the AI can see', contextCard())];
}
