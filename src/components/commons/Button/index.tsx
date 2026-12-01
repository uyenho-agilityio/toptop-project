import type { ComponentProps } from 'react';
import { Button as BaseButton } from '@/components/ui';
import { LoadingIndicator } from '../LoadingIndicator';

type Variant = 'primary' | 'outline' | 'ghost';
type Size = 'sm' | 'md' | 'lg';

// The shadcn/ui names behind each variant and size.
const baseVariant = {
  primary: 'default',
  outline: 'outline',
  ghost: 'ghost',
} as const;
const baseSize = { sm: 'sm', md: 'default', lg: 'lg' } as const;

type ButtonProps = Omit<ComponentProps<'button'>, 'type'> & {
  variant?: Variant;
  size?: Size;
  /** `button` by default, so a button never submits a form by accident. */
  type?: 'button' | 'submit' | 'reset';
  /** Disables the button and shows a spinner, for example while saving. */
  isLoading?: boolean;
  /** Spinner label for screen readers, already translated. */
  loadingLabel?: string;
};

// The app's button: the look is chosen by `variant` and `size`; behavior
// (what a click does) comes from the caller.
export const Button = ({
  variant = 'primary',
  size = 'md',
  type = 'button',
  isLoading = false,
  loadingLabel = '',
  disabled,
  children,
  ...props
}: ButtonProps) => (
  <BaseButton
    variant={baseVariant[variant]}
    size={baseSize[size]}
    type={type}
    disabled={disabled || isLoading}
    {...props}
  >
    {isLoading && <LoadingIndicator label={loadingLabel} size="sm" />}
    {children}
  </BaseButton>
);
