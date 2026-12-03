'use client';

import { Globe } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/commons';
import { DEFAULT_LOCALE, LOCALES } from '@/constants';
import { usePathname, useRouter } from '@/i18n';

type LanguageSwitchProps = {
  className?: string;
};

/**
 * Switches between English and Vietnamese on the same page and query string.
 * next-intl stores the choice in the `NEXT_LOCALE` cookie (spec Q-I18N-4).
 */
export const LanguageSwitch = ({ className }: LanguageSwitchProps) => {
  const t = useTranslations('Shell');
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const other = LOCALES.find(code => code !== locale) ?? DEFAULT_LOCALE;

  const handleSwitch = () => {
    // Read at click time so the page needs no `useSearchParams` boundary.
    const { search, hash } = window.location;
    router.replace(`${pathname}${search}${hash}`, { locale: other });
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
