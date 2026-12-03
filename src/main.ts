import { App } from '@capacitor/app';
import type { HealthDataType } from '@capgo/capacitor-health';
import { haptics } from './core/haptics';
import { app } from './core/store';
import type { TabId } from './core/store';
import { ACCESS_EVENT, REFRESH_EVENT, setStatus, toast } from './core/ui';
import { $, DEMO, NATIVE, el, errText, show } from './core/util';
import { Health, READ_TYPES, fetchAll } from './data/health';
import { loadWalking } from './data/walking';
import { loadWeek } from './data/week';
import { renderActivity } from './screens/activity';
import { renderAI } from './screens/aiScreen';
import { initFood } from './screens/foodView';
import { renderHeart } from './screens/heart';
import { renderMore } from './screens/more';
import { bodyFullOpen } from './screens/homeHero';
import { initPlaces } from './screens/placesView';
import { initRecords } from './screens/recordsView';
import { initReminders } from './core/reminders';
import { renderSleep } from './screens/sleep';
import { renderToday } from './screens/today';
import { openAdd } from './sheets/addSheet';
import { streakChip } from './screens/homePager';
import { makeChatButton } from './sheets/chatSheet';
import { makeExport, openCopySheet } from './sheets/copySheet';
import { svg } from './ui/icons';
import { createLaunchSplash } from './ui/launchSplash';
import type { IconName } from './ui/icons';

const TABS: { id: TabId; label: string; icon: IconName }[] = [
  { id: 'today', label: 'Today', icon: 'home' },
  { id: 'heart', label: 'Heart', icon: 'pulse' },
  { id: 'sleep', label: 'Sleep', icon: 'moon' },
  { id: 'activity', label: 'Activity', icon: 'activity' },
  { id: 'ai', label: 'AI', icon: 'sparkles' },
  { id: 'more', label: 'More', icon: 'more' },
];

// Two bars with two jobs, as in Samsung Health. The pill at the top (icons only) moves between the body's sections. The bar at the bottom
// (with labels) moves between the app's own places: Home, the AI page and More. The pill only shows while a section is open.
const SECTIONS: TabId[] = ['today', 'heart', 'sleep', 'activity'];
const TOP = SECTIONS.map((id) => TABS.find((t) => t.id === id)!);
const BOTTOM: { id: TabId; label: string; icon: IconName }[] = [
  { id: 'today', label: 'Home', icon: 'home' },
  { id: 'ai', label: 'AI', icon: 'sparkles' },
  { id: 'more', label: 'More', icon: 'more' },
];
const inSection = (id: TabId) => SECTIONS.includes(id);

// The launch overlay is already in index.html; it is released once there is something to show (not when all data is in).
// Edge to edge: if the web view reports no top inset, keep clear of the status bar anyway.
if (NATIVE) {
  const probe = el('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding-top:max(env(safe-area-inset-top,0px),var(--safe-area-inset-top,0px))';
  document.body.append(probe);
  if (parseFloat(getComputedStyle(probe).paddingTop) < 1) document.documentElement.style.setProperty('--safe-top-fallback', '34px');
  probe.remove();
}

const splash = createLaunchSplash($<HTMLDialogElement>('launch-splash'));

const screens = Object.fromEntries(TABS.map((t) => [t.id, document.querySelector<HTMLElement>(`[data-screen="${t.id}"]`)!])) as Record<TabId, HTMLElement>;
const tabBar = $('tabs');
const tabBarBottom = $('tabsBottom');
const bars: [HTMLElement, { id: TabId; label: string; icon: IconName }[]][] = [[tabBar, TOP], [tabBarBottom, BOTTOM]];
const chatFab = makeChatButton(openAdd);
const scrollAt: Partial<Record<TabId, number>> = {};
let lastLoadedAt = 0;
let loading = false;

// ---------- tabs ----------
function buildTabs() {
  for (const [bar, items] of bars) {
    bar.style.setProperty('--tabs', String(items.length));
    bar.append(el('i', 'tab-pill'));
    for (const t of items) {
      const b = el('button', 'tab');
      b.dataset.tab = t.id;
      b.append(svg(t.icon), el('span', undefined, t.label));
      b.title = t.label;
      b.setAttribute('aria-label', t.label);
      b.addEventListener('click', () => { if (t.id === app.tab) window.scrollTo({ top: 0, behavior: 'smooth' }); else setTab(t.id); });
      bar.append(b);
    }
  }
}

function paintTabs() {
  const idx = TABS.findIndex((t) => t.id === app.tab);
  document.body.dataset.tab = app.tab;
  for (const [bar, items] of bars) {
    // Home stays lit on the bottom bar while any of the body's sections is open.
    const at = items.findIndex((t) => t.id === app.tab || (items === BOTTOM && t.id === 'today' && inSection(app.tab)));
    bar.style.setProperty('--tab-i', String(Math.max(0, at)));
    for (const b of bar.querySelectorAll<HTMLButtonElement>('.tab')) {
      if (at >= 0 && b.dataset.tab === items[at].id) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    }
  }
  tabBar.classList.toggle('off', !inSection(app.tab));
  for (const t of TABS) screens[t.id].hidden = t.id !== app.tab;
  $('title').textContent = app.tab === 'today' ? 'Health to AI' : TABS[idx].label;
}

function setTab(id: TabId) {
  if (id === app.tab) return;
  scrollAt[app.tab] = window.scrollY;
  const apply = () => {
    app.tab = id;
    paintTabs();
    window.scrollTo(0, scrollAt[id] ?? 0);
  };
  haptics.select();
  apply();
}

// ---------- drawing ----------
const RENDER: Record<Exclude<TabId, 'more'>, (d: NonNullable<typeof app.data>) => Node[]> = {
  today: renderToday, heart: renderHeart, sleep: renderSleep, activity: renderActivity, ai: renderAI,
};

function renderScreen(id: TabId, animate = false) {
  const host = screens[id];
  const d = app.data;
  const nodes = id === 'more' ? renderMore(d) : d ? RENDER[id](d) : [];
  host.replaceChildren(...nodes);
  if (id === 'today') $('streakSlot').replaceChildren(streakChip());
  if (!animate) return;
  nodes.forEach((n, i) => { if (n instanceof HTMLElement) n.style.setProperty('--i', String(i)); });
  host.classList.remove('rise');
  void host.offsetWidth;
  host.classList.add('rise');
}

const renderAll = (animate = false) => { for (const t of TABS) renderScreen(t.id, animate); };

function skeleton(): Node[] {
  const grid = el('div', 'grid');
  grid.append(el('div', 'skel tall'), el('div', 'skel'), el('div', 'skel'), el('div', 'skel'), el('div', 'skel'));
  return [grid];
}

// ---------- loading ----------
async function loadAll() {
  if (loading) return;
  loading = true;
  const first = !app.data;
  setStatus('Syncing…', 'busy');
  if (first) screens[app.tab].replaceChildren(...skeleton());
  else $('content').dataset.busy = 'true';

  try {
    const [d] = await Promise.all([fetchAll(app.allowed, app.days), loadWeek(app.allowed), loadWalking(app.allowed)]);
    app.data = d;
    app.exportData = makeExport(d);
    renderAll(first);
    lastLoadedAt = Date.now();
    show($('copy'), true);
    setStatus(`Updated ${d.now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${DEMO ? ' · demo data' : ''}`, 'ok');
  } finally {
    delete $('content').dataset.busy;
    loading = false;
  }
}

async function afterAuth(readAuthorized: HealthDataType[]) {
  app.allowed = new Set(readAuthorized);
  const ready = app.allowed.size > 0;
  show($('onboard'), !ready);
  show($('rangeWrap'), ready);
  show($('refresh'), ready);
  show(tabBar, ready);
  show(tabBarBottom, ready);
  show(chatFab, ready);
  show($('content'), ready);
  splash.ready();
  if (!ready) {
    setStatus('Not connected yet', 'idle');
    return false;
  }
  await loadAll();
  return true;
}

async function connect() {
  const status = await Health.requestAuthorization({ read: READ_TYPES, write: [] });
  if (!(await afterAuth(status.readAuthorized))) toast('Nothing was allowed. Tap Connect and allow the data you want.');
  else if (status.readAuthorized.length < READ_TYPES.length) toast('Some data is still off. Tap Open Health Connect to switch it on.');
}

const guard = (fn: () => Promise<unknown>) => () => {
  fn().catch((e) => { setStatus(`Error: ${errText(e)}`, 'err'); });
};

// ---------- wiring ----------
$('connect').addEventListener('click', () => { haptics.tap(); guard(connect)(); });
$('refresh').addEventListener('click', () => { haptics.tap(); guard(loadAll)(); });
$('copy').addEventListener('click', () => { haptics.tap(); openCopySheet(); });
$('range').addEventListener('click', (ev) => {
  const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-days]');
  if (!btn || Number(btn.dataset.days) === app.days) return;
  haptics.select();
  app.days = Number(btn.dataset.days);
  for (const b of $('range').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b === btn));
  guard(loadAll)();
});

// Cards that point at another tab.
const follow = (ev: Event) => {
  const go = (ev.target as HTMLElement).closest<HTMLElement>('[data-go]');
  if (go) setTab(go.dataset.go as TabId);
};
$('content').addEventListener('click', follow);
$('content').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') follow(ev); });

// A place was named or a meal added: redraw the screens that show them. Location fixes can arrive often, so coalesce.
let redrawQueued = false;
document.addEventListener(REFRESH_EVENT, () => {
  if (redrawQueued) return;
  redrawQueued = true;
  requestAnimationFrame(() => {
    redrawQueued = false;
    if (app.exportData && app.data) app.exportData = makeExport(app.data);
    if (!bodyFullOpen()) renderScreen('today');
    renderScreen('more');
  });
});

// Coming back to the app after a while: refresh. The back button closes sheets, then goes to Today, then leaves.
document.addEventListener(ACCESS_EVENT, guard(connect));

// Back from Health Connect settings: pick up any permission the user just switched on.
async function recheckAccess() {
  const status = await Health.checkAuthorization({ read: READ_TYPES, write: [] });
  if (status.readAuthorized.length !== app.allowed.size) await afterAuth(status.readAuthorized);
  else if (Date.now() - lastLoadedAt > 5 * 60_000) await loadAll();
}
App.addListener('appStateChange', ({ isActive }) => {
  if (isActive && app.data) guard(recheckAccess)();
}).catch(() => { /* not available */ });
App.addListener('backButton', () => {
  if (splash.active) return; // the launch overlay is not a sheet to close
  const open = document.querySelector<HTMLDialogElement>('dialog[open]');
  if (open) open.close();
  else if (app.tab !== 'today') setTab('today');
  else void App.exitApp();
}).catch(() => { /* not available */ });

async function init() {
  $('date').textContent = new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  buildTabs();
  paintTabs();
  initFood();
  initPlaces();
  initRecords();
  void initReminders();
  const availability = await Health.isAvailable();
  if (!availability.available) {
    const note = $('unavailable');
    note.textContent = availability.reason ?? 'Health Connect is not available on this device.';
    show(note, true);
    setStatus('Health Connect unavailable', 'err');
    splash.ready();
    return;
  }
  // If permission was already granted on an earlier run, load straight away.
  const status = await Health.checkAuthorization({ read: READ_TYPES, write: [] });
  await afterAuth(status.readAuthorized);
}

void init().catch((e) => setStatus(`Error: ${errText(e)}`, 'err')).finally(() => splash.ready());
