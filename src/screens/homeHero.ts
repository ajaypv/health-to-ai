/**
 * The first thing on Home: the 3D body. It shows what the app knows (coloured parts) and what it does not (faint outlines with
 * blue beacons on the parts the best next step would light up), and one button for that next step.
 */
import { runAction } from '../core/actions';
import { haptics } from '../core/haptics';
import { app } from '../core/store';
import { requestRefresh } from '../core/ui';
import { el, prefersReducedMotion } from '../core/util';
import type { Domain, DomainId } from '../data/gaps';
import type { AppData } from '../data/health';
import type { Layer } from '../data/layers';
import { REGION, REGIONS } from '../data/nutrients';
import { activeNotes } from '../data/records';
import { getBodyViewer } from '../ui/bodyViewer';
import { svg } from '../ui/icons';
import { bodyState, bodyUi, layerPills, paintBody, renderBody } from './bodyView';

/** The intro plays once each time the app opens. */
let introPlayed = false;

const LAYER_DOMAIN: Partial<Record<Layer, DomainId>> = { nutrition: 'food', activity: 'activity', recovery: 'sleep', notes: 'notes' };

// ---------- the expanded view ----------
let full: HTMLDialogElement | null = null;

function fullView(): HTMLDialogElement {
  if (full) return full;
  const dlg = el('dialog', 'body-full');
  dlg.setAttribute('aria-label', 'Body, full view');
  // The dialog closes with the back button (the shell closes any open dialog) and with this tap.
  dlg.addEventListener('close', () => {
    dlg.replaceChildren();
    requestRefresh();
  });
  document.body.append(dlg);
  full = dlg;
  return dlg;
}

export const bodyFullOpen = () => !!full?.open;

export function openBodyFull() {
  const d = app.data;
  if (!d) return;
  const dlg = fullView();
  const close = el('button', 'icon-btn body-full-close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close full view');
  close.append(svg('close'));
  close.addEventListener('click', () => { haptics.tap(); dlg.close(); });
  dlg.replaceChildren(close, ...renderBody(d));
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}

// ---------- the Home card ----------
export function homeHero(d: AppData): HTMLElement {
  const viewer = getBodyViewer(prefersReducedMotion);
  let st = bodyState(d);

  const stage = el('div', 'body-stage hero-stage');
  const fail = el('p', 'body-fail');
  fail.hidden = true;
  fail.textContent = 'The 3D view is not available on this device.';
  const expand = el('button', 'hero-expand');
  expand.type = 'button';
  expand.setAttribute('aria-label', 'Open the body full size');
  expand.append(svg('expand'));
  expand.addEventListener('click', () => { haptics.tap(); openBodyFull(); });
  const pills = layerPills(() => paint());
  stage.append(viewer.host, pills, expand, fail);
  viewer.ready.catch(() => { fail.hidden = false; });

  const msg = el('div', 'hero-msg');
  const known = el('p', 'hero-known');
  const card = el('section', 'card wide home-hero', undefined, stage, msg, known);
  card.dataset.g = 'body';

  function paint() {
    st = bodyState(d);
    paintBody(st);
    const layer = bodyUi.layer;
    const dom: Domain | null = layer === 'overview' ? st.a.next : st.a.domains[LAYER_DOMAIN[layer]!];
    const needs = dom && (layer === 'overview' || dom.level < 2) && !(dom.id === 'notes' && dom.level > 0);
    msg.replaceChildren();
    if (needs && dom) {
      const btn = el('button', 'primary hero-cta', dom.actionLabel);
      btn.type = 'button';
      btn.addEventListener('click', () => { haptics.tap(); runAction(dom.action); });
      msg.append(el('p', 'hero-why', dom.why), btn);
    } else {
      const names = st.view.focus.map((id) => REGION[id].label.toLowerCase());
      const noted = [...new Set(activeNotes().flatMap((n) => (n.region ? [REGION[n.region].label.toLowerCase()] : [])))];
      msg.append(el('p', 'hero-why', layer === 'notes' && noted.length ? `Marked on your body: ${noted.join(', ')}. Tap a part to see the notes.` : names.length ? `Worth a look: ${names.join(', ')}. Open the body for the reasons.` : 'Nothing stands out. Tap a part to see what is behind its colour.'));
    }
    const total = REGIONS.length;
    known.textContent = st.a.known.size ? `${st.a.known.size} of ${total} parts have data behind them` : 'No parts have data behind them yet';
  }
  paint();

  // Tapping a part opens the full view on it.
  viewer.onPick((id) => {
    if (!id) return;
    haptics.tap();
    bodyUi.selected = id;
    viewer.select(id);
    openBodyFull();
  });
  // Home always starts from the whole body.
  viewer.select(null);

  void viewer.ready.then(() => {
    if (introPlayed) return;
    introPlayed = true;
    viewer.playIntro();
  }).catch(() => { /* no WebGL: nothing to animate */ });
  return card;
}
