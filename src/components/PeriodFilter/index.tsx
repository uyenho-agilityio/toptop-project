'use client';

import { useTranslations } from 'next-intl';
import { PERIODS } from '@/constants';
import { usePeriod } from '@/hooks';
import { cn } from '@/utils';
import { CustomRangePicker } from '../CustomRangePicker';

type PeriodFilterProps = {
  className?: string;
};

// The Daily, Weekly and Monthly buttons shared by every module that shows the
// filter, and the Custom button with its calendar (spec m1-period-filter,
// Prototype `filterBar()`).
export const PeriodFilter = ({ className }: PeriodFilterProps) => {
  const t = useTranslations('Period');
  const { period, setPeriod } = usePeriod();

  return (
    <div
      role="group"
      aria-label={t('label')}
      className={cn(
        'inline-flex rounded-full border border-border bg-surface p-2xs shadow-xs',
        className,
      )}
    >
      {PERIODS.map(item => (
        <button
          key={item}
          type="button"
          aria-pressed={period === item}
          onClick={() => setPeriod(item)}
          className="min-h-control-sm flex-1 cursor-pointer rounded-full px-md text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:shadow-xs"
        >
          {t(item)}
        </button>
      ))}
      <CustomRangePicker />
    </div>
  );
};
