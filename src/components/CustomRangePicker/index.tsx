'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/commons';
import { CUSTOM_PERIOD } from '@/constants';
import { usePeriod } from '@/hooks';
import type { RangeDraft } from '@/types';
import { cn, monthOf, pickDay, vietnamToday } from '@/utils';
import { DateCalendar } from '../DateCalendar';

// The Custom button of the period filter and the calendar popup behind it
// (T-22, Prototype `openCal()`, `ACT.calpick`, `ACT.calok`).
export const CustomRangePicker = () => {
  const t = useTranslations('Period');
  const { period, range, setCustomRange } = usePeriod();
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState<RangeDraft>({ from: null, to: null });
  const [month, setMonth] = useState(monthOf(range.current.to));
  const rootRef = useRef<HTMLDivElement>(null);

  // Escape and a click outside close the popup without applying.
  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [isOpen]);

  // Reopening during Custom shows the current range; from a quick period the
  // calendar starts empty, so OK waits for a start date.
  const open = () => {
    setDraft(
      period === CUSTOM_PERIOD
        ? { from: range.current.from, to: range.current.to }
        : { from: null, to: null },
    );
    setMonth(monthOf(range.current.to));
    setIsOpen(true);
  };

  const apply = () => {
    if (draft.from === null) return;
    setCustomRange(draft.from, draft.to ?? draft.from);
    setIsOpen(false);
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-pressed={period === CUSTOM_PERIOD}
        onClick={() => (isOpen ? setIsOpen(false) : open())}
        className="min-h-8 cursor-pointer rounded-md px-3 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-primary aria-pressed:text-primary-foreground"
      >
        {t('custom')}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label={t('pickRange')}
          className={cn(
            'absolute right-0 top-full z-20 mt-2 rounded-lg border border-border bg-surface p-3 shadow-card',
          )}
        >
          <DateCalendar
            month={month}
            today={vietnamToday(new Date())}
            from={draft.from}
            to={draft.to}
            onMonthChange={setMonth}
            onPick={day => setDraft(current => pickDay(current, day))}
          />
          <p className="pt-2 text-xs text-muted-foreground">{t('hint')}</p>
          <div className="flex justify-end pt-2">
            <Button size="sm" disabled={draft.from === null} onClick={apply}>
              {t('apply')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
