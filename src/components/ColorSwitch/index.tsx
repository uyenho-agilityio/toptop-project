'use client';

import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { Text } from '@/components/commons';
import { PRIMARY_COLORS, SECONDARY_COLORS } from '@/constants';
import { usePalette } from '@/hooks';
import type { PaletteColor } from '@/types';
import { cn } from '@/utils';

// Each swatch shows the palette color itself (palette.css), written out so
// Tailwind sees every class.
const swatchClasses: Record<PaletteColor, string> = {
  orange: 'bg-(--palette-orange)',
  yellow: 'bg-(--palette-yellow)',
  blue: 'bg-(--palette-blue)',
  neutral: 'bg-(--palette-neutral)',
};

type SwatchGroupProps<Color extends PaletteColor> = {
  label: string;
  colors: readonly Color[];
  selected: Color;
  onSelect: (color: Color) => void;
};

const SwatchGroup = <Color extends PaletteColor>({
  label,
  colors,
  selected,
  onSelect,
}: SwatchGroupProps<Color>) => {
  const t = useTranslations('ColorSwitch');
  const labelId = useId();
  const colorName = (color: PaletteColor) => t(`colors.${color}`);

  return (
    <div className="flex flex-col gap-sm">
      <Text as="span" id={labelId} size="sm" variant="muted">
        {label}
      </Text>
      <div role="group" aria-labelledby={labelId} className="flex gap-md">
        {colors.map(color => (
          <button
            key={color}
            type="button"
            aria-label={colorName(color)}
            title={colorName(color)}
            aria-pressed={selected === color}
            onClick={() => onSelect(color)}
            className={cn(
              swatchClasses[color],
              'flex size-control-sm cursor-pointer items-center justify-center rounded-full border border-border text-solid-foreground ring-offset-2 ring-offset-surface transition-shadow focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring aria-pressed:ring-2 aria-pressed:ring-foreground',
            )}
          >
            {selected === color && (
              <Check className="size-icon-sm" aria-hidden />
            )}
          </button>
        ))}
      </div>
    </div>
  );
};

/**
 * Picks the brand colors (primary and secondary) from the palette and
 * remembers them on this device, like the theme toggle.
 */
export const ColorSwitch = () => {
  const t = useTranslations('ColorSwitch');
  const { primary, secondary, setPrimary, setSecondary } = usePalette();

  return (
    <div className="flex flex-col gap-lg">
      <SwatchGroup
        label={t('primary')}
        colors={PRIMARY_COLORS}
        selected={primary}
        onSelect={setPrimary}
      />
      <SwatchGroup
        label={t('secondary')}
        colors={SECONDARY_COLORS}
        selected={secondary}
        onSelect={setSecondary}
      />
    </div>
  );
};
