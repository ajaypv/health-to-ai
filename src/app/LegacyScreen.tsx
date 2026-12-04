import { useLayoutEffect, useRef } from 'react';
import { app } from '../core/store';
import { useDataVersion, useRefreshVersion } from './hooks';

/**
 * Hosts a screen that is still written the old way (a function that returns DOM nodes). It redraws when new health data
 * arrives, and, for Home and More, when a place or meal changes. As each screen is rewritten in React this wrapper goes away.
 */
export function LegacyScreen({ id, render, hidden, onRefresh = false }: {
  id: string;
  render: () => Node[];
  hidden: boolean;
  onRefresh?: boolean;
}) {
  const host = useRef<HTMLElement>(null);
  const data = useDataVersion();
  const refresh = useRefreshVersion();
  const animated = useRef(false);

  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const nodes = render();
    el.replaceChildren(...nodes);
    // The first time real data is drawn, the cards rise in one after another.
    if (app.data && !animated.current) {
      animated.current = true;
      nodes.forEach((n, i) => { if (n instanceof HTMLElement) n.style.setProperty('--i', String(i)); });
      el.classList.remove('rise');
      void el.offsetWidth;
      el.classList.add('rise');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `render` reads `app`, and the two counters say when that changed
  }, [data, onRefresh ? refresh : 0]);

  return <section ref={host} data-screen={id} hidden={hidden} className="screen" />;
}

/** One old-style element (a chip, a button) placed inside a React layout. */
export function LegacyNode({ make, onRefresh = false }: { make: () => Node; onRefresh?: boolean }) {
  const host = useRef<HTMLSpanElement>(null);
  const refresh = useRefreshVersion();
  useLayoutEffect(() => {
    host.current?.replaceChildren(make());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onRefresh ? refresh : 0]);
  return <span ref={host} className="contents" />;
}
