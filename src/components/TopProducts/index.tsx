'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useCallback, useId } from 'react';
import {
  Card,
  Heading,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Text,
} from '@/components/commons';
import { topProductsSearchSchema } from '@/schemas';
import { usePathname, useRouter } from '@/i18n';
import type { Locale, TopProductRow, TopProductsPage } from '@/types';
import { formatMoney, formatNumber } from '@/utils';

type TopProductsProps = {
  page: TopProductsPage;
};

const SIZE_OPTIONS = [
  { value: '5', label: '5' },
  { value: '10', label: '10' },
  { value: '20', label: '20' },
];

// The product cell: the product name, then its platform SKU and shop in a smaller line.
const ProductCell = ({ row }: { row: TopProductRow }) => (
  <div className="flex flex-col">
    <span>{row.productName}</span>
    <span className="text-xs text-muted-foreground">{row.sku}</span>
    <span className="text-xs text-muted-foreground">{row.shopName}</span>
  </div>
);

// The top-selling products (T-51): the top N by net revenue and by quantity, side by side.
// N is in the URL (`top`, 5, 10 or 20) and the page loads the lists for it from the server.
export const TopProducts = ({ page }: TopProductsProps) => {
  const t = useTranslations('TopProducts');
  const locale = useLocale() as Locale;
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const sizeId = useId();
  const { top } = topProductsSearchSchema.parse({
    top: params.get('top') ?? undefined,
  });

  const handleSizeChange = useCallback(
    (value: string) => {
      const next = new URLSearchParams(params.toString());
      next.set('top', value);
      router.push(`${pathname}?${next.toString()}`);
    },
    [params, pathname, router],
  );

  const isEmpty = page.byRevenue.length === 0 && page.byQuantity.length === 0;

  return (
    <Card className="flex flex-col gap-md p-lg">
      <div className="flex flex-wrap items-center justify-between gap-md">
        <Heading level={2}>{t('title')}</Heading>
        <div className="flex items-center gap-sm text-sm">
          <label htmlFor={sizeId} className="text-muted-foreground">
            {t('rowsToShow')}
          </label>
          <Select
            id={sizeId}
            aria-label={t('rowsToShow')}
            value={String(top)}
            onChange={handleSizeChange}
            options={SIZE_OPTIONS}
            className="w-20"
          />
        </div>
      </div>
      {isEmpty ? (
        <Text>{t('empty')}</Text>
      ) : (
        <div className="grid gap-lg md:grid-cols-2">
          <section className="flex flex-col gap-sm">
            <Heading level={3}>{t('byRevenue')}</Heading>
            <Table className="w-full text-sm [&_td]:px-md [&_td]:py-sm [&_th]:px-md [&_th]:py-sm">
              <TableHead>
                <TableRow className="text-left text-muted-foreground">
                  <TableHeaderCell scope="col">
                    {t('columns.product')}
                  </TableHeaderCell>
                  <TableHeaderCell scope="col">
                    {t('columns.revenue')}
                  </TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {page.byRevenue.map(row => (
                  <TableRow key={row.key}>
                    <TableCell>
                      <ProductCell row={row} />
                    </TableCell>
                    <TableCell>{formatMoney(row.revenue, locale)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>
          <section className="flex flex-col gap-sm">
            <Heading level={3}>{t('byQuantity')}</Heading>
            <Table className="w-full text-sm [&_td]:px-md [&_td]:py-sm [&_th]:px-md [&_th]:py-sm">
              <TableHead>
                <TableRow className="text-left text-muted-foreground">
                  <TableHeaderCell scope="col">
                    {t('columns.product')}
                  </TableHeaderCell>
                  <TableHeaderCell scope="col">
                    {t('columns.quantity')}
                  </TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {page.byQuantity.map(row => (
                  <TableRow key={row.key}>
                    <TableCell>
                      <ProductCell row={row} />
                    </TableCell>
                    <TableCell>{formatNumber(row.quantity, locale)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>
        </div>
      )}
    </Card>
  );
};
