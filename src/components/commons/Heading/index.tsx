import { cva } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/utils';

type Level = 1 | 2 | 3 | 4 | 5 | 6;
type Size = 'sm' | 'md' | 'lg' | 'xl';

const headingVariants = cva('font-semibold text-foreground', {
  variants: {
    size: {
      sm: 'text-base',
      md: 'text-lg',
      lg: 'text-xl',
      xl: 'text-2xl',
    },
  },
});

// The size each level gets when none is chosen.
const sizeForLevel: Record<Level, Size> = {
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
  size?: Size;
};

export const Heading = ({ level, size, className, ...props }: HeadingProps) => {
  const Tag = `h${level}` as const;
  return (
    <Tag
      className={cn(
        headingVariants({ size: size ?? sizeForLevel[level] }),
        className,
      )}
      {...props}
    />
  );
};
