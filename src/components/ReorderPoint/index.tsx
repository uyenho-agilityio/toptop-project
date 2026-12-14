'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { REORDER_WINDOW_DAYS } from '@/constants';
import { Select } from '@/components/commons';
import {
  getReorderPoint,
  getReorderWindow,
  setReorderWindow,
} from '@/services';
import type { ReorderPointView } from '@/types';

type ReorderPointProps = {
  itemId: string;
  /** Only an Admin may change the Business's window (Q-ROP-1). */
  canChangeWindow: boolean;
};

type InfoKey = 'averagePerDay' | 'leadTime' | 'safetyStock';

// The reorder point of one item, with the "i" explanation of each figure (T-69, spec
// m3-inventory Q-ROP-1 to Q-ROP-4). The figure is worked out on the server; a missing
// input shows no figure and names what is missing.
export const ReorderPoint = ({
  itemId,
  canChangeWindow,
}: ReorderPointProps) => {
  const t = useTranslations('ReorderPoint');
  const [figure, setFigure] = useState<ReorderPointView | null>(null);
  const [windowDays, setWindowDays] = useState<number | null>(null);
  const [openInfo, setOpenInfo] = useState<InfoKey | null>(null);
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    Promise.all([getReorderPoint(itemId), getReorderWindow()])
      .then(([view, days]) => {
        if (!isCurrent) return;
        setFigure(view);
        setWindowDays(days);
      })
      .catch(() => {
        if (isCurrent) setIsError(true);
      });
    return () => {
      isCurrent = false;
    };
  }, [itemId]);

  const handleWindowChange = useCallback(
    async (value: string) => {
      const days = Number(value);
      try {
        await setReorderWindow(days);
        setWindowDays(days);
        setFigure(await getReorderPoint(itemId));
        setIsError(false);
      } catch {
        setIsError(true);
      }
    },
    [itemId],
  );

  const handleInfoClick = useCallback(
    (key: InfoKey) => setOpenInfo(current => (current === key ? null : key)),
    [],
  );

  if (isError && !figure)
    return (
      <p role="alert" className="text-sm">
        {t('loadFailed')}
      </p>
    );
  if (!figure || windowDays === null) return null;

  const rows: { key: InfoKey; label: string; value: string }[] = [
    {
      key: 'averagePerDay',
      label: t('averagePerDay'),
      value: figure.averagePerDay.toFixed(1),
    },
    {
      key: 'leadTime',
      label: t('leadTime'),
      value:
        figure.leadTimeDays === null
          ? t('notSet')
          : String(figure.leadTimeDays),
    },
    {
      key: 'safetyStock',
      label: t('safetyStock'),
      value: String(figure.safetyStock),
    },
  ];

  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-base font-semibold">{t('title')}</h3>

      {figure.value === null ? (
        <p className="text-sm">{t('noFigure')}</p>
      ) : (
        <p className="text-lg font-semibold">
          {t('figure', { value: figure.value })}
          {figure.manual && <span className="ml-2 text-sm">{t('manual')}</span>}
        </p>
      )}

      {figure.missing.length > 0 && !figure.manual && (
        <p className="text-sm">
          {t('missing', {
            inputs: figure.missing
              .map(input => t(`missingNames.${input}`))
              .join(', '),
          })}
        </p>
      )}

      <ul className="flex flex-col gap-2">
        {rows.map(row => (
          <li key={row.key} className="flex flex-col gap-1 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span>{row.label}</span>
              <span className="flex items-center gap-2">
                {row.value}
                <button
                  type="button"
                  aria-label={t('explainLabel', { name: row.label })}
                  aria-expanded={openInfo === row.key}
                  onClick={() => handleInfoClick(row.key)}
                  className="rounded-full border px-2 text-xs"
                >
                  i
                </button>
              </span>
            </div>
            {openInfo === row.key && (
              <p className="text-xs">
                {t(`explain.${row.key}`, { days: windowDays })}
              </p>
            )}
          </li>
        ))}
      </ul>

      {canChangeWindow ? (
        <label className="flex items-center justify-between gap-2 text-sm">
          <span>{t('windowLabel')}</span>
          <Select
            aria-label={t('windowLabel')}
            value={String(windowDays)}
            onChange={handleWindowChange}
            options={REORDER_WINDOW_DAYS.map(days => ({
              value: String(days),
              label: String(days),
            }))}
            className="w-24"
          />
        </label>
      ) : (
        <>
          <p className="text-sm">{t('window', { days: windowDays })}</p>
          <p className="text-sm">{t('windowReadOnly')}</p>
        </>
      )}

      {isError && (
        <p role="alert" className="text-sm">
          {t('saveFailed')}
        </p>
      )}
    </section>
  );
};
