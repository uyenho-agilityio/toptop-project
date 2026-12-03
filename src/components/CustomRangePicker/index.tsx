'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/commons';
import { CUSTOM_PERIOD } from '@/constants';
import { usePeriod } from '@/hooks';
import type { RangeDraft } from '@/types';
import { cn, getMonthOf, pickDay, vietnamToday } from '@/utils';
import { DateCalendar } from '../DateCalendar';

// The Custom button of the period filter and the calendar popup behind it
// (T-22, Prototype `openCal()`, `ACT.calpick`, `ACT.calok`).
export const CustomRangePicker = () => {
  const t = useTranslations('Period');
  const { period, range, setCustomRange } = usePeriod();
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState<RangeDraft>({ from: null, to: null });
  const [month, setMonth] = useState(getMonthOf(range.current.to));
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
  const { from: currentFrom, to: currentTo } = range.current;
  const openPopup = useCallback(() => {
    setDraft(
      period === CUSTOM_PERIOD
        ? { from: currentFrom, to: currentTo }
        : { from: null, to: null },
    );
    setMonth(getMonthOf(currentTo));
    setIsOpen(true);
  }, [period, currentFrom, currentTo]);

  const togglePopup = useCallback(
    () => (isOpen ? setIsOpen(false) : openPopup()),
    [isOpen, openPopup],
  );

  const applyDraft = useCallback(() => {
    if (draft.from === null) return;
    setCustomRange(draft.from, draft.to ?? draft.from);
    setIsOpen(false);
  }, [draft.from, draft.to, setCustomRange]);

  const pickInDraft = useCallback(
    (day: string) => setDraft(current => pickDay(current, day)),
    [],
  );

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-pressed={period === CUSTOM_PERIOD}
        onClick={togglePopup}
        className="min-h-control-sm cursor-pointer rounded-full px-md text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:shadow-xs"
      >
        {t('custom')}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label={t('pickRange')}
          className={cn(
            'absolute right-0 top-full z-20 mt-sm rounded-xl border border-border bg-surface p-lg shadow-md',
          )}
        >
          <DateCalendar
            month={month}
            today={vietnamToday(new Date())}
            from={draft.from}
            to={draft.to}
            onMonthChange={setMonth}
            onPick={pickInDraft}
          />
          <p className="pt-sm text-xs text-muted-foreground">{t('hint')}</p>
          <div className="flex justify-end pt-sm">
            <Button
              size="sm"
              disabled={draft.from === null}
              onClick={applyDraft}
            >
              {t('apply')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
