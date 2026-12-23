import { useLocale, useTranslations } from 'next-intl';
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
import type { Locale, SlowProductsPage } from '@/types';
import { formatMoney, formatNumber } from '@/utils';

type SlowProductsProps = {
  page: SlowProductsPage;
};

// The slow-selling base items (T-52, plan R2): each item with the reasons it is slow, its
// figures for the 30-day window and the prior 30 days, and its stock cover.
export const SlowProducts = ({ page }: SlowProductsProps) => {
  const t = useTranslations('SlowProducts');
  const locale = useLocale() as Locale;

  return (
    <Card className="flex flex-col gap-md p-lg">
      <Heading level={2}>{t('title')}</Heading>
      {page.rows.length === 0 ? (
        <Text>{t('empty')}</Text>
      ) : (
        <Table className="w-full text-sm [&_td]:px-md [&_td]:py-sm [&_th]:px-md [&_th]:py-sm">
          <TableHead>
            <TableRow className="text-left text-muted-foreground">
              <TableHeaderCell scope="col">
                {t('columns.product')}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.reasons')}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.orders')}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.revenueNow')}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.revenuePrior')}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.stock')}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.cover')}
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {page.rows.map(row => (
              <TableRow key={row.itemId}>
                <TableCell>{row.itemName}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-xs">
                    {row.reasons.map(reason => (
                      <span key={reason} className="rounded-md bg-muted px-sm">
                        {t(`reasons.${reason}`)}
                      </span>
                    ))}
                  </div>
                </TableCell>
                <TableCell>{formatNumber(row.ordersNow, locale)}</TableCell>
                <TableCell>{formatMoney(row.revenueNow, locale)}</TableCell>
                <TableCell>{formatMoney(row.revenuePrior, locale)}</TableCell>
                <TableCell>{formatNumber(row.stock, locale)}</TableCell>
                <TableCell>
                  {row.daysOfCover === null
                    ? t('noSales')
                    : formatNumber(Math.round(row.daysOfCover), locale)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  );
};
