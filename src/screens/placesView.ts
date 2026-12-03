import { rangeFrom } from '../core/store';
import { requestRefresh, toast } from '../core/ui';
import { $, DEMO, EMPTY, NATIVE, el, errText, time } from '../core/util';
import { haptics } from '../core/haptics';
import * as Places from '../data/places';
import { fmtMinutes } from '../data/metrics';
import type { PlacesExport } from '../data/types';
import { cardHead, linkTo, section } from '../ui/components';
import { icon } from '../ui/icons';

const unnamed = (n: number) => `Unnamed spot ${n}`;

function labelRows(rows: Places.Row[]) {
  let n = 0;
  return new Map(rows.map((r) => [r.key, r.name ?? unnamed(++n)]));
}

export function placesExport(): PlacesExport | undefined {
  if (!Places.state.enabled) return undefined;
  const nowMs = Date.now();
  const from = rangeFrom(nowMs);
  const rows = Places.totals(from, nowMs);
  const labels = labelRows(rows);
  const labelAt = (name: string | null, lat: number, lon: number) =>
    name ?? labels.get(rows.find((r) => !r.name && Places.dist(r, { lat, lon }) <= Places.MATCH)?.key ?? '') ?? 'Unnamed spot';
  const here = Places.now(nowMs);
  return {
    note: 'Places come from phone location: stays of 5+ minutes, accurate to a few minutes. Coordinates are not included.',
    now: here
      ? { place: here.row ? labels.get(here.row.key) ?? 'Unnamed spot' : 'Unnamed spot', since: new Date(here.since).toISOString(), minutes: Math.round((nowMs - here.since) / 60_000) }
      : null,
    totals: rows.map((r) => ({ place: labels.get(r.key)!, minutes: Math.round(r.ms / 60_000), visits: r.visits })),
    visits: Places.recentVisits(from, nowMs).map((v) => ({
      place: labelAt(v.place, v.lat, v.lon),
      start: new Date(v.start).toISOString(),
      end: new Date(v.end).toISOString(),
      minutes: Math.round((v.end - v.start) / 60_000),
    })),
  };
}

/** The "Right now" card, used on Today and at the top of the Places block. */
function hereCard() {
  const nowMs = Date.now();
  const rows = Places.totals(rangeFrom(nowMs), nowMs);
  const labels = labelRows(rows);
  const here = Places.now(nowMs);
  const card = el('div', 'card');
  card.append(cardHead(icon('pin'), 'Right now'));
  if (here) {
    card.append(el('span', 'value', here.row ? labels.get(here.row.key)! : 'New place'));
    card.append(el('span', 'sub', `since ${time(new Date(here.since).toISOString())} · ${fmtMinutes((nowMs - here.since) / 60_000)}`));
  } else {
    card.append(el('span', 'value', 'On the move'));
    card.append(el('span', 'sub', 'A place counts once you stay 5 minutes'));
  }
  return { card, rows, labels };
}

/** Small card for the Today tab. Nothing when tracking is off. */
export function placesMini(): HTMLElement | null {
  if (!Places.state.enabled) return null;
  return linkTo(hereCard().card, 'more', 'Places, open More');
}

export function placesNode(): HTMLElement {
  const sec = section('places', 'Places');
  sec.dataset.places = '1';

  if (!Places.state.enabled) {
    const card = el('div', 'card');
    card.append(cardHead(icon('pin'), 'Where your time goes'));
    card.append(el('span', 'value', 'Home, work, gym…'));
    card.append(el('span', 'sub', 'See how long you spend at each place. It runs in the background with a notification, works out places on this phone only, and is accurate to a few minutes.'));
    const on = el('button', 'primary', 'Turn on place tracking');
    on.style.marginTop = '12px';
    on.addEventListener('click', () => { haptics.tap(); void enablePlaces(); });
    card.append(on);
    sec.append(card);
    return sec;
  }

  const { card, rows, labels } = hereCard();
  sec.append(card);

  if (rows.length) {
    const max = rows[0].ms;
    const list = el('ul', 'list places');
    for (const r of rows) {
      const bar = el('i');
      bar.style.width = `${Math.max(4, (r.ms / max) * 100)}%`;
      const sub = [`${r.visits} ${r.visits === 1 ? 'visit' : 'visits'}`, r.hint ?? ''].filter(Boolean).join(' · ');
      const li = el('li', 'tap', undefined,
        icon(r.name ? 'pin' : 'help'),
        el('div', 'grow', undefined, el('b', undefined, labels.get(r.key)!), el('small', undefined, sub), el('div', 'pbar', undefined, bar)),
        el('span', 'end', fmtMinutes(r.ms / 60_000)));
      li.tabIndex = 0;
      li.setAttribute('role', 'button');
      li.setAttribute('aria-label', `${labels.get(r.key)}, ${fmtMinutes(r.ms / 60_000)}. ${r.name ? 'Rename' : 'Name'} this place`);
      li.addEventListener('click', () => { haptics.tap(); openName(r); });
      li.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openName(r); } });
      list.append(li);
    }
    sec.append(list, el('p', 'sub', 'Tap a place to name or rename it.'));
  } else {
    sec.append(el('p', 'note', 'No stays of 5 minutes or more in this range yet. Keep the app open in your recent apps and the places will appear as you move around.'));
  }

  const stop = el('button', 'secondary', 'Stop tracking');
  stop.addEventListener('click', () => { void Places.stopTracking().then(() => { requestRefresh(); toast('Place tracking is off'); }); });
  const wipe = el('button', 'secondary', 'Delete place history');
  wipe.addEventListener('click', () => {
    if (!window.confirm('Delete all saved places and visit history from this phone?')) return;
    Places.clearAll();
    requestRefresh();
  });
  sec.append(el('details', 'more', undefined, el('summary', undefined, 'Place tracking settings'), el('div', 'sheet-actions', undefined, stop, wipe)));
  return sec;
}

async function enablePlaces() {
  if (!NATIVE && !DEMO) {
    toast('Place tracking only works in the Android app.');
    return;
  }
  try {
    await Places.startTracking(requestRefresh, (m) => toast(m));
    toast('Place tracking is on. Keep the app in your recent apps.');
  } catch (e) {
    toast(`Could not start: ${errText(e)}`);
  }
  requestRefresh();
}

/** Called once at launch: load saved places and resume tracking if it was on. */
export function initPlaces() {
  if (DEMO) { if (!EMPTY) Places.seedDemo(); return; }
  Places.load();
  // Resume tracking after the app was closed. Needs the app in the foreground, which it is right now.
  if (Places.state.enabled && NATIVE) void Places.startTracking(requestRefresh, (m) => toast(m)).catch(() => { /* shown as off */ });
  else if (!NATIVE) Places.state.enabled = false;
}

const nameDialog = $<HTMLDialogElement>('nameSheet');
const nameInput = $<HTMLInputElement>('nameInput');
let nameTarget: { place: Places.Place | null; lat: number; lon: number } | null = null;

function openName(r: Places.Row) {
  nameTarget = { place: r.place, lat: r.lat, lon: r.lon };
  nameInput.value = r.name ?? '';
  $('nameTitle').textContent = r.name ? 'Rename place' : 'Name this place';
  nameDialog.showModal();
}

function saveNameNow() {
  if (nameTarget) Places.saveName(nameTarget, nameInput.value);
  nameDialog.close();
  requestRefresh();
}

$('nameSave').addEventListener('click', saveNameNow);
$('nameCancel').addEventListener('click', () => nameDialog.close());
nameInput.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') saveNameNow(); });
$('chips').addEventListener('click', (ev) => {
  const chip = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-name]');
  if (chip) nameInput.value = chip.dataset.name ?? '';
});
