/** Small building blocks for ported components, on React Aria so press, focus and keyboard behave the same everywhere. */
import type { ReactNode } from 'react';
import { Button as AriaButton, ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import type { ButtonProps as AriaButtonProps } from 'react-aria-components';
import { haptics } from '../core/haptics';

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

/** Keyboard focus ring, shown only for keyboard users (React Aria sets data-focus-visible). */
const FOCUS = 'outline-none data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-accent/60';

type ButtonProps = Omit<AriaButtonProps, 'className'> & { className?: string; tap?: 'tap' | 'select' | false };

/** A button with the reset, press feedback and focus ring every button in the app shares. Use `onPress`, not `onClick`. */
export function Button({ className, tap = 'tap', onPress, ...rest }: ButtonProps) {
  return (
    <AriaButton
      className={cx('btn', FOCUS, 'data-[pressed]:scale-95', className)}
      onPress={(e) => { if (tap) haptics[tap](); onPress?.(e); }}
      {...rest}
    />
  );
}

/** A round 44px icon button. `label` is the accessible name. */
export function IconButton({ label, className, children, ...rest }: Omit<ButtonProps, 'children'> & { label: string; children: ReactNode }) {
  return (
    <Button aria-label={label} className={cx('grid size-11 place-items-center rounded-full bg-surface text-ink shadow-card', className)} {...rest}>
      {children}
    </Button>
  );
}

/** Segmented choice: exactly one option selected. */
export function Segmented<T extends string | number>({ options, value, onChange, label, role }: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  role?: string;
}) {
  return (
    <ToggleButtonGroup
      aria-label={label}
      data-role={role}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[String(value)]}
      onSelectionChange={(keys) => {
        const next = options.find((o) => String(o.value) === [...keys][0]);
        if (next) { haptics.select(); onChange(next.value); }
      }}
      className="flex gap-1 rounded-md bg-surface-2 p-1"
    >
      {options.map((o) => (
        <ToggleButton
          key={o.value}
          id={String(o.value)}
          className={cx('btn', FOCUS, 'min-h-10 flex-1 rounded-[6px] text-[0.9rem] font-bold text-muted data-[selected]:bg-surface data-[selected]:text-ink data-[selected]:shadow-[0_0_0_1px_var(--line)]')}
        >
          {o.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
