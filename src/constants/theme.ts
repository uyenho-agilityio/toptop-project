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
] as const;
/** How a commons component paints its variant color. */
export const FILLS = ['solid', 'soft', 'outline', 'ghost'] as const;

/**
 * The brand colors set on `<html>` (`data-primary`, `data-secondary`), the
 * same as the palette.css defaults; change one to try another palette color.
 */
export const DEFAULT_PRIMARY = 'orange';
export const DEFAULT_SECONDARY = 'neutral';
