import { ChevronDown } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/utils';

export type SelectOption = { value: string; label: string };

type SelectProps = Omit<ComponentProps<'select'>, 'size'> & {
  options: readonly SelectOption[];
};

// A native select, styled as the period pill: rounded, the theme border, the same
// height, and one chevron drawn here (the browser's own arrow is hidden). Keyboard
// and screen readers work as on any select; the caller names it with `aria-label`.
// `className` sets the width of the box around the select, so a fixed width holds
// whatever the longest option is.
export const Select = ({ options, className, ...props }: SelectProps) => (
  <div className={cn('relative inline-flex min-w-0 max-w-full', className)}>
    <select
      className={cn(
        'h-control-sm min-h-control-sm w-full min-w-0 appearance-none overflow-hidden rounded-full border border-border bg-surface pr-9 pl-md text-sm font-semibold text-ellipsis whitespace-nowrap text-foreground shadow-xs transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:text-muted-foreground disabled:opacity-60',
      )}
      {...props}
    >
      {options.map(option => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
    <ChevronDown
      aria-hidden
      className="pointer-events-none absolute top-1/2 right-md size-4 -translate-y-1/2 text-muted-foreground"
    />
  </div>
);
