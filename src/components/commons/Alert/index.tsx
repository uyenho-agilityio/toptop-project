import type { ComponentProps, ReactNode } from 'react';
import type { Fill, Size, Variant } from '@/types';
import { cn, variantClasses } from '@/utils';

type AlertSize = Extract<Size, 'sm' | 'md'>;

const sizeClasses: Record<AlertSize, string> = {
  sm: 'gap-xs p-sm text-xs [&_svg]:size-icon-xs',
  md: 'gap-sm p-md text-sm [&_svg]:size-icon-sm',
};

type AlertProps = ComponentProps<'div'> & {
  /** The color, warning by default. */
  variant?: Variant;
  /** How the color is painted, soft by default. */
  fill?: Fill;
  size?: AlertSize;
  /** An icon before the message, passed in by the caller. */
  icon?: ReactNode;
};

// A message box, announced as an alert unless the caller gives another role
// (for example `status` for a quiet confirmation).
export const Alert = ({
  variant = 'warning',
  fill = 'soft',
  size = 'md',
  icon,
  role = 'alert',
  className,
  children,
  ...props
}: AlertProps) => (
  <div
    role={role}
    className={cn(
      'flex items-start rounded-md',
      variantClasses(variant, fill),
      sizeClasses[size],
      className,
    )}
    {...props}
  >
    {icon && (
      <span aria-hidden className="mt-2xs flex shrink-0">
        {icon}
      </span>
    )}
    <div className="min-w-0 flex-1">{children}</div>
  </div>
);
