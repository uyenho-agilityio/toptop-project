import { LoaderCircle } from 'lucide-react';
import type { Size, Variant } from '@/types';
import { cn, variantTextClass } from '@/utils';

type IndicatorSize = Extract<Size, 'xs' | 'sm' | 'md' | 'lg' | 'xl'>;

const sizeClasses: Record<IndicatorSize, string> = {
  xs: 'size-icon-xs',
  sm: 'size-icon-sm',
  md: 'size-icon-md',
  lg: 'size-icon-lg',
  xl: 'size-icon-xl',
};

type LoadingIndicatorProps = {
  /** What is loading, already translated; read by screen readers. */
  label: string;
  size?: IndicatorSize;
  /** A color for the spinner; the surrounding text color when none is given. */
  variant?: Variant;
  className?: string;
};

// A spinner that screen readers announce as a status.
export const LoadingIndicator = ({
  label,
  size = 'md',
  variant,
  className,
}: LoadingIndicatorProps) => (
  <span
    role="status"
    aria-label={label}
    className={cn('inline-flex', className)}
  >
    <LoaderCircle
      className={cn(
        'animate-spin',
        sizeClasses[size],
        variant ? variantTextClass(variant) : 'text-current',
      )}
      aria-hidden
    />
  </span>
);
