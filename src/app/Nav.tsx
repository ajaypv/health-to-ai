import { Activity, Ellipsis, House, HeartPulse, Moon, Plus, Sparkles } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { app } from '../core/store';
import type { TabId } from '../core/store';
import { useShell } from './hooks';
import { SECTIONS, inSection, setTab } from './tabs';
import { Button, cx } from './ui';

interface Item { id: TabId; label: string; Icon: LucideIcon }

// Two bars with two jobs, as in Samsung Health. The pill under the title (icons only) moves between the body's sections.
// The bar at the bottom (with labels) moves between the app's own places: Home, the AI page and More.
const SECTION_ITEMS: Item[] = [
  { id: 'today', label: 'Today', Icon: House },
  { id: 'heart', label: 'Heart', Icon: HeartPulse },
  { id: 'sleep', label: 'Sleep', Icon: Moon },
  { id: 'activity', label: 'Activity', Icon: Activity },
];
const BOTTOM_ITEMS: Item[] = [
  { id: 'today', label: 'Home', Icon: House },
  { id: 'ai', label: 'AI', Icon: Sparkles },
  { id: 'more', label: 'More', Icon: Ellipsis },
];

export const titleOf = (id: TabId) => (id === 'today' ? 'Health to AI' : SECTION_ITEMS.find((t) => t.id === id)?.label ?? BOTTOM_ITEMS.find((t) => t.id === id)?.label ?? '');

function Bar({ items, current, labels, className, ariaLabel }: {
  items: Item[];
  current: number;
  labels: boolean;
  className: string;
  ariaLabel: string;
}) {
  const n = items.length;
  return (
    <nav
      aria-label={ariaLabel}
      className={cx('grid rounded-full bg-surface p-[5px] shadow-[0_4px_18px_rgba(21,21,28,0.1),0_0_0_1px_var(--line)]', className)}
      style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}
    >
      {/* the highlight slides to the current item */}
      <i
        aria-hidden="true"
        className={cx('pointer-events-none absolute top-[5px] left-[5px] h-[calc(100%-10px)] bg-ink/10 transition-transform duration-[400ms] ease-out', labels ? 'rounded-[24px]' : 'rounded-full')}
        style={{ width: `calc((100% - 10px) / ${n})`, transform: `translateX(${Math.max(0, current) * 100}%)`, opacity: current < 0 ? 0 : 1 }}
      />
      {items.map(({ id, label, Icon }, i) => (
        <Button
          key={id}
          tap={false}
          title={label}
          aria-label={label}
          aria-current={i === current ? 'page' : undefined}
          onClick={() => { if (id === app.tab) window.scrollTo({ top: 0, behavior: 'smooth' }); else setTab(id); }}
          className={cx('relative grid place-items-center text-muted aria-[current=page]:text-ink', labels ? 'min-h-[54px] content-center gap-0.5' : 'min-h-[46px]')}
        >
          <Icon aria-hidden="true" className={cx(labels ? 'size-[22px]' : 'size-6', 'transition-transform duration-300 ease-out')} strokeWidth={i === current ? 2.5 : 2} />
          {labels ? <span className="text-[0.66rem] font-bold">{label}</span> : null}
        </Button>
      ))}
    </nav>
  );
}

/** The icon pill under the title. Only shown while one of the body's sections is open. */
export function SectionNav() {
  useShell();
  if (!inSection(app.tab)) return null;
  const current = SECTIONS.indexOf(app.tab);
  return <Bar items={SECTION_ITEMS} current={current} labels={false} ariaLabel="Sections" className="sticky top-[calc(var(--safe-top)+4px)] z-20 mt-2.5 mb-3.5" />;
}

/** The floating bar at the bottom. Home stays lit while any section of the body is open. */
export function BottomNav() {
  useShell();
  const current = BOTTOM_ITEMS.findIndex((t) => t.id === app.tab || (t.id === 'today' && inSection(app.tab)));
  return (
    <Bar
      items={BOTTOM_ITEMS}
      current={current}
      labels
      ariaLabel="Main"
      className="fixed bottom-[calc(var(--safe-bottom)+12px)] left-3 z-[21] w-[calc(100%-96px)] max-w-[440px] min-[600px]:left-[calc(50%-268px)]"
    />
  );
}

/** The round add button that floats beside the bottom bar. */
export function AddButton({ onAdd }: { onAdd: () => void }) {
  return (
    <Button
      aria-label="Add"
      onClick={onAdd}
      className="fixed right-4 bottom-[calc(var(--safe-bottom)+15px)] z-[22] grid size-[60px] place-items-center rounded-full bg-accent text-on-accent shadow-[0_8px_20px_rgba(21,21,28,0.3)] min-[600px]:right-[calc(50%-264px)]"
    >
      <Plus aria-hidden="true" className="size-6" strokeWidth={2.4} />
    </Button>
  );
}
