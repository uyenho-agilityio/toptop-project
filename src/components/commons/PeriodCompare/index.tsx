'use client';

import { hasLocale, useLocale, useTranslations } from 'next-intl';
import { DEFAULT_LOCALE, LOCALES } from '@/constants';
import { usePeriod } from '@/hooks';
import { cn, formatRangeLabel } from '@/utils';

type PeriodCompareProps = {
  className?: string;
};

// The selected range and the range it is compared with, named once in the
// header (Q-PER-6, Prototype `headHtml()`).
export const PeriodCompare = ({ className }: PeriodCompareProps) => {
  const t = useTranslations('Period');
  const active = useLocale();
  const locale = hasLocale(LOCALES, active) ? active : DEFAULT_LOCALE;
  const { range } = usePeriod();

  return (
    <p className={cn('truncate text-xs text-muted-foreground', className)}>
      {t('compared', {
        current: formatRangeLabel(range.current, locale),
        previous: formatRangeLabel(range.previous, locale),
      })}
    </p>
  );
};
