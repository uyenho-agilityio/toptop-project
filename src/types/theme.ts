import type { FILLS, SIZES, THEMES, VARIANTS } from '@/constants';

export type Theme = (typeof THEMES)[number];
export type Size = (typeof SIZES)[number];
export type Variant = (typeof VARIANTS)[number];
export type Fill = (typeof FILLS)[number];
/** The sizes a control (button, input) comes in, one per control height. */
export type ControlSize = Exclude<Size, '2xs' | '2xl'>;
