/** The two themes of the MVP; their values live in `src/themes`. */
export const THEMES = ['light', 'dark'] as const;
/** The theme chosen with the toggle is kept in `localStorage` (Q-I18N-2). */
export const THEME_STORAGE_KEY = 'tt-theme';
/** The attribute on `<html>` that the theme files select on. */
export const THEME_ATTRIBUTE = 'data-theme';
export const SYSTEM_DARK_QUERY = '(prefers-color-scheme: dark)';
