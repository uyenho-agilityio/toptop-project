import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/utils';

const textVariants = cva('', {
  variants: {
    size: { sm: 'text-sm', md: 'text-base' },
    variant: {
      default: 'text-foreground',
      muted: 'text-muted-foreground',
    },
  },
  defaultVariants: { size: 'md', variant: 'default' },
});

type TextProps = ComponentProps<'p'> &
  VariantProps<typeof textVariants> & {
    /** `p` for a paragraph (default), `span` for inline text. */
    as?: 'p' | 'span';
  };

export const Text = ({
  as: Tag = 'p',
  size,
  variant,
  className,
  ...props
}: TextProps) => (
  <Tag className={cn(textVariants({ size, variant }), className)} {...props} />
);
