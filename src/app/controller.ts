/**
 * What the shell does, apart from how it looks: read Health Connect, keep `app` up to date, move between tabs. React
 * components call these and read `app`; nothing here touches the DOM except the scroll position and open dialogs.
 */
import { App } from '@capacitor/app';
import type { HealthDataType } from '@capgo/capacitor-health';
import { haptics } from '../core/haptics';
import { app, notify } from '../core/store';
import { REFRESH_EVENT, setStatus, toast } from '../core/ui';
import { DEMO, NATIVE, el, errText } from '../core/util';
import { Health, READ_TYPES, fetchAll } from '../data/health';
import { loadWalking } from '../data/walking';
import { loadWeek } from '../data/week';
import { initFood } from '../screens/foodView';
import { bodyFullOpen } from '../screens/homeHero';
import { initPlaces } from '../screens/placesView';
import { initRecords } from '../screens/recordsView';
import { initReminders } from '../core/reminders';
import { makeExport } from '../sheets/copySheet';
import { setTab } from './tabs';

/** The launch overlay, as far as the shell needs it. */
export interface Launch { ready(): void; readonly active: boolean }

let lastLoadedAt = 0;
let loading = false;
let launch: Launch = { ready() {}, active: false };

export async function loadAll() {
  if (loading) return;
  loading = true;
  app.busy = !!app.data;
  notify();
  setStatus('Syncing…', 'busy');
  try {
    const [d] = await Promise.all([fetchAll(app.allowed, app.days), loadWeek(app.allowed), loadWalking(app.allowed)]);
    app.data = d;
    app.exportData = makeExport(d);
    lastLoadedAt = Date.now();
    setStatus(`Updated ${d.now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${DEMO ? ' · demo data' : ''}`, 'ok');
  } finally {
    app.busy = false;
    loading = false;
    notify('data');
  }
}

export function setRange(days: number) {
  if (days === app.days) return;
  haptics.select();
  app.days = days;
  notify();
  guard(loadAll)();
}

async function afterAuth(readAuthorized: HealthDataType[]) {
  app.allowed = new Set(readAuthorized);
  app.ready = app.allowed.size > 0;
  app.checked = true;
  notify();
  launch.ready();
  if (!app.ready) {
    setStatus('Not connected yet', 'idle');
    return false;
  }
  await loadAll();
  return true;
}

export async function connect() {
  const status = await Health.requestAuthorization({ read: READ_TYPES, write: [] });
  if (!(await afterAuth(status.readAuthorized))) toast('Nothing was allowed. Tap Connect and allow the data you want.');
  else if (status.readAuthorized.length < READ_TYPES.length) toast('Some data is still off. Tap Open Health Connect to switch it on.');
}

export const guard = (fn: () => Promise<unknown>) => () => {
  fn().catch((e) => { setStatus(`Error: ${errText(e)}`, 'err'); });
};

/** Back from Health Connect settings, or the app was left open a while: pick up new permissions and stale data. */
async function recheckAccess() {
  const status = await Health.checkAuthorization({ read: READ_TYPES, write: [] });
  if (status.readAuthorized.length !== app.allowed.size) await afterAuth(status.readAuthorized);
  else if (Date.now() - lastLoadedAt > 5 * 60_000) await loadAll();
}

/** Edge to edge: if the web view reports no top inset, keep clear of the status bar anyway. */
function probeSafeArea() {
  if (!NATIVE) return;
  const probe = el('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding-top:max(env(safe-area-inset-top,0px),var(--safe-area-inset-top,0px))';
  document.body.append(probe);
  if (parseFloat(getComputedStyle(probe).paddingTop) < 1) document.documentElement.style.setProperty('--safe-top-fallback', '34px');
  probe.remove();
}

let started = false;

/** Called once, after the first React render. The wiring lasts as long as the page does, so there is nothing to undo
 *  (and React's StrictMode, which mounts effects twice in development, must not run it twice). */
export function start(l: Launch) {
  if (started) return;
  started = true;
  launch = l;
  probeSafeArea();

  // A place was named or a meal added: redraw Home and More. Location fixes can arrive often, so coalesce.
  let redrawQueued = false;
  const onRefresh = () => {
    if (redrawQueued) return;
    redrawQueued = true;
    requestAnimationFrame(() => {
      redrawQueued = false;
      if (app.exportData && app.data) app.exportData = makeExport(app.data);
      if (!bodyFullOpen()) notify('refresh');
    });
  };
  document.addEventListener(REFRESH_EVENT, onRefresh);

  const quiet = () => { /* not available outside the app */ };
  App.addListener('appStateChange', ({ isActive }) => { if (isActive && app.data) guard(recheckAccess)(); }).catch(quiet);
  // The back button closes sheets, then goes to Today, then leaves.
  App.addListener('backButton', () => {
    if (launch.active) return; // the launch overlay is not a sheet to close
    const open = document.querySelector<HTMLDialogElement>('dialog[open]');
    if (open) open.close();
    else if (app.tab !== 'today') setTab('today');
    else void App.exitApp();
  }).catch(quiet);

  initFood();
  initPlaces();
  initRecords();
  void initReminders();
  void init().catch((e) => setStatus(`Error: ${errText(e)}`, 'err')).finally(() => launch.ready());
}

async function init() {
  const availability = await Health.isAvailable();
  if (!availability.available) {
    app.unavailable = availability.reason ?? 'Health Connect is not available on this device.';
    notify();
    setStatus('Health Connect unavailable', 'err');
    launch.ready();
    return;
  }
  // If permission was already granted on an earlier run, load straight away.
  const status = await Health.checkAuthorization({ read: READ_TYPES, write: [] });
  await afterAuth(status.readAuthorized);
}
