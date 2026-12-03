import type {
  FILLS,
  PRIMARY_COLORS,
  SECONDARY_COLORS,
  SIZES,
  THEMES,
  VARIANTS,
} from '@/constants';

export type Theme = (typeof THEMES)[number];
export type Size = (typeof SIZES)[number];
export type Variant = (typeof VARIANTS)[number];
export type Fill = (typeof FILLS)[number];
/** The sizes a control (button, input) comes in, one per control height. */
export type ControlSize = Exclude<Size, '2xs' | '2xl'>;
/** The palette colors each brand role can take (palette.css). */
export type PrimaryColor = (typeof PRIMARY_COLORS)[number];
export type SecondaryColor = (typeof SECONDARY_COLORS)[number];
export type PaletteColor = PrimaryColor | SecondaryColor;
