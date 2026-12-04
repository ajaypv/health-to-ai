/** Small building blocks for ported components. Tailwind's reset is not loaded yet, so each one sets what a bare element lacks. */
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { haptics } from '../core/haptics';

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');
export { cx };

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { tap?: 'tap' | 'select' | false };

/** A button with the reset and the press feedback every button in the app shares. */
export function Button({ className, tap = 'tap', onClick, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cx('btn', className)}
      onClick={(e) => { if (tap) haptics[tap](); onClick?.(e); }}
      {...rest}
    />
  );
}

/** A round 44px icon button. `label` is the accessible name. */
export function IconButton({ label, className, children, ...rest }: ButtonProps & { label: string; children: ReactNode }) {
  return (
    <Button aria-label={label} title={label} className={cx('grid size-11 place-items-center rounded-full bg-surface text-ink shadow-card', className)} {...rest}>
      {children}
    </Button>
  );
}

/** Segmented choice: one pressed button at a time. */
export function Segmented<T extends string | number>({ options, value, onChange, label, role }: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  role?: string;
}) {
  return (
    <div role="group" aria-label={label} data-role={role} className="flex gap-1 rounded-md bg-surface-2 p-1">
      {options.map((o) => (
        <Button
          key={o.value}
          tap="select"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className="min-h-10 flex-1 rounded-[6px] text-[0.9rem] font-bold text-muted aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-[0_0_0_1px_var(--line)]"
        >
          {o.label}
        </Button>
      ))}
    </div>
  );
}
