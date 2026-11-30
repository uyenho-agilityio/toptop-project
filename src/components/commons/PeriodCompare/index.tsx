'use client';

import { useTranslations } from 'next-intl';
import { useFormat, usePeriod } from '@/hooks';
import { cn } from '@/utils';

type PeriodCompareProps = {
  className?: string;
};

// The selected range and the range it is compared with, named once in the
// header (Q-PER-6, Prototype `headHtml()`).
export const PeriodCompare = ({ className }: PeriodCompareProps) => {
  const t = useTranslations('Period');
  const { formatRangeLabel } = useFormat();
  const { range } = usePeriod();

  return (
    <p className={cn('truncate text-xs text-muted-foreground', className)}>
      {t('compared', {
        current: formatRangeLabel(range.current),
        previous: formatRangeLabel(range.previous),
      })}
    </p>
  );
};
