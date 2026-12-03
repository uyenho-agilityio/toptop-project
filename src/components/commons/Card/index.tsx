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
};

// A surface with the theme's border, radius and shadow.
export const Card = ({ size = 'md', className, ...props }: CardProps) => (
  <section
    className={cn(
      'rounded-xl border border-border bg-surface text-foreground shadow-sm',
      sizeClasses[size],
      className,
    )}
    {...props}
  />
);
