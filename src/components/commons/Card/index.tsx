import type { ComponentProps } from 'react';
import type { Size } from '@/types';
import { cn } from '@/utils';

type CardSize = Extract<Size, 'sm' | 'md' | 'lg'>;

const sizeClasses: Record<CardSize, string> = {
  sm: 'p-lg',
  md: 'p-xl',
  lg: 'p-2xl',
};

type CardProps = ComponentProps<'section'> & {
  /** The padding, md by default. */
  size?: CardSize;
  /**
   * Temporary: a centered message on its own, such as the no-access notice.
   * Kept until the features that use it lay out their own content.
   */
  variant?: 'notice';
};

// A surface with the theme's border, radius and shadow.
export const Card = ({
  size = 'md',
  variant,
  className,
  ...props
}: CardProps) => (
  <section
    className={cn(
      'rounded-xl border border-border bg-surface text-foreground shadow-sm',
      sizeClasses[variant === 'notice' ? 'lg' : size],
      variant === 'notice' &&
        'flex w-full max-w-md flex-col items-center gap-lg text-center',
      className,
    )}
    {...props}
  />
);
