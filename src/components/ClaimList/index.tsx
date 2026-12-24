'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from '@/i18n';
import { useEffect, useRef, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@/components/commons';
import { InventoryPagination } from '@/components/InventoryPagination';
import { ClaimCopyDialog } from './ClaimCopyDialog';
import { ClaimWindowForm } from './ClaimWindowForm';
import {
  CLAIM_KINDS,
  CLAIM_PAGE_SIZES,
  CLAIM_PAYMENTS,
  CLAIM_TABS,
  SHOP_PLATFORM_LABELS,
  SHOP_PLATFORMS,
  type ShopPlatformCode,
  type ClaimKind,
  type ClaimPayment,
  type ClaimTab,
} from '@/constants';
import { Link, usePathname } from '@/i18n';
import type { ClaimListSearch } from '@/schemas';
import { markClaim } from '@/services';
import type {
  ClaimListPage,
  ClaimRow,
  ClaimWindows,
  InventoryPaging,
  Locale,
} from '@/types';
import { cn, formatDateTime, formatMoney } from '@/utils';

type ClaimListProps = {
  /** The page of claim rows, loaded on the server for the URL's tab, search and filters. */
  page: ClaimListPage;
  query: ClaimListSearch;
  /** The Response window of each platform, in hours. */
  windows: ClaimWindows;
  /** True for the Admin, who may mark a claim and change the Response window. */
  canEdit: boolean;
};

// The platform filter: All, then each platform (Q-CLM-8 filters by platform in the URL).
const PLATFORM_CHIPS: { platform?: ShopPlatformCode; label: string }[] = [
  { label: 'all' },
  ...SHOP_PLATFORMS.map(platform => ({
    platform,
    label: SHOP_PLATFORM_LABELS[platform],
  })),
];

// The rows and range shown, as the footer reads them.
const pagingOf = ({
  total,
  page,
  pageSize,
}: ClaimListPage): InventoryPaging => {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return { page, pageSize, pageCount, total, from, to };
};

// The URL of the list with some params changed; a default param is left out.
const claimHref = (
  pathname: string,
  query: ClaimListSearch,
  changes: Partial<ClaimListSearch>,
) => {
  const merged = { ...query, ...changes };
  const params = new URLSearchParams();
  params.set('tab', merged.tab);
  if (merged.kind !== 'all') params.set('kind', merged.kind);
  if (merged.payment !== 'all') params.set('payment', merged.payment);
  if (merged.platform) params.set('platform', merged.platform);
  if (merged.q) params.set('q', merged.q);
  if (merged.from) params.set('from', merged.from);
  if (merged.to) params.set('to', merged.to);
  if (merged.page !== 1) params.set('page', String(merged.page));
  if (merged.pageSize !== 20) params.set('pageSize', String(merged.pageSize));
  return `${pathname}?${params.toString()}`;
};

// The time left of a claim, as the countdown the row shows (Q-CLM-1).
const CountdownLabel = ({ row }: { row: ClaimRow }) => {
  const t = useTranslations('ClaimList');
  const hours = Math.round(Math.abs(row.hoursLeft));
  return (
    <span className={cn('text-sm', row.overdue && 'text-red-600')}>
      {row.overdue ? t('overdueBy', { hours }) : t('hoursLeft', { hours })}
    </span>
  );
};

// The claim list (T-143, spec m4-sales Q-CLM-1 to Q-CLM-8): tabs and filters from the URL,
// countdown per order, the net shipping loss (not available yet), the copy message, and the
// Admin's claimed mark and Response window.
export const ClaimList = ({
  page,
  query,
  windows,
  canEdit,
}: ClaimListProps) => {
  const t = useTranslations('ClaimList');
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const router = useRouter();
  const [openRow, setOpenRow] = useState<ClaimRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The copy panel sits above the table; opening a row brings it into view.
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (openRow)
      panelRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [openRow]);

  const toggleClaimed = async (row: ClaimRow) => {
    setError(null);
    try {
      await markClaim(row.orderId, !row.claimed);
      router.refresh();
    } catch {
      setError(t('markFailed'));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <nav className="flex flex-wrap gap-2" aria-label={t('tabsLabel')}>
        {CLAIM_TABS.map((tab: ClaimTab) => (
          <Link
            key={tab}
            href={claimHref(pathname, query, { tab, page: 1 })}
            className={cn(
              'rounded-md border px-3 py-1 text-sm',
              query.tab === tab && 'font-semibold',
            )}
          >
            {`${t(`tabs.${tab}`)} (${page.counts[tab]})`}
          </Link>
        ))}
      </nav>

      <div className="flex flex-wrap gap-2">
        {CLAIM_KINDS.map((kind: ClaimKind) => (
          <Link
            key={kind}
            href={claimHref(pathname, query, { kind, page: 1 })}
            className={cn(
              'rounded-md border px-2 py-1 text-sm',
              query.kind === kind && 'font-semibold',
            )}
          >
            {t(`kinds.${kind}`)}
          </Link>
        ))}
        {CLAIM_PAYMENTS.map((payment: ClaimPayment) => (
          <Link
            key={payment}
            href={claimHref(pathname, query, { payment, page: 1 })}
            className={cn(
              'rounded-md border px-2 py-1 text-sm',
              query.payment === payment && 'font-semibold',
            )}
          >
            {t(`payments.${payment}`)}
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {PLATFORM_CHIPS.map(chip => (
          <Link
            key={chip.label}
            href={claimHref(pathname, query, {
              platform: chip.platform,
              page: 1,
            })}
            className={cn(
              'rounded-md border px-2 py-1 text-sm',
              query.platform === chip.platform && 'font-semibold',
            )}
          >
            {chip.platform ? chip.label : t('platforms.all')}
          </Link>
        ))}
      </div>

      <form method="get" action={pathname} className="flex flex-wrap gap-2">
        <input type="hidden" name="tab" value={query.tab} />
        <input type="hidden" name="kind" value={query.kind} />
        <input type="hidden" name="payment" value={query.payment} />
        {query.platform && (
          <input type="hidden" name="platform" value={query.platform} />
        )}
        <label className="flex items-center gap-1 text-sm">
          {t('fromDate')}
          <input
            type="date"
            name="from"
            defaultValue={query.from ?? ''}
            className="rounded-md border px-2 py-1 text-sm"
          />
        </label>
        <label className="flex items-center gap-1 text-sm">
          {t('toDate')}
          <input
            type="date"
            name="to"
            defaultValue={query.to ?? ''}
            className="rounded-md border px-2 py-1 text-sm"
          />
        </label>
        <input
          name="q"
          defaultValue={query.q}
          placeholder={t('searchPlaceholder')}
          className="rounded-md border px-3 py-1 text-sm"
        />
        <Button type="submit" variant="secondary">
          {t('search')}
        </Button>
      </form>

      {openRow && (
        <div ref={panelRef}>
          <ClaimCopyDialog row={openRow} onClose={() => setOpenRow(null)} />
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {page.rows.length === 0 ? (
        <Card>
          <p className="text-sm">{t('empty')}</p>
        </Card>
      ) : (
        <Table>
          <TableHead>
            <TableRow>
              <TableHeaderCell>{t('columns.order')}</TableHeaderCell>
              <TableHeaderCell>{t('columns.shop')}</TableHeaderCell>
              <TableHeaderCell>{t('columns.type')}</TableHeaderCell>
              <TableHeaderCell>{t('columns.reason')}</TableHeaderCell>
              <TableHeaderCell>{t('columns.value')}</TableHeaderCell>
              <TableHeaderCell>{t('columns.timeLeft')}</TableHeaderCell>
              <TableHeaderCell>{t('columns.loss')}</TableHeaderCell>
              <TableHeaderCell>{t('columns.claim')}</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {page.rows.map(row => (
              <TableRow key={row.orderId}>
                <TableCell>
                  <span className="block">{row.platformOrderId}</span>
                  {row.sku && <span className="block text-xs">{row.sku}</span>}
                </TableCell>
                <TableCell>
                  {`${row.shopName} (${SHOP_PLATFORM_LABELS[row.platform]})`}
                </TableCell>
                <TableCell>{t(`kinds.${row.kind}`)}</TableCell>
                <TableCell>{row.reason ?? '-'}</TableCell>
                <TableCell>{formatMoney(row.value, locale)}</TableCell>
                <TableCell>
                  <CountdownLabel row={row} />
                  <span className="block text-xs">
                    {t('startLabel', {
                      start: formatDateTime(row.startAt, locale),
                      source: row.startFromOrderTime
                        ? t('startFromOrderTime')
                        : t('startFromCancelTime'),
                    })}
                  </span>
                </TableCell>
                <TableCell>
                  {row.kind === 'failed_delivery' && row.paymentMethod === 'cod'
                    ? t('notAvailableYet')
                    : '-'}
                </TableCell>
                <TableCell>
                  <div className="flex flex-col gap-1">
                    {row.claimed && <Badge>{t('claimed')}</Badge>}
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setOpenRow(row)}
                    >
                      {t('copyMessage')}
                    </Button>
                    {canEdit && (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => toggleClaimed(row)}
                      >
                        {row.claimed ? t('unmark') : t('markClaimed')}
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <InventoryPagination paging={pagingOf(page)} sizes={CLAIM_PAGE_SIZES} />

      {canEdit && <ClaimWindowForm windows={windows} />}
    </div>
  );
};
