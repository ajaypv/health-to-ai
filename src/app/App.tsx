import { useEffect } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';
import { app } from '../core/store';
import type { TabId } from '../core/store';
import { renderActivity } from '../screens/activity';
import { renderAI } from '../screens/aiScreen';
import { renderHeart } from '../screens/heart';
import { renderMore } from '../screens/more';
import { renderSleep } from '../screens/sleep';
import { renderToday } from '../screens/today';
import { openAdd } from '../sheets/addSheet';
import { setRange, start } from './controller';
import type { Launch } from './controller';
import { Header } from './Header';
import { useShell } from './hooks';
import { LegacyScreen } from './LegacyScreen';
import { AddButton, BottomNav, SectionNav } from './Nav';
import { Onboarding } from './Onboarding';
import { Toast } from './Toast';
import { setTab } from './tabs';
import { Segmented } from './ui';

const SCREENS: { id: TabId; render: () => Node[]; onRefresh?: boolean }[] = [
  { id: 'today', render: () => (app.data ? renderToday(app.data) : []), onRefresh: true },
  { id: 'heart', render: () => (app.data ? renderHeart(app.data) : []) },
  { id: 'sleep', render: () => (app.data ? renderSleep(app.data) : []) },
  { id: 'activity', render: () => (app.data ? renderActivity(app.data) : []) },
  { id: 'ai', render: () => (app.data ? renderAI(app.data) : []) },
  { id: 'more', render: () => renderMore(app.data), onRefresh: true },
];

const RANGES = [
  { value: 1, label: 'Today' },
  { value: 7, label: '7 days' },
  { value: 30, label: '30 days' },
];

function Skeleton() {
  const block = 'animate-pulse rounded-card bg-surface-2';
  return (
    <div className="grid grid-cols-2 gap-3" aria-hidden="true">
      <div className={`${block} col-span-2 h-40`} />
      {[0, 1, 2, 3].map((i) => <div key={i} className={`${block} h-28`} />)}
    </div>
  );
}

/** Cards can point at another tab with data-go="tab". */
function follow(ev: MouseEvent | KeyboardEvent) {
  if (ev.type === 'keydown' && (ev as KeyboardEvent).key !== 'Enter') return;
  const go = (ev.target as HTMLElement).closest<HTMLElement>('[data-go]');
  if (go) setTab(go.dataset.go as TabId);
}

export default function App({ launch }: { launch: Launch }) {
  useShell();
  useEffect(() => { start(launch); }, [launch]);
  useEffect(() => { document.body.dataset.tab = app.tab; });

  const showRange = app.ready && app.tab !== 'today' && app.tab !== 'more';

  return (
    <>
      <div id="app">
        <Header />
        {app.ready ? <SectionNav /> : null}
        {showRange ? (
          <div className="pb-3">
            <Segmented role="range" label="Time range" options={RANGES} value={app.days} onChange={setRange} />
          </div>
        ) : null}

        {app.checked && !app.ready && !app.unavailable ? <Onboarding /> : null}
        {app.unavailable ? <p role="alert" className="note">{app.unavailable}</p> : null}

        <main id="content" hidden={!app.ready} data-busy={app.busy || undefined} onClick={follow} onKeyDown={follow}>
          {app.ready && !app.data && app.tab !== 'more' ? <Skeleton /> : null}
          {SCREENS.map((s) => (
            <LegacyScreen key={s.id} id={s.id} render={s.render} hidden={s.id !== app.tab} onRefresh={s.onRefresh} />
          ))}
        </main>
      </div>
      {app.ready ? <BottomNav /> : null}
      {app.ready ? <AddButton onAdd={openAdd} /> : null}
      <Toast />
    </>
  );
}
