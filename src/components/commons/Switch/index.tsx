import type { ComponentProps } from 'react';
import { cn } from '@/utils';

type SwitchProps = Omit<
  ComponentProps<'button'>,
  'type' | 'role' | 'aria-checked'
> & {
  /** Whether the switch is on. */
  isChecked: boolean;
};

// An on/off switch. It only shows the state and reports presses; the caller decides
// what a press changes, and puts the visible label beside it.
export const Switch = ({
  isChecked,
  className,
  disabled,
  ...props
}: SwitchProps) => (
  <button
    type="button"
    role="switch"
    aria-checked={isChecked}
    disabled={disabled}
    className={cn(
      'focus-visible:ring-ring relative inline-flex h-xl w-control-md shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
      isChecked ? 'bg-primary' : 'bg-input',
      className,
    )}
    {...props}
  >
    <span
      aria-hidden
      className={cn(
        'bg-background absolute top-2xs left-2xs size-icon-md rounded-full shadow-xs transition-transform',
        isChecked && 'translate-x-lg',
      )}
    />
  </button>
);
