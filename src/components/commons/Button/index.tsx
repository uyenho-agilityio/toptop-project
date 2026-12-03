import type { ComponentProps } from 'react';
import { Button as BaseButton } from '@/components/ui';
import type { ControlSize, Fill, Variant } from '@/types';
import { LoadingIndicator } from '../LoadingIndicator';

/**
 * Temporary: `outline` and `ghost` were variants before `fill` existed. They
 * still render (as a secondary outline or ghost) until every feature passes
 * `fill` instead.
 */
type LegacyVariant = Extract<Fill, 'outline' | 'ghost'>;

const isLegacyVariant = (value: string): value is LegacyVariant =>
  value === 'outline' || value === 'ghost';

type ButtonProps = Omit<ComponentProps<'button'>, 'type'> & {
  /** The color, primary by default. */
  variant?: Variant | LegacyVariant;
  /** How the color is painted, solid by default. */
  fill?: Fill;
  size?: ControlSize;
  /** `button` by default, so a button never submits a form by accident. */
  type?: 'button' | 'submit' | 'reset';
  /** Disables the button and shows a spinner, for example while saving. */
  isLoading?: boolean;
  /** Spinner label for screen readers, already translated. */
  loadingLabel?: string;
};

// The app's button: the look is chosen by `variant`, `fill` and `size`;
// behavior (what a click does) comes from the caller.
export const Button = ({
  variant = 'primary',
  fill = 'solid',
  size = 'md',
  type = 'button',
  isLoading = false,
  loadingLabel = '',
  disabled,
  children,
  ...props
}: ButtonProps) => (
  <BaseButton
    variant={isLegacyVariant(variant) ? 'secondary' : variant}
    fill={isLegacyVariant(variant) ? variant : fill}
    size={size}
    type={type}
    disabled={disabled || isLoading}
    {...props}
  >
    {isLoading && <LoadingIndicator label={loadingLabel} size="sm" />}
    {children}
  </BaseButton>
);
