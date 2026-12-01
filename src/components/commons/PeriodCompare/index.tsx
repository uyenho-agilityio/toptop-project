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

  // Monthly names the months (Q-PER-7); the compared days are still the same
  // number of days right before (Q-PER-1), so the previous month is the one
  // its last day falls in.
  const label = (part: DateRange) => {
    switch (period) {
      case 'monthly':
        return formatMonth(part.to);
      case 'daily':
      case 'weekly':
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
