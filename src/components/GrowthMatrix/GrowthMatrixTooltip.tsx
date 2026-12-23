'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { Locale, MatrixDot } from '@/types';
import { formatMoney } from '@/utils';

type GrowthMatrixTooltipProps = {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: MatrixDot }>;
};

// The hover label of one dot of the growth and margin matrix (T-142): the product name, growth,
// net margin and revenue.
export const GrowthMatrixTooltip = ({
  active,
  payload,
}: GrowthMatrixTooltipProps) => {
  const t = useTranslations('GrowthMatrix');
  const locale = useLocale() as Locale;
  const dot = payload?.[0]?.payload;
  if (!active || !dot) return null;

  return (
    <div className="flex flex-col gap-xs rounded-md border bg-background p-sm text-sm shadow">
      <span className="font-medium">{dot.itemName}</span>
      <span>
        {t('tooltip.growth', { value: `${Math.round(dot.growth * 100)}%` })}
      </span>
      <span>
        {t('tooltip.margin', { value: `${Math.round(dot.margin * 100)}%` })}
      </span>
      <span>
        {t('tooltip.revenue', { value: formatMoney(dot.revenue, locale) })}
      </span>
    </div>
  );
};
