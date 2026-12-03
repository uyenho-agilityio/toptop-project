import * as React from 'react';
import type { ControlSize, Fill, Variant } from '@/types';
import { cn, variantClasses } from '@/utils';

// Height, padding, gap, text and icon size of each control size.
const sizeClasses: Record<ControlSize, string> = {
  xs: 'h-control-xs gap-xs px-sm text-xs [&_svg]:size-icon-xs',
  sm: 'h-control-sm gap-xs px-md text-sm [&_svg]:size-icon-sm',
  md: 'h-control-md gap-sm px-lg text-sm [&_svg]:size-icon-sm',
  lg: 'h-control-lg gap-sm px-xl text-md [&_svg]:size-icon-md',
  xl: 'h-control-xl gap-md px-2xl text-md [&_svg]:size-icon-md',
};

type ButtonStyle = { variant?: Variant; fill?: Fill; size?: ControlSize };

const buttonVariants = ({
  variant = 'primary',
  fill = 'solid',
  size = 'md',
}: ButtonStyle = {}) =>
  cn(
    'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-md font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0',
    variantClasses(variant, fill),
    sizeClasses[size],
  );

type ButtonProps = React.ComponentProps<'button'> & ButtonStyle;

const Button = ({ className, variant, fill, size, ...props }: ButtonProps) => (
  <button
    className={cn(buttonVariants({ variant, fill, size }), className)}
    {...props}
  />
);

export { Button, buttonVariants };
