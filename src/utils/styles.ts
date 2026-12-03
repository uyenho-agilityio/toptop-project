import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';
import { SIZES } from '@/constants';
import type { Fill, Variant } from '@/types';

// The named steps of the theme (src/themes/tokens.css), so that tailwind-merge
// knows p-md, text-md or h-control-md and lets the last one win.
const CONTROLS = ['xs', 'sm', 'md', 'lg', 'xl'].map(step => `control-${step}`);
const ICONS = SIZES.map(step => `icon-${step}`);

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      spacing: [...SIZES, ...CONTROLS, ...ICONS],
      radius: [...SIZES],
      text: [...SIZES],
      shadow: ['xs', 'sm', 'md', 'lg'],
    },
  },
});

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

// Every variant x fill, written out in full so that Tailwind finds each class.
// Hover only applies to enabled controls (`enabled:` matches buttons and
// inputs), so a badge or an alert with the same colors never reacts to it.
const VARIANT_CLASSES: Record<Variant, Record<Fill, string>> = {
  primary: {
    solid:
      'border border-transparent bg-primary text-primary-foreground enabled:hover:bg-primary/85',
    soft: 'border border-transparent bg-primary-soft text-primary-text enabled:hover:bg-primary/25',
    outline:
      'border border-primary bg-transparent text-primary-text enabled:hover:bg-primary-soft',
    ghost:
      'border border-transparent bg-transparent text-primary-text enabled:hover:bg-primary-soft',
  },
  secondary: {
    solid:
      'border border-transparent bg-secondary text-secondary-foreground enabled:hover:bg-secondary/85',
    soft: 'border border-transparent bg-secondary-soft text-secondary-text enabled:hover:bg-secondary/25',
    outline:
      'border border-secondary bg-transparent text-secondary-text enabled:hover:bg-secondary-soft',
    ghost:
      'border border-transparent bg-transparent text-secondary-text enabled:hover:bg-secondary-soft',
  },
  success: {
    solid:
      'border border-transparent bg-success text-success-foreground enabled:hover:bg-success/85',
    soft: 'border border-transparent bg-success-soft text-success-text enabled:hover:bg-success/25',
    outline:
      'border border-success bg-transparent text-success-text enabled:hover:bg-success-soft',
    ghost:
      'border border-transparent bg-transparent text-success-text enabled:hover:bg-success-soft',
  },
  warning: {
    solid:
      'border border-transparent bg-warning text-warning-foreground enabled:hover:bg-warning/85',
    soft: 'border border-transparent bg-warning-soft text-warning-text enabled:hover:bg-warning/25',
    outline:
      'border border-warning bg-transparent text-warning-text enabled:hover:bg-warning-soft',
    ghost:
      'border border-transparent bg-transparent text-warning-text enabled:hover:bg-warning-soft',
  },
  error: {
    solid:
      'border border-transparent bg-error text-error-foreground enabled:hover:bg-error/85',
    soft: 'border border-transparent bg-error-soft text-error-text enabled:hover:bg-error/25',
    outline:
      'border border-error bg-transparent text-error-text enabled:hover:bg-error-soft',
    ghost:
      'border border-transparent bg-transparent text-error-text enabled:hover:bg-error-soft',
  },
  info: {
    solid:
      'border border-transparent bg-info text-info-foreground enabled:hover:bg-info/85',
    soft: 'border border-transparent bg-info-soft text-info-text enabled:hover:bg-info/25',
    outline:
      'border border-info bg-transparent text-info-text enabled:hover:bg-info-soft',
    ghost:
      'border border-transparent bg-transparent text-info-text enabled:hover:bg-info-soft',
  },
};

/** The color classes of a commons component for its `variant` and `fill`. */
export const variantClasses = (variant: Variant, fill: Fill) =>
  VARIANT_CLASSES[variant][fill];

// The text shade of each variant, for text that has no fill (Heading, Text).
const VARIANT_TEXT: Record<Variant, string> = {
  primary: 'text-primary-text',
  secondary: 'text-secondary-text',
  success: 'text-success-text',
  warning: 'text-warning-text',
  error: 'text-error-text',
  info: 'text-info-text',
};

/** The text color class of a `variant`, without fill, border or hover. */
export const variantTextClass = (variant: Variant) => VARIANT_TEXT[variant];
