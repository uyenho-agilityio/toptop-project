import type { ComponentProps } from 'react';
import type { Size, Variant } from '@/types';
import { cn, variantTextClass } from '@/utils';

type Level = 1 | 2 | 3 | 4 | 5 | 6;
type HeadingSize = Extract<Size, 'sm' | 'md' | 'lg' | 'xl'>;

const sizeClasses: Record<HeadingSize, string> = {
  sm: 'text-md',
  md: 'text-lg',
  lg: 'text-xl tracking-tight',
  xl: 'text-2xl tracking-tight',
};

// The size each level gets when none is chosen.
const sizeForLevel: Record<Level, HeadingSize> = {
  1: 'xl',
  2: 'lg',
  3: 'md',
  4: 'sm',
  5: 'sm',
  6: 'sm',
};

type HeadingProps = ComponentProps<'h1'> & {
  /** The heading level: renders `h1` to `h6`. */
  level: Level;
  /** The visual size, when it should differ from the level's default. */
  size?: HeadingSize;
  /** A color for the heading; the foreground color when none is given. */
  variant?: Variant;
};

export const Heading = ({
  level,
  size,
  variant,
  className,
  ...props
}: HeadingProps) => {
  const Tag = `h${level}` as const;
  return (
    <Tag
      className={cn(
        'font-semibold',
        sizeClasses[size ?? sizeForLevel[level]],
        variant ? variantTextClass(variant) : 'text-foreground',
        className,
      )}
      {...props}
    />
  );
};
