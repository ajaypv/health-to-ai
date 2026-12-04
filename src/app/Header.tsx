import { Copy, RefreshCw } from 'lucide-react';
import { app } from '../core/store';
import { statusStore } from '../core/ui';
import { streakChip } from '../screens/homePager';
import { openCopySheet } from '../sheets/copySheet';
import { guard, loadAll } from './controller';
import { useShell, useStore } from './hooks';
import { LegacyNode } from './LegacyScreen';
import { titleOf } from './Nav';
import { Button, IconButton, cx } from './ui';

const DOT: Record<string, string> = {
  ok: 'bg-[#22c55e]',
  err: 'bg-[#ef4444]',
  busy: 'bg-accent animate-pulse',
  idle: 'bg-muted',
};

export function Header() {
  useShell();
  const status = useStore(statusStore);
  const onToday = app.tab === 'today';
  // On Home the status line only appears when something is wrong; elsewhere it says when the data was last read.
  const showStatus = !onToday || status.state === 'err';

  return (
    <header className="flex items-center justify-between gap-3 pt-3.5">
      <div className="min-w-0">
        <h1 className="m-0 text-[1.6rem] leading-[1.1] font-extrabold tracking-[-0.035em]">{titleOf(app.tab)}</h1>
        {showStatus ? (
          <p role="status" className="mt-0.5 flex items-center gap-2 text-[0.72rem] font-semibold text-muted">
            <i className={cx('size-2 flex-none rounded-full', DOT[status.state])} />
            <span>{status.message}</span>
          </p>
        ) : null}
      </div>
      {app.ready ? (
        <div className="flex items-center gap-2">
          {onToday ? <LegacyNode make={streakChip} onRefresh /> : null}
          <IconButton label="Refresh" onClick={guard(loadAll)}>
            <RefreshCw aria-hidden="true" className={cx('size-[22px]', status.state === 'busy' && 'animate-spin')} />
          </IconButton>
          <Button
            data-role="copy"
            aria-label="Copy for AI"
            title="Copy for AI"
            onClick={openCopySheet}
            className="grid size-11 place-items-center rounded-full bg-accent text-on-accent shadow-card"
          >
            <Copy aria-hidden="true" className="size-5" />
          </Button>
        </div>
      ) : null}
    </header>
  );
}
