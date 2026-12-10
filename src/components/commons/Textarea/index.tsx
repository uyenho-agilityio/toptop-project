import type { ComponentProps } from 'react';
import { cn } from '@/utils';

type TextareaProps = ComponentProps<'textarea'>;

// A multi-line text field in the look of Input. It fills the width of its container;
// the caller sets the width there, with `className`. It is named by a `label` the
// caller links with `id`, and shows the error border when `aria-invalid` is set.
export const Textarea = ({ className, ...props }: TextareaProps) => (
  <textarea
    className={cn(
      'w-full min-w-0 rounded-md border border-border bg-background px-md py-sm text-sm text-foreground transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-error',
      className,
    )}
    {...props}
  />
);
