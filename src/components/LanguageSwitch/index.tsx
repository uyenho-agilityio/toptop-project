'use client';

import { Globe } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/commons';
import { DEFAULT_LOCALE, LOCALES } from '@/constants';
import { getPathname, usePathname } from '@/i18n';

type LanguageSwitchProps = {
  className?: string;
};

/**
 * Switches between English and Vietnamese on the same page and query string.
 * It loads the page again with the language prefix: the middleware stores the
 * choice in the `NEXT_LOCALE` cookie (spec Q-I18N-4) and redirects to the URL
 * without it. A full load, not a client-side one, because the language is the
 * root layout's param: a soft switch rebuilds `<html>` without running the
 * theme script (theme and brand colors were lost) and leaves pages in the old
 * language in the router cache, shown again on Back.
 */
export const LanguageSwitch = ({ className }: LanguageSwitchProps) => {
  const t = useTranslations('Shell');
  const locale = useLocale();
  const pathname = usePathname();
  const other = LOCALES.find(code => code !== locale) ?? DEFAULT_LOCALE;

  const handleSwitch = () => {
    // Read at click time so the page needs no `useSearchParams` boundary.
    const { search, hash } = window.location;
    const target = getPathname({
      href: pathname,
      locale: other,
      forcePrefix: true,
    });
    window.location.replace(`${target}${search}${hash}`);
  };

  return (
    <Button
      variant="secondary"
      fill="outline"
      size="sm"
      aria-label={t('switchLanguage')}
      title={t('switchLanguage')}
      onClick={handleSwitch}
      className={className}
    >
      <Globe className="size-4" aria-hidden />
      {t('otherLanguage')}
    </Button>
  );
};
