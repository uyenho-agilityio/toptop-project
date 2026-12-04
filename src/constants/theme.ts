/** The two themes of the MVP; their values live in `src/themes`. */
export const THEMES = ['light', 'dark'] as const;
/** The theme chosen with the toggle is kept in `localStorage` (Q-I18N-2). */
export const THEME_STORAGE_KEY = 'tt-theme';
/** The attribute on `<html>` that the theme files select on. */
export const THEME_ATTRIBUTE = 'data-theme';
export const SYSTEM_DARK_QUERY = '(prefers-color-scheme: dark)';

/** The one size scale shared by every token and every commons component. */
export const SIZES = ['2xs', 'xs', 'sm', 'md', 'lg', 'xl', '2xl'] as const;
/** The color a commons component takes, from the palette (palette.css). */
export const VARIANTS = [
  'primary',
  'secondary',
  'success',
  'warning',
  'error',
  'info',
] as const;
/** How a commons component paints its variant color. */
export const FILLS = ['solid', 'soft', 'outline', 'ghost'] as const;

/**
 * The palette colors a person can pick for each brand role, one per selector
 * in palette.css. The choice is set on `<html>` (`data-primary`,
 * `data-secondary`) and kept in `localStorage`, like the theme.
 */
export const PRIMARY_COLORS = ['orange', 'yellow', 'blue'] as const;
export const SECONDARY_COLORS = ['neutral', 'yellow', 'blue'] as const;
export const PRIMARY_STORAGE_KEY = 'tt-primary';
export const SECONDARY_STORAGE_KEY = 'tt-secondary';
export const PRIMARY_ATTRIBUTE = 'data-primary';
export const SECONDARY_ATTRIBUTE = 'data-secondary';

/** The brand colors when nothing is stored, the same as the palette.css defaults. */
export const DEFAULT_PRIMARY =
  'orange' satisfies (typeof PRIMARY_COLORS)[number];
export const DEFAULT_SECONDARY =
  'neutral' satisfies (typeof SECONDARY_COLORS)[number];
