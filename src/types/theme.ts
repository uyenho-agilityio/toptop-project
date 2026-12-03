import type { FILLS, SIZES, THEMES, VARIANTS } from '@/constants';

export type Theme = (typeof THEMES)[number];
export type Size = (typeof SIZES)[number];
export type Variant = (typeof VARIANTS)[number];
export type Fill = (typeof FILLS)[number];
