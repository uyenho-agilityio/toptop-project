'use client';

import { useTranslations } from 'next-intl';
import type { ProblemProductRow } from '@/types';

// The reason of one product, written with its figures (T-53, Q-SAL-9).
export const ReasonText = ({
  row,
  reason,
}: {
  row: ProblemProductRow;
  reason: string;
}) => {
  const t = useTranslations('ProblemProducts');
  if (reason === 'high_cancel_return') {
    return t('reasons.high_cancel_return', {
      rate: Math.round((row.endedNow / row.placedNow) * 100),
      outcome: t(`outcomes.${row.mainOutcome ?? 'unclassified'}`),
    });
  }
  if (reason === 'sharp_drop') {
    return t('reasons.sharp_drop', {
      percent: Math.round(
        ((row.revenuePrior - row.revenueNow) / row.revenuePrior) * 100,
      ),
    });
  }
  if (reason === 'out_of_stock') {
    return t('reasons.out_of_stock', { units: row.unitsNow });
  }
  return t('reasons.nearly_out', {
    days: Math.round(row.daysOfCover ?? 0),
  });
};
