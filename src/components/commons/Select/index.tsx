'use client';

import { ChevronDown } from 'lucide-react';
import { Select as SelectPrimitive } from 'radix-ui';
import { cn } from '@/utils';

export type SelectOption = { value: string; label: string };

type SelectProps = {
  id?: string;
  /** Names the select for screen readers; the caller passes it. */
  'aria-label'?: string;
  /** The chosen value; with `defaultValue` instead, the select keeps its own choice. */
  value?: string;
  defaultValue?: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  options: readonly SelectOption[];
  /** The height: sm by default, md to match a text field of the same size. */
  size?: 'sm' | 'md';
  disabled?: boolean;
  /** Set when the value is invalid; the trigger then says so to screen readers. */
  'aria-invalid'?: boolean;
  /** The id of the hint or error text that describes the select. */
  'aria-describedby'?: string;
  className?: string;
};

// Radix cannot take an empty value for an option, so the empty value (the "all" choice
// of a filter) is carried under this stand-in and turned back on the way out.
const EMPTY_VALUE = '__empty__';
const toItemValue = (value: string) => (value === '' ? EMPTY_VALUE : value);
const fromItemValue = (value: string) => (value === EMPTY_VALUE ? '' : value);

// A select in the look of the period pill: rounded, the theme border, one height, and
// the menu drawn in the theme's colors (not the browser's). The menu opens in a
// portal, so it is not clipped by a card. Keyboard and screen readers work as on any
// select; the caller names it with `aria-label`. `className` sets the width of the
// select, so a fixed width holds whatever the longest option is.
export const Select = ({
  id,
  'aria-label': ariaLabel,
  value,
  defaultValue,
  onChange,
  onBlur,
  options,
  size = 'sm',
  disabled,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  className,
}: SelectProps) => (
  <SelectPrimitive.Root
    value={value === undefined ? undefined : toItemValue(value)}
    defaultValue={
      defaultValue === undefined ? undefined : toItemValue(defaultValue)
    }
    onValueChange={next => onChange(fromItemValue(next))}
    disabled={disabled}
  >
    <SelectPrimitive.Trigger
      id={id}
      aria-label={ariaLabel}
      aria-invalid={ariaInvalid}
      aria-describedby={ariaDescribedBy}
      onBlur={onBlur}
      className={cn(
        'relative inline-flex w-full min-w-0 max-w-full items-center justify-between gap-sm overflow-hidden rounded-full border border-border bg-surface pr-9 pl-md text-sm font-semibold text-foreground shadow-xs transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:text-muted-foreground disabled:opacity-60',
        size === 'md'
          ? 'h-control-md min-h-control-md'
          : 'h-control-sm min-h-control-sm',
        className,
      )}
    >
      <SelectPrimitive.Value className="min-w-0 truncate" />
      <SelectPrimitive.Icon asChild>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-md size-4 -translate-y-1/2 text-muted-foreground"
        />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        position="popper"
        sideOffset={0}
        className="z-50 max-h-80 min-w-(--radix-select-trigger-width) overflow-hidden rounded-xl border border-border bg-surface text-foreground shadow-sm"
      >
        <SelectPrimitive.Viewport className="p-xs">
          {options.map(option => (
            <SelectPrimitive.Item
              key={option.value}
              value={toItemValue(option.value)}
              className="relative flex cursor-pointer items-center rounded-md py-sm pr-md pl-lg text-sm outline-none select-none focus:bg-background data-[state=checked]:font-semibold"
            >
              <SelectPrimitive.ItemText>
                {option.label}
              </SelectPrimitive.ItemText>
            </SelectPrimitive.Item>
          ))}
        </SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  </SelectPrimitive.Root>
);
