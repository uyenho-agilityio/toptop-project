import type { ComponentProps } from 'react';
import type { Fill, Size, Variant } from '@/types';
import { cn, variantClasses } from '@/utils';

type BadgeSize = Extract<Size, 'xs' | 'sm' | 'md'>;

const sizeClasses: Record<BadgeSize, string> = {
  xs: 'gap-2xs px-xs py-2xs text-2xs',
  sm: 'gap-xs px-sm py-2xs text-xs',
  md: 'gap-xs px-md py-xs text-sm',
};

type BadgeProps = ComponentProps<'span'> & {
  /** The color, secondary by default. */
  variant?: Variant;
  /** How the color is painted, soft by default. */
  fill?: Fill;
  size?: BadgeSize;
};

// A short label in a pill, such as a role or a status.
export const Badge = ({
  variant = 'secondary',
  fill = 'soft',
  size = 'sm',
  className,
  ...props
}: BadgeProps) => (
  <span
    className={cn(
      'inline-flex items-center rounded-full font-medium whitespace-nowrap',
      variantClasses(variant, fill),
      sizeClasses[size],
      className,
    )}
    {...props}
  />
);
