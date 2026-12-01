import { THEME_ATTRIBUTE } from '@/constants';
import { nextTheme, storeTheme } from '@/utils';

/**
 * The toggle only changes the `data-theme` attribute and remembers the choice.
 * It exposes no "current theme": components never render by theme, CSS does.
 */
export const useTheme = () => {
  const toggleTheme = () => {
    const root = document.documentElement;
    // Read at click time: the inline script owns the first value.
    const current =
      root.getAttribute(THEME_ATTRIBUTE) === 'dark' ? 'dark' : 'light';
    const next = nextTheme(current);
    root.setAttribute(THEME_ATTRIBUTE, next);
    storeTheme(next);
  };

  return { toggleTheme };
};
