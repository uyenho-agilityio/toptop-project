'use client';

import { useTranslations } from 'next-intl';
import { useFormat, usePeriod } from '@/hooks';
import type { DateRange } from '@/types';
import { cn } from '@/utils';

type PeriodCompareProps = {
  className?: string;
};

// The selected range and the range it is compared with, named once in the
// header (Q-PER-6, Prototype `headHtml()`).
export const PeriodCompare = ({ className }: PeriodCompareProps) => {
  const t = useTranslations('Period');
  const { formatMonth, formatRangeLabel } = useFormat();
  const { period, range } = usePeriod();

  // Monthly names the months: this month so far against the whole month before
  // (Q-PER-7). Daily, Weekly and Custom name the dates.
  const label = (part: DateRange) => {
    switch (period) {
      case 'monthly':
        return formatMonth(part.to);
      case 'daily':
      case 'weekly':
      case 'custom':
        return formatRangeLabel(part);
    }
  };

  return (
    <p className={cn('truncate text-xs text-muted-foreground', className)}>
      {t('compared', {
        current: label(range.current),
        previous: label(range.previous),
      })}
    </p>
  );
};
