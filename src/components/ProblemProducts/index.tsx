'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useCallback, useId, type ChangeEvent } from 'react';
import {
  Card,
  Heading,
  Input,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Text,
} from '@/components/commons';
import { usePathname, useRouter } from '@/i18n';
import type { Locale, ProblemProductsPage } from '@/types';
import { ReasonText } from './reason-text';
import { addDays, FIRST_SLOW_AS_OF, formatMoney, formatNumber } from '@/utils';

type ProblemProductsProps = {
  page: ProblemProductsPage;
  // The day the windows end on (yyyy-mm-dd), from the URL or today.
  asOf: string;
  // Today (yyyy-mm-dd): the latest day that can be chosen.
  today: string;
};

// The products with problems (T-53): each product with its reasons, its figures for the 30 days up
// to the chosen day and the 30 days before, and its stock cover. The day is in the URL (`asOf`).
export const ProblemProducts = ({
  page,
  asOf,
  today,
}: ProblemProductsProps) => {
  const t = useTranslations('ProblemProducts');
  const locale = useLocale() as Locale;
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const dayId = useId();

  const handleDayChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const day = event.target.value;
      // Typing a year passes through partly typed days: only a complete, real day moves the page.
      if (day < FIRST_SLOW_AS_OF || day > today) return;
      const next = new URLSearchParams(params.toString());
      next.set('asOf', day);
      router.push(`${pathname}?${next.toString()}`);
    },
    [params, pathname, router, today],
  );

  const windows = {
    from: addDays(asOf, -29),
    to: asOf,
    priorFrom: addDays(asOf, -59),
    priorTo: addDays(asOf, -30),
  };

  return (
    <Card className="flex flex-col gap-md p-lg">
      <div className="flex flex-wrap items-end justify-between gap-md">
        <div className="flex flex-col gap-xs">
          <Heading level={2}>{t('title')}</Heading>
          <Text className="text-sm text-muted-foreground">
            {t('window', windows)}
          </Text>
        </div>
        <div className="flex flex-col gap-xs text-sm">
          <label htmlFor={dayId} className="text-muted-foreground">
            {t('asOf')}
          </label>
          <Input
            id={dayId}
            type="date"
            value={asOf}
            max={today}
            onChange={handleDayChange}
            className="w-44"
          />
        </div>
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
                {t('columns.reasons')}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.placed')}
              </TableHeaderCell>
              <TableHeaderCell scope="col">
                {t('columns.ended')}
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
                  <div className="flex flex-col gap-xs">
                    {row.reasons.map(reason => (
                      <span key={reason} className="rounded-md bg-muted px-sm">
                        <ReasonText row={row} reason={reason} />
                      </span>
                    ))}
                  </div>
                </TableCell>
                <TableCell>{formatNumber(row.placedNow, locale)}</TableCell>
                <TableCell>{formatNumber(row.endedNow, locale)}</TableCell>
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
