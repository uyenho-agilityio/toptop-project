import { useLocale, useTranslations } from 'next-intl';
import { PROVINCE_TOP_COUNT, type ProvincePaymentFilter } from '@/constants';
import {
  cn,
  formatMoney,
  formatNumber,
  type ProvinceSummaryRow,
} from '@/utils';
import type { Locale } from '@/types';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@/components/commons';

type ProvinceTableProps = {
  rows: ProvinceSummaryRow[];
  payment: ProvincePaymentFilter;
};

// A rate as a percent, or "not available yet" when the province has no order to take it from.
const percentOf = (value: number | null, locale: Locale, fallback: string) =>
  value === null
    ? fallback
    : new Intl.NumberFormat(locale, {
        style: 'percent',
        maximumFractionDigits: 1,
      }).format(value);

// A rate with its count, like "6,7% (2/30)"; "—" when there is no order to take it from.
const rateWithCount = (
  rate: number | null,
  count: number,
  total: number,
  locale: Locale,
  fallback: string,
) =>
  total === 0 || rate === null
    ? fallback
    : `${percentOf(rate, locale, fallback)} (${formatNumber(count, locale)}/${formatNumber(total, locale)})`;

// The first provinces are bold and the rest greyed out; the unknown row is greyed out too.
const isTop = (row: ProvinceSummaryRow) =>
  !row.isUnknown && row.rank !== null && row.rank <= PROVINCE_TOP_COUNT;

// The province rows of the province page (T-140). The COD and Prepaid split columns show only
// with "All"; a return cost waits for the settlement of its orders (count shown).
export const ProvinceTable = ({ rows, payment }: ProvinceTableProps) => {
  const t = useTranslations('ProvinceSummary');
  const locale = useLocale() as Locale;

  return (
    <Table className="w-full whitespace-nowrap text-sm [&_td]:px-md [&_td]:py-sm [&_th]:px-md [&_th]:py-sm [&_th]:text-center">
      <TableHead>
        <TableRow className="text-left text-muted-foreground">
          <TableHeaderCell scope="col">{t('columns.rank')}</TableHeaderCell>
          <TableHeaderCell scope="col">{t('columns.province')}</TableHeaderCell>
          <TableHeaderCell scope="col">{t('columns.orders')}</TableHeaderCell>
          <TableHeaderCell scope="col">
            {t('columns.failedRate')}
          </TableHeaderCell>
          {payment === 'all' && (
            <>
              <TableHeaderCell scope="col">
                {t('columns.codRate')}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.prepaidRate')}
              </TableHeaderCell>
            </>
          )}
          <TableHeaderCell scope="col">
            {t('columns.returnRate')}
          </TableHeaderCell>
          <TableHeaderCell scope="col">
            {t('columns.returnCost')}
          </TableHeaderCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {rows.map(row => (
          <TableRow
            key={row.province ?? 'unknown'}
            className={cn(
              'border-t border-border',
              isTop(row) ? 'font-semibold' : 'text-muted-foreground',
            )}
          >
            <TableCell className="text-center">{row.rank ?? '—'}</TableCell>
            <TableCell>
              {row.isUnknown ? t('unknownProvince') : row.province}
            </TableCell>
            <TableCell className="text-center">
              {formatNumber(row.orders, locale)}
            </TableCell>
            <TableCell className="text-center">
              {percentOf(row.failedDeliveryRate, locale, t('notAvailable'))}
            </TableCell>
            {payment === 'all' && (
              <>
                <TableCell className="text-center">
                  {rateWithCount(
                    row.failedDeliveryRateCod,
                    row.failedDeliveryCountCod,
                    row.codOrders,
                    locale,
                    '—',
                  )}
                </TableCell>
                <TableCell className="text-center">
                  {rateWithCount(
                    row.failedDeliveryRatePrepaid,
                    row.failedDeliveryCountPrepaid,
                    row.prepaidOrders,
                    locale,
                    '—',
                  )}
                </TableCell>
              </>
            )}
            <TableCell className="text-center">
              {rateWithCount(
                row.returnRate,
                row.returnCount,
                row.orders,
                locale,
                t('notAvailable'),
              )}
            </TableCell>
            <TableCell className="text-center">
              {row.returnCostOrders === 0
                ? '—'
                : row.returnCost === null
                  ? t('notSettled', {
                      count: formatNumber(row.returnCostMissingOrders, locale),
                    })
                  : formatMoney(row.returnCost, locale)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};
