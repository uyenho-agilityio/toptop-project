'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useCallback } from 'react';
import { Card, Heading, Select, Text } from '@/components/commons';
import {
  PROVINCE_PAYMENT_FILTERS,
  type ProvincePaymentFilter,
} from '@/constants';
import { usePathname, useRouter } from '@/i18n';
import type { ProvinceSummaryRow } from '@/utils';
import { ProvinceTable } from './ProvinceTable';

type ProvinceSummaryProps = {
  rows: ProvinceSummaryRow[];
  payment: ProvincePaymentFilter;
};

// The province page (T-140, spec m4-sales.md Q-SAL-6): failed-delivery and return figures by
// recipient province. The payment filter is kept in the URL with the period; the server
// reads the rows for that URL.
export const ProvinceSummary = ({ rows, payment }: ProvinceSummaryProps) => {
  const t = useTranslations('ProvinceSummary');
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const handlePaymentChange = useCallback(
    (value: string) => {
      const next = new URLSearchParams(params.toString());
      next.set('payment', value);
      router.push(`${pathname}?${next.toString()}`);
    },
    [params, pathname, router],
  );

  const options = PROVINCE_PAYMENT_FILTERS.map(value => ({
    value,
    label: t(`payments.${value}`),
  }));

  return (
    <div className="flex flex-col gap-lg">
      <div className="flex flex-wrap items-end justify-between gap-md">
        <div className="flex flex-col gap-xs">
          <Heading level={1}>{t('title')}</Heading>
          <Text variant="muted" size="sm">
            {t('description')}
          </Text>
        </div>
        <Select
          aria-label={t('payment')}
          value={payment}
          onChange={handlePaymentChange}
          options={options}
          className="w-40"
        />
      </div>
      <Card>
        {rows.length === 0 ? (
          <Text variant="muted">{t('empty')}</Text>
        ) : (
          <ProvinceTable rows={rows} payment={payment} />
        )}
      </Card>
      <Text variant="muted" size="sm">
        {t('returnCostNote')}
      </Text>
      <Text variant="muted" size="sm">
        {t('note')}
      </Text>
    </div>
  );
};
