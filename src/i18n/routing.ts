import { defineRouting } from 'next-intl/routing';
import { DEFAULT_LOCALE, LOCALE_COOKIE_MAX_AGE, LOCALES } from '@/constants';

// The language is a stored setting, not part of the URL (spec Q-I18N-4).
// Order: the `NEXT_LOCALE` cookie, then the browser language, then English.
export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: 'never',
  localeCookie: { maxAge: LOCALE_COOKIE_MAX_AGE },
});
