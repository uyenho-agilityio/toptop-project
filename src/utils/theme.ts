import {
  SYSTEM_DARK_QUERY,
  THEME_ATTRIBUTE,
  THEME_STORAGE_KEY,
  THEMES,
} from '@/constants';
import type { Theme } from '@/types';

const isTheme = (value: unknown): value is Theme =>
  THEMES.some(theme => theme === value);

/** A stored choice wins; otherwise the theme follows the system (Q-THEME-1). */
export const resolveTheme = ({
  stored,
  isSystemDark,
}: {
  stored: string | null;
  isSystemDark: boolean;
}): Theme => {
  if (isTheme(stored)) return stored;
  return isSystemDark ? 'dark' : 'light';
};

export const nextTheme = (theme: Theme): Theme =>
  theme === 'dark' ? 'light' : 'dark';

/** Blocked storage means no choice, never an error. */
export const readStoredTheme = (): Theme | null => {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(stored) ? stored : null;
  } catch {
    return null;
  }
};

export const storeTheme = (theme: Theme) => {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // The toggle still works for this visit when storage is blocked.
  }
};

/**
 * Runs in `<head>` before the first paint, so the page never flashes the wrong
 * theme. Sets `data-theme` from the stored choice, else from the system, and
 * keeps following the system while no choice is stored.
 */
export const themeScript = `(function(){
var d=document.documentElement;
var q=window.matchMedia(${JSON.stringify(SYSTEM_DARK_QUERY)});
var read=function(){try{var s=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});return s==='light'||s==='dark'?s:null}catch(e){return null}};
var apply=function(){d.setAttribute(${JSON.stringify(THEME_ATTRIBUTE)},read()||(q.matches?'dark':'light'))};
apply();
q.addEventListener('change',function(){if(!read())apply()});
})();`;
