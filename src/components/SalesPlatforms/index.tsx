'use client';

import { useLocale, useTranslations } from 'next-intl';
import { type MouseEvent, useCallback, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Card,
  Heading,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Text,
} from '@/components/commons';
import type {
  Locale,
  PlatformComparisonRow,
  SalesByItemPage,
  SalesByItemRow,
} from '@/types';
import { formatMoney, formatMoneyCompact, formatNumber } from '@/utils';

type SalesPlatformsProps = {
  page: SalesByItemPage;
};

// A money figure, or "not available yet" when the engine does not know it (never 0).
const moneyOrFallback = (
  value: number | null,
  locale: Locale,
  fallback: string,
) => (value === null ? fallback : formatMoney(value, locale));

// A rate as a percent, or the fallback when it is not known.
const percentOrFallback = (
  value: number | null,
  locale: Locale,
  fallback: string,
) =>
  value === null
    ? fallback
    : new Intl.NumberFormat(locale, {
        style: 'percent',
        maximumFractionDigits: 1,
      }).format(value);

// The Platforms tab (T-50): sales by inventory item and the platform comparison. A click on an
// item filters the table and the chart to that item; a click again clears the filter.
export const SalesPlatforms = ({ page }: SalesPlatformsProps) => {
  const t = useTranslations('SalesPlatforms');
  const locale = useLocale() as Locale;
  const fallback = t('notAvailable');
  const [selected, setSelected] = useState<string | null>(null);
  const selectedKey = (row: SalesByItemRow) => row.itemId ?? row.itemName;

  const handleSelect = useCallback(
    (key: string) => setSelected(current => (current === key ? null : key)),
    [],
  );

  const handleClearFilter = useCallback(() => setSelected(null), []);

  // The chart and the item buttons carry their key in data-key, so one handler serves them all.
  const handleItemClick = useCallback(
    (event: MouseEvent<HTMLElement>) => {
      const key = event.currentTarget.dataset.key;
      if (key) handleSelect(key);
    },
    [handleSelect],
  );

  const handleBarClick = useCallback(
    (entry: { payload?: { key?: string } }) => {
      if (entry.payload?.key) handleSelect(entry.payload.key);
    },
    [handleSelect],
  );

  const visible =
    selected === null
      ? page.items
      : page.items.filter(row => selectedKey(row) === selected);
  const chartData = page.items.map(row => ({
    key: selectedKey(row),
    name: row.itemName,
    revenue: row.revenue,
  }));

  return (
    <div className="flex flex-col gap-lg">
      <Card className="flex flex-col gap-md p-lg">
        <Heading level={2}>{t('itemsTitle')}</Heading>
        {selected !== null && (
          <div className="flex items-center gap-sm text-sm">
            <Text>{`${t('filteredTo')}: ${selected}`}</Text>
            <button
              type="button"
              className="underline"
              onClick={handleClearFilter}
            >
              {t('clearFilter')}
            </button>
          </div>
        )}
        <div className="h-64 w-full" aria-label={t('chartTitle')}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="name"
                tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                tickLine={false}
                axisLine={{ stroke: 'var(--border)' }}
              />
              <YAxis
                width={72}
                tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={value =>
                  formatMoneyCompact(Number(value), locale)
                }
              />
              <Tooltip
                formatter={value => formatMoney(Number(value), locale)}
              />
              <Bar
                dataKey="revenue"
                name={t('columns.revenue')}
                fill="var(--chart-1)"
                radius={[4, 4, 0, 0]}
                onClick={handleBarClick}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <Table className="w-full whitespace-nowrap text-sm [&_td]:px-md [&_td]:py-sm [&_th]:px-md [&_th]:py-sm">
          <TableHead>
            <TableRow className="text-left text-muted-foreground">
              <TableHeaderCell scope="col">{t('columns.item')}</TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.units')}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.revenue')}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.platformFees')}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.costOfGoods')}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.returnCost')}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.adSpend')}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {`${t('columns.profit')} (${t('beforeAds')})`}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.margin')}
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {visible.map(row => (
              <TableRow key={selectedKey(row)}>
                <TableCell>
                  <button
                    type="button"
                    aria-pressed={selected === selectedKey(row)}
                    data-key={selectedKey(row)}
                    onClick={handleItemClick}
                    className="text-left underline-offset-2 hover:underline"
                  >
                    {row.itemName}
                  </button>
                </TableCell>
                <TableCell>{formatNumber(row.units, locale)}</TableCell>
                <TableCell>{formatMoney(row.revenue, locale)}</TableCell>
                <TableCell>
                  {moneyOrFallback(row.platformFees, locale, fallback)}
                </TableCell>
                <TableCell>
                  {moneyOrFallback(row.costOfGoods, locale, fallback)}
                </TableCell>
                <TableCell>
                  {moneyOrFallback(row.returnCost, locale, fallback)}
                </TableCell>
                {/* No ads file is imported yet, so the ad spend of an item is not known. */}
                <TableCell>{fallback}</TableCell>
                <TableCell>
                  {moneyOrFallback(row.profit, locale, fallback)}
                </TableCell>
                <TableCell>
                  {percentOrFallback(row.margin, locale, fallback)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      {page.platforms.length >= 2 && (
        <Card className="flex flex-col gap-md p-lg">
          <Heading level={2}>{t('platformsTitle')}</Heading>
          <PlatformTable rows={page.platforms} />
        </Card>
      )}
    </div>
  );
};

type PlatformTableProps = {
  rows: PlatformComparisonRow[];
};

// The platform comparison: one row per platform (spec Q-SAL-5).
const PlatformTable = ({ rows }: PlatformTableProps) => {
  const t = useTranslations('SalesPlatforms');
  const locale = useLocale() as Locale;
  const fallback = t('notAvailable');

  return (
    <Table className="w-full whitespace-nowrap text-sm [&_td]:px-md [&_td]:py-sm [&_th]:px-md [&_th]:py-sm">
      <TableHead>
        <TableRow className="text-left text-muted-foreground">
          <TableHeaderCell scope="col">
            {t('platformColumns.platform')}
          </TableHeaderCell>
          <TableHeaderCell scope="col">
            {t('platformColumns.orders')}
          </TableHeaderCell>
          <TableHeaderCell scope="col">
            {t('platformColumns.averageOrderValue')}
          </TableHeaderCell>
          <TableHeaderCell scope="col">
            {t('platformColumns.cancelRate')}
          </TableHeaderCell>
          <TableHeaderCell scope="col">
            {t('platformColumns.returnRate')}
          </TableHeaderCell>
          <TableHeaderCell scope="col">
            {t('platformColumns.failedRate')}
          </TableHeaderCell>
          <TableHeaderCell scope="col">
            {t('platformColumns.feeRate')}
          </TableHeaderCell>
          <TableHeaderCell scope="col">
            {t('platformColumns.costOfGoodsRate')}
          </TableHeaderCell>
          <TableHeaderCell scope="col">
            {t('platformColumns.contribution')}
          </TableHeaderCell>
          <TableHeaderCell scope="col">
            {t('platformColumns.contributionMargin')}
          </TableHeaderCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map(row => (
          <TableRow key={row.platform}>
            <TableCell>{t(`platforms.${row.platform}`)}</TableCell>
            <TableCell>{formatNumber(row.orders, locale)}</TableCell>
            <TableCell>
              {moneyOrFallback(row.averageOrderValue, locale, fallback)}
            </TableCell>
            <TableCell>
              {percentOrFallback(row.cancelRate, locale, fallback)}
            </TableCell>
            <TableCell>
              {percentOrFallback(row.returnRate, locale, fallback)}
            </TableCell>
            <TableCell>
              {percentOrFallback(row.failedDeliveryRate, locale, fallback)}
            </TableCell>
            <TableCell>
              {percentOrFallback(row.feeRate, locale, fallback)}
            </TableCell>
            <TableCell>
              {percentOrFallback(row.costOfGoodsRate, locale, fallback)}
            </TableCell>
            <TableCell>
              {moneyOrFallback(row.contributionProfit, locale, fallback)}
            </TableCell>
            <TableCell>
              {percentOrFallback(row.contributionMargin, locale, fallback)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};
