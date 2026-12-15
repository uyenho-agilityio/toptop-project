'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useCallback } from 'react';
import { Heading, Select, Text } from '@/components/commons';
import { InventoryPagination } from '@/components/InventoryPagination';
import { usePathname, useRouter } from '@/i18n';
import { useFormat, useSupplierAnalysis } from '@/hooks';
import { FigureCard } from './FigureCard';
import { LatestPurchasesTable } from './LatestPurchasesTable';
import { PriceHistoryTable } from './PriceHistoryTable';
import { SupplierTable } from './SupplierTable';

// The Analysis tab of the Suppliers module (T-81, spec m3-suppliers "Analysis"). The figures
// and the three lists come from the server for the period and paging in the URL. A User
// without the Suppliers permission gets no figures, so this shows nothing (Q-PERM-2, Q-PERM-3).
export const SupplierAnalysis = () => {
  const t = useTranslations('SupplierAnalysis');
  const { formatMoney, formatRangeLabel } = useFormat();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const search = params.toString() ? `?${params.toString()}` : '';
  const { analysis, isDenied } = useSupplierAnalysis(search);
  const chosenItem = params.get('item') ?? '';

  const handleItemChange = useCallback(
    (value: string) => {
      // A new item starts the price history again on its first page.
      const next = new URLSearchParams(params.toString());
      next.delete('historyPage');
      if (value) next.set('item', value);
      else next.delete('item');
      router.push(`${pathname}?${next.toString()}`);
    },
    [params, pathname, router],
  );

  if (isDenied || analysis === null) return null;

  const { figures } = analysis;
  const itemOptions = [
    { value: '', label: t('noItem') },
    ...analysis.items.map(item => ({
      value: item.skuId,
      label: `${item.name} (${item.code})`,
    })),
  ];

  return (
    <section aria-label={t('title')} className="flex flex-col gap-lg">
      <div className="flex flex-col gap-xs">
        <Heading level={2}>{t('title')}</Heading>
        <Text variant="muted">
          {t('period', { range: formatRangeLabel(analysis.range) })}
        </Text>
      </div>

      <div className="grid gap-md md:grid-cols-2 xl:grid-cols-5">
        <FigureCard
          label={t('figures.purchaseValue')}
          value={formatMoney(figures.purchaseValue.amount)}
          count={t('records', { count: figures.purchaseValue.count })}
          explanation={t('explain.purchaseValue')}
        />
        <FigureCard
          label={t('figures.incoming')}
          value={formatMoney(figures.incoming.amount)}
          count={t('records', { count: figures.incoming.count })}
          explanation={t('explain.incoming')}
        />
        <FigureCard
          label={t('figures.owed')}
          value={formatMoney(figures.owed.amount)}
          count={t('records', { count: figures.owed.count })}
          explanation={t('explain.owed')}
        />
        <FigureCard
          label={t('figures.dueSoon')}
          value={formatMoney(figures.dueSoon.amount)}
          count={t('records', { count: figures.dueSoon.count })}
          explanation={t('explain.dueSoon')}
        />
        <FigureCard
          label={t('figures.overdue')}
          value={formatMoney(figures.overdue.amount)}
          count={t('records', { count: figures.overdue.count })}
          explanation={t('explain.overdue')}
          isWarning={figures.overdue.amount > 0}
        />
      </div>

      <div className="flex flex-col gap-sm">
        <Heading level={3}>{t('suppliers')}</Heading>
        <SupplierTable rows={analysis.suppliers.rows} />
        <InventoryPagination
          paging={analysis.suppliers.paging}
          pageParam="supplierPage"
          pageSizeParam="supplierPageSize"
        />
      </div>

      <div className="flex flex-col gap-sm">
        <Heading level={3}>{t('history')}</Heading>
        <Select
          aria-label={t('item')}
          value={chosenItem}
          onChange={handleItemChange}
          options={itemOptions}
          className="w-72"
        />
        {analysis.history === null ? (
          <Text variant="muted">{t('chooseItem')}</Text>
        ) : (
          <>
            <PriceHistoryTable rows={analysis.history.rows} />
            <InventoryPagination
              paging={analysis.history.paging}
              pageParam="historyPage"
              pageSizeParam="historyPageSize"
            />
          </>
        )}
      </div>

      <div className="flex flex-col gap-sm">
        <Heading level={3}>{t('latest')}</Heading>
        <LatestPurchasesTable rows={analysis.latest.rows} />
        <InventoryPagination
          paging={analysis.latest.paging}
          pageParam="latestPage"
          pageSizeParam="latestPageSize"
        />
      </div>
    </section>
  );
};
