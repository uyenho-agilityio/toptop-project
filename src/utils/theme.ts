import {
  DEFAULT_PRIMARY,
  DEFAULT_SECONDARY,
  PRIMARY_ATTRIBUTE,
  PRIMARY_COLORS,
  PRIMARY_STORAGE_KEY,
  SECONDARY_ATTRIBUTE,
  SECONDARY_COLORS,
  SECONDARY_STORAGE_KEY,
  SYSTEM_DARK_QUERY,
  THEME_ATTRIBUTE,
  THEME_STORAGE_KEY,
  THEMES,
} from '@/constants';
import type { PrimaryColor, SecondaryColor, Theme } from '@/types';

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

/** A color the role cannot take falls back to the role's default. */
export const resolvePrimary = (value: string | null): PrimaryColor =>
  PRIMARY_COLORS.find(color => color === value) ?? DEFAULT_PRIMARY;

export const resolveSecondary = (value: string | null): SecondaryColor =>
  SECONDARY_COLORS.find(color => color === value) ?? DEFAULT_SECONDARY;

const storeValue = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The switch still works for this visit when storage is blocked.
  }
};

export const storePrimary = (color: PrimaryColor) =>
  storeValue(PRIMARY_STORAGE_KEY, color);

export const storeSecondary = (color: SecondaryColor) =>
  storeValue(SECONDARY_STORAGE_KEY, color);

/**
 * Runs in `<head>` before the first paint, so the page never flashes the wrong
 * theme or brand color. Sets `data-theme` from the stored choice, else from
 * the system, and keeps following the system while no choice is stored. Sets
 * `data-primary` and `data-secondary` from the stored colors, else the
 * defaults.
 */
export const themeScript = `(function(){
var d=document.documentElement;
var pick=function(k,o,f){try{var s=localStorage.getItem(k);return o.indexOf(s)>-1?s:f}catch(e){return f}};
d.setAttribute(${JSON.stringify(PRIMARY_ATTRIBUTE)},pick(${JSON.stringify(PRIMARY_STORAGE_KEY)},${JSON.stringify(PRIMARY_COLORS)},${JSON.stringify(DEFAULT_PRIMARY)}));
d.setAttribute(${JSON.stringify(SECONDARY_ATTRIBUTE)},pick(${JSON.stringify(SECONDARY_STORAGE_KEY)},${JSON.stringify(SECONDARY_COLORS)},${JSON.stringify(DEFAULT_SECONDARY)}));
var q=window.matchMedia(${JSON.stringify(SYSTEM_DARK_QUERY)});
var read=function(){try{var s=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});return s==='light'||s==='dark'?s:null}catch(e){return null}};
var apply=function(){d.setAttribute(${JSON.stringify(THEME_ATTRIBUTE)},read()||(q.matches?'dark':'light'))};
apply();
q.addEventListener('change',function(){if(!read())apply()});
})();`;
