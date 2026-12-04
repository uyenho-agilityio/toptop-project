import type { ComponentProps } from 'react';
import { cn } from '@/utils';

export type SelectOption = { value: string; label: string };

type SelectProps = Omit<ComponentProps<'select'>, 'size'> & {
  options: readonly SelectOption[];
};

// A native select styled with the theme tokens, so keyboard and screen readers
// work as they do on any select. The caller names it with `aria-label`.
export const Select = ({ options, className, ...props }: SelectProps) => (
  <select
    className={cn(
      'h-control-sm max-w-full min-w-0 overflow-hidden rounded-md border border-border bg-background px-sm text-sm text-ellipsis whitespace-nowrap text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
      className,
    )}
    {...props}
  >
    {options.map(option => (
      <option key={option.value} value={option.value}>
        {option.label}
      </option>
    ))}
  </select>
);
