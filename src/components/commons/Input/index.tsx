import type { ComponentProps } from 'react';
import type { Size } from '@/types';
import { cn } from '@/utils';

type InputSize = Extract<Size, 'sm' | 'md' | 'lg'>;

const sizeClasses: Record<InputSize, string> = {
  sm: 'h-control-sm px-sm text-sm',
  md: 'h-control-md px-md text-sm',
  lg: 'h-control-lg px-lg text-md',
};

type InputProps = Omit<ComponentProps<'input'>, 'size'> & {
  /** The height, md by default, matching a button of the same size. */
  size?: InputSize;
};

// A text field. It is named by a `label` the caller links with `id`, and shows
// the error border when the caller sets `aria-invalid`.
export const Input = ({ size = 'md', className, ...props }: InputProps) => (
  <input
    className={cn(
      'w-full min-w-0 rounded-md border border-border bg-background text-foreground transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-error',
      sizeClasses[size],
      className,
    )}
    {...props}
  />
);
