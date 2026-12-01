import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import { cn } from '@/utils';

const indicatorVariants = cva('animate-spin text-current', {
  variants: {
    size: { sm: 'size-4', md: 'size-6', lg: 'size-10' },
  },
  defaultVariants: { size: 'md' },
});

type LoadingIndicatorProps = VariantProps<typeof indicatorVariants> & {
  /** What is loading, already translated; read by screen readers. */
  label: string;
  className?: string;
};

// A spinner that screen readers announce as a status.
export const LoadingIndicator = ({
  label,
  size,
  className,
}: LoadingIndicatorProps) => (
  <span
    role="status"
    aria-label={label}
    className={cn('inline-flex', className)}
  >
    <LoaderCircle className={indicatorVariants({ size })} aria-hidden />
  </span>
);
