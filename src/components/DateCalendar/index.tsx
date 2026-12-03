import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFormat } from '@/hooks';
import { cn, getMonthOf, getMonthWeeks, shiftMonth } from '@/utils';

type DateCalendarProps = {
  /** The month shown, as `yyyy-mm`. */
  month: string;
  /** Today in Vietnam time, as `yyyy-mm-dd`: later days cannot be picked (Q-PER-5). */
  today: string;
  /** The start and end of the range being picked, as `yyyy-mm-dd`. */
  from: string | null;
  to: string | null;
  onMonthChange: (month: string) => void;
  onPick: (day: string) => void;
  className?: string;
};

const DAY_BUTTON =
  'flex size-control-sm cursor-pointer items-center justify-center rounded-full text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40';

// A month of days for the custom range popup (T-22, Prototype `openCal()`).
// The start and end days are pressed; the days between them are shaded.
export const DateCalendar = ({
  month,
  today,
  from,
  to,
  onMonthChange,
  onPick,
  className,
}: DateCalendarProps) => {
  const t = useTranslations('Period');
  const { formatDate, formatMonth, weekdayLabels } = useFormat();
  const weeks = getMonthWeeks(month);
  const isNextBlocked = month >= getMonthOf(today);

  return (
    <div className={cn('w-64', className)}>
      <div className="flex items-center justify-between pb-sm">
        <button
          type="button"
          aria-label={t('previousMonth')}
          onClick={() => onMonthChange(shiftMonth(month, -1))}
          className={cn(
            DAY_BUTTON,
            'text-muted-foreground hover:bg-background hover:text-foreground',
          )}
        >
          <ChevronLeft className="size-icon-sm" aria-hidden />
        </button>
        <span className="text-sm font-semibold text-foreground">
          {formatMonth(`${month}-01`)}
        </span>
        <button
          type="button"
          aria-label={t('nextMonth')}
          disabled={isNextBlocked}
          onClick={() => onMonthChange(shiftMonth(month, 1))}
          className={cn(
            DAY_BUTTON,
            'text-muted-foreground hover:bg-background hover:text-foreground',
          )}
        >
          <ChevronRight className="size-icon-sm" aria-hidden />
        </button>
      </div>

      <div className="grid grid-cols-7 pb-xs text-center text-xs text-muted-foreground">
        {weekdayLabels().map((label, index) => (
          <span key={index}>{label}</span>
        ))}
      </div>

      {weeks.map((week, row) => (
        <div key={row} className="grid grid-cols-7 place-items-center py-2xs">
          {week.map((day, column) => {
            if (day === null) return <span key={column} />;

            const isEdge = day === from || day === to;
            const isBetween =
              from !== null && to !== null && day > from && day < to;
            return (
              <button
                key={day}
                type="button"
                aria-label={formatDate(day)}
                aria-pressed={isEdge}
                disabled={day > today}
                onClick={() => onPick(day)}
                className={cn(
                  DAY_BUTTON,
                  isEdge
                    ? 'bg-primary font-semibold text-primary-foreground'
                    : isBetween
                      ? 'bg-primary-soft text-primary-text'
                      : 'text-foreground hover:bg-background',
                )}
              >
                {Number(day.slice(8))}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
};
