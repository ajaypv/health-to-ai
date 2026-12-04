import { useRef } from 'react';
import { dismissToast, toastStore } from '../core/ui';
import type { ToastState } from '../core/ui';
import { useStore } from './hooks';
import { Button, cx } from './ui';

/** The message stays mounted so it can fade out; it keeps showing the last text while it does. */
export function Toast() {
  const now = useStore(toastStore);
  const last = useRef<ToastState | null>(null);
  if (now) last.current = now;
  const t = last.current;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cx(
        'fixed bottom-[calc(var(--tabbar)+var(--safe-bottom)+14px)] left-1/2 z-40 flex max-w-[90vw] -translate-x-1/2 items-center gap-3 rounded-md bg-ink px-[18px] py-3 text-center text-[0.88rem] font-bold text-bg transition-[opacity,translate] duration-300 ease-out',
        now ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-5 opacity-0',
      )}
    >
      <span>{t?.message}</span>
      {t?.action ? (
        <Button
          onClick={() => { dismissToast(); t.action?.run(); }}
          className="font-extrabold underline underline-offset-2"
        >
          {t.action.label}
        </Button>
      ) : null}
    </div>
  );
}
