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
import { InventoryPagination } from '@/components/InventoryPagination';
import type { AbcProductsPage, Locale } from '@/types';
import { formatMoney, formatNumber } from '@/utils';

type AbcProductsProps = {
  page: AbcProductsPage;
};

// The ABC classification of the stock items (T-141): each item with its group, its share of the
// net revenue and its suggested action. The zero or negative revenue items are listed apart, one
// page at a time (the page and rows per page are in the URL, list-pagination rule).
export const AbcProducts = ({ page }: AbcProductsProps) => {
  const t = useTranslations('AbcProducts');
  const locale = useLocale() as Locale;

  return (
    <Card className="flex flex-col gap-md p-lg">
      <div className="flex flex-col gap-xs">
        <Heading level={2}>{t('title')}</Heading>
        <Text className="text-sm text-muted-foreground">
          {t('window', { from: page.from, to: page.to })}
        </Text>
        {page.isExtended && (
          <Text className="text-sm text-muted-foreground">
            {t('extended', { from: page.from })}
          </Text>
        )}
      </div>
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
                {t('columns.group')}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.revenue')}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.cumulative')}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.stock')}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.action')}
              </TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {page.rows.map(row => (
              <TableRow key={row.itemId}>
                <TableCell>{row.itemName}</TableCell>
                <TableCell>{row.group}</TableCell>
                <TableCell>{formatMoney(row.revenue, locale)}</TableCell>
                <TableCell>
                  {formatNumber(Math.round(row.cumulativeShare * 100), locale)}%
                </TableCell>
                <TableCell>{formatNumber(row.stock, locale)}</TableCell>
                <TableCell>{t(`actions.${row.action}`)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {page.excludedPaging.total > 0 && (
        <div className="flex flex-col gap-sm">
          <Heading level={3}>
            {t('excludedTitle', { count: page.excludedPaging.total })}
          </Heading>
          <Table className="w-full text-sm [&_td]:px-md [&_td]:py-sm [&_th]:px-md [&_th]:py-sm">
            <TableHead>
              <TableRow className="text-left text-muted-foreground">
                <TableHeaderCell scope="col">
                  {t('columns.product')}
                </TableHeaderCell>
                <TableHeaderCell scope="col">
                  {t('columns.revenue')}
                </TableHeaderCell>
                <TableHeaderCell scope="col">
                  {t('columns.stock')}
                </TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {page.excluded.map(row => (
                <TableRow key={row.itemId}>
                  <TableCell>{row.itemName}</TableCell>
                  <TableCell>{formatMoney(row.revenue, locale)}</TableCell>
                  <TableCell>{formatNumber(row.stock, locale)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <InventoryPagination
            paging={page.excludedPaging}
            pageParam="abcPage"
            pageSizeParam="abcPageSize"
          />
        </div>
      )}
    </Card>
  );
};
