import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import { missingKeys, withFallback } from '@/utils';
import en from './messages/en.json';
import { routing } from './routing';

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;
  const active = (await import(`./messages/${locale}.json`)).default;

  // A key missing from the active language shows the English text; in
  // development it is also reported (spec T-129 edge cases).
  if (process.env.NODE_ENV === 'development') {
    const missing = missingKeys(active, en);
    if (missing.length) {
      console.error(`Missing ${locale} messages: ${missing.join(', ')}`);
    }
  }

  return { locale, messages: withFallback(active, en) };
});
