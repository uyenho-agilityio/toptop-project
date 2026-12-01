import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/utils';

const cardVariants = cva(
  'rounded-card border border-border bg-surface text-foreground shadow-card',
  {
    variants: {
      variant: {
        default: 'p-6',
        // A centered message on its own, such as the no-access notice.
        notice:
          'flex w-full max-w-md flex-col items-center gap-4 p-8 text-center',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

type CardProps = ComponentProps<'section'> & VariantProps<typeof cardVariants>;

// A surface with the theme's border, radius and shadow.
export const Card = ({ variant, className, ...props }: CardProps) => (
  <section className={cn(cardVariants({ variant }), className)} {...props} />
);
