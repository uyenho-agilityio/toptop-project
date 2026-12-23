'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { Button, Heading, Text } from '@/components/commons';
import {
  createUnitCostEstimate,
  getUnitCostEstimate,
  setUnitCostEstimate,
} from '@/services';
import type { UnitCostEstimateView } from '@/types';
import { formatMoney } from '@/utils';

type UnitCostEstimateProps = {
  skuId: string;
  /** Only an Admin may change the estimate (spec P-VAL-5). */
  canChange: boolean;
};

// The estimated unit cost of an item until its first receipt (T-157). It says where the figure
// comes from, and the Admin may change it.
export const UnitCostEstimate = ({
  skuId,
  canChange,
}: UnitCostEstimateProps) => {
  const t = useTranslations('UnitCostEstimate');
  const locale = useLocale();
  const [estimate, setEstimate] = useState<
    UnitCostEstimateView | null | undefined
  >(undefined);
  const [draft, setDraft] = useState('');
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    let isActive = true;
    getUnitCostEstimate(skuId)
      .catch(() => null)
      .then(view => {
        if (!isActive) return;
        setEstimate(view);
        setDraft(view ? String(view.unitCost) : '');
      });
    return () => {
      isActive = false;
    };
  }, [skuId]);

  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) =>
      setDraft(event.target.value),
    [],
  );

  const handleSave = useCallback(async () => {
    try {
      const unitCost = Number(draft);
      const saved =
        estimate === null
          ? await createUnitCostEstimate(skuId, unitCost)
          : await setUnitCostEstimate(skuId, unitCost);
      setEstimate(saved);
      setIsError(false);
    } catch {
      setIsError(true);
    }
  }, [skuId, draft, estimate]);

  if (estimate === undefined) return null;

  return (
    <section className="flex flex-col gap-sm rounded-xl border border-border p-lg">
      <Heading level={3} size="sm">
        {t('title')}
      </Heading>
      {estimate === null ? (
        <Text size="sm" className="text-muted-foreground">
          {t('none')}
        </Text>
      ) : (
        <div className="flex flex-col gap-xs">
          <Text className="tabular-nums font-semibold">
            {formatMoney(estimate.unitCost, locale as 'en' | 'vi')}
          </Text>
          <Text size="sm" className="text-muted-foreground">
            {estimate.source === 'listing_price_divided' &&
              t('dividedByN', { n: estimate.comboDivisor ?? 1 })}
            {estimate.source === 'listing_price' && t('fromListingPrice')}
            {estimate.source === 'manual' && t('enteredByHand')}
          </Text>
          <Text size="sm" className="text-muted-foreground">
            {t('untilReceipt')}
          </Text>
        </div>
      )}
      <label className="flex w-fit flex-col gap-xs text-sm">
        <span className="text-foreground font-semibold">{t('field')}</span>
        <input
          type="number"
          min={0}
          step={1}
          value={draft}
          disabled={!canChange}
          onChange={handleChange}
          className="min-w-full w-0 rounded-md border border-border bg-background px-sm py-xs"
        />
      </label>
      {canChange && (
        <Button size="sm" onClick={handleSave}>
          {t('save')}
        </Button>
      )}
      {isError && (
        <Text size="sm" className="text-error">
          {t('saveError')}
        </Text>
      )}
    </section>
  );
};
