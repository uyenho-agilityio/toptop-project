import type { ComponentProps } from 'react';
import type { Size, Variant } from '@/types';
import { cn, variantTextClass } from '@/utils';

type TextSize = Extract<Size, 'xs' | 'sm' | 'md'>;

const sizeClasses: Record<TextSize, string> = {
  xs: 'text-xs',
  sm: 'text-sm',
  md: 'text-md',
};

// Plain text adds two tones to the variants: the foreground and muted text.
type TextVariant = 'default' | 'muted' | Variant;

const variantClass = (variant: TextVariant) => {
  if (variant === 'default') return 'text-foreground';
  if (variant === 'muted') return 'text-muted-foreground';
  return variantTextClass(variant);
};

type TextProps = ComponentProps<'p'> & {
  /** `p` for a paragraph (default), `span` for inline text. */
  as?: 'p' | 'span';
  size?: TextSize;
  variant?: TextVariant;
};

export const Text = ({
  as: Tag = 'p',
  size = 'md',
  variant = 'default',
  className,
  ...props
}: TextProps) => (
  <Tag
    className={cn(sizeClasses[size], variantClass(variant), className)}
    {...props}
  />
);
