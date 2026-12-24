'use client';

import { useLocale, useTranslations } from 'next-intl';
import {
  Card,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@/components/commons';
import { InventoryPagination } from '@/components/InventoryPagination';
import type { FeeCheckPage, FeeCheckRow, Locale } from '@/types';
import { formatMoney } from '@/utils';

type FeeCheckProps = {
  /** The flagged orders of the period, loaded on the server (Admin only). */
  page: FeeCheckPage;
};

// The fee check list (T-144, spec m4-finance Q-FEE-2). Each row shows the expected and the actual
// amount, the difference and the line that differs most. Money is shown as the platform reports it.
export const FeeCheck = ({ page }: FeeCheckProps) => {
  const t = useTranslations('FeeCheck');
  const locale = useLocale() as Locale;

  return (
    <Card>
      <p>{t('hint')}</p>
      {page.unavailable > 0 && <p>{t('notAvailable')}</p>}
      {page.rows.length === 0 ? (
        page.unavailable === 0 && <p>{t('empty')}</p>
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell>{t('columns.order')}</TableHeaderCell>
              <TableHeaderCell>{t('columns.check')}</TableHeaderCell>
              <TableHeaderCell>{t('columns.expected')}</TableHeaderCell>
              <TableHeaderCell>{t('columns.actual')}</TableHeaderCell>
              <TableHeaderCell>{t('columns.difference')}</TableHeaderCell>
              <TableHeaderCell>{t('columns.line')}</TableHeaderCell>
              <TableHeaderCell>{t('columns.weight')}</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {page.rows.map(row => (
              <FeeCheckRowView
                key={`${row.platformOrderId}-${row.check}`}
                row={row}
                locale={locale}
              />
            ))}
          </TableBody>
        </Table>
      )}
      <InventoryPagination paging={page.paging} />
    </Card>
  );
};

type FeeCheckRowViewProps = { row: FeeCheckRow; locale: Locale };

const FeeCheckRowView = ({ row, locale }: FeeCheckRowViewProps) => {
  const t = useTranslations('FeeCheck');
  return (
    <TableRow>
      <TableCell>{row.platformOrderId}</TableCell>
      <TableCell>{t(`checks.${row.check}`)}</TableCell>
      <TableCell>{formatMoney(row.expected, locale)}</TableCell>
      <TableCell>{formatMoney(row.actual, locale)}</TableCell>
      <TableCell>{formatMoney(row.difference, locale)}</TableCell>
      <TableCell>{t(`lines.${row.topLine}`)}</TableCell>
      <TableCell>
        {row.weightKg === null ? '—' : `${row.weightKg} kg`}
      </TableCell>
    </TableRow>
  );
};
