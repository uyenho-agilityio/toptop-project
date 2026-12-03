import type { ComponentProps, ReactNode } from 'react';
import { buttonVariants } from '@/components/ui';
import type { ControlSize, Fill, Variant } from '@/types';
import { cn } from '@/utils';

// A square as high as a control of the same size, and the icon inside it.
const sizeClasses: Record<ControlSize, string> = {
  xs: 'size-control-xs [&_svg]:size-icon-xs',
  sm: 'size-control-sm [&_svg]:size-icon-sm',
  md: 'size-control-md [&_svg]:size-icon-md',
  lg: 'size-control-lg [&_svg]:size-icon-lg',
  xl: 'size-control-xl [&_svg]:size-icon-lg',
};

type IconButtonProps = Omit<ComponentProps<'button'>, 'type' | 'children'> & {
  /** The icon, passed in by the caller. */
  icon: ReactNode;
  /** The accessible name, already translated; screen readers read it. */
  label: string;
  /** The color, primary by default. */
  variant?: Variant;
  /** How the color is painted, solid by default. */
  fill?: Fill;
  size?: ControlSize;
};

// A round button with only an icon. The look is chosen by `variant`, `fill`
// and `size`; what a click does comes from the caller. It has no position:
// the caller places it (for example fixed in a corner).
export const IconButton = ({
  icon,
  label,
  variant = 'primary',
  fill = 'solid',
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
      buttonVariants({ variant, fill, size }),
      'rounded-full p-0',
      sizeClasses[size],
      className,
    )}
    {...props}
  >
    {icon}
  </button>
);
