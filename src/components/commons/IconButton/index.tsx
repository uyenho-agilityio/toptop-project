import type { ComponentProps, ReactNode } from 'react';
import { buttonVariants } from '@/components/ui';
import { cn } from '@/utils';

type Variant = 'primary' | 'outline' | 'ghost';
type Size = 'sm' | 'md' | 'lg';

// The shadcn/ui names behind each variant.
const baseVariant = {
  primary: 'default',
  outline: 'outline',
  ghost: 'ghost',
} as const;

// A square button and the icon inside it, for each size.
const sizeClass: Record<Size, string> = {
  sm: 'size-8 [&_svg]:size-4',
  md: 'size-10 [&_svg]:size-5',
  lg: 'size-14 [&_svg]:size-6',
};

type IconButtonProps = Omit<ComponentProps<'button'>, 'type' | 'children'> & {
  /** The icon, passed in by the caller. */
  icon: ReactNode;
  /** The accessible name, already translated; screen readers read it. */
  label: string;
  variant?: Variant;
  size?: Size;
};

// A round button with only an icon. The look is chosen by `variant` and `size`;
// what a click does comes from the caller. It has no position: the caller places
// it (for example fixed in a corner).
export const IconButton = ({
  icon,
  label,
  variant = 'primary',
  size = 'md',
  disabled,
  className,
  ...props
}: IconButtonProps) => (
  <button
    type="button"
    aria-label={label}
    disabled={disabled}
    className={cn(
      buttonVariants({ variant: baseVariant[variant] }),
      'rounded-full p-0',
      sizeClass[size],
      className,
    )}
    {...props}
  >
    {icon}
  </button>
);
