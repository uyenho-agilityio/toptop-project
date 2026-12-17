'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import {
  useCallback,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { Button, Card } from '@/components/commons';
import { InventoryPagination } from '@/components/InventoryPagination';
import { ORDER_LIST_PAGE_SIZES } from '@/constants';
import { getOrderDetail } from '@/services';
import { Link, usePathname, useRouter } from '@/i18n';
import type { OrderListSearch } from '@/schemas';
import type {
  InventoryPaging,
  Locale,
  OrderDetail,
  OrderListPage,
  OrderListRow,
} from '@/types';
import { formatDateTime, formatMoney } from '@/utils';
import { OrderDetailPanel } from '@/components/OrderDetail';
import { OrderEditDialog } from './OrderEditDialog';
import { OrderListFilters } from './OrderListFilters';
import { orderListHref } from './urlParams';

type OrderListProps = {
  /** The page of order lines, loaded on the server for the URL's search, filters and sort. */
  page: OrderListPage;
  query: OrderListSearch;
  /** True for the Admin, who may change a hand-entered order from the list. */
  canEdit: boolean;
};

type SortKey = 'date' | 'quantity' | 'value';

// The rows per page and the range shown, as the footer reads them.
const pagingOf = ({
  total,
  page,
  pageSize,
}: OrderListPage): InventoryPaging => {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return { page, pageSize, pageCount, total, from, to };
};

// The order list (T-54, spec m4-sales.md, Q-SAL-10): one row per order line. The
// server sorts and slices the page; this table shows it and writes the sort to the URL.
export const OrderList = ({ page, query, canEdit }: OrderListProps) => {
  const t = useTranslations('OrderList');
  const locale = useLocale() as Locale;
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // A row saved from its edit dialog shows the new status and outcome at once, without
  // a reload of the page (the server has the same values on the next read).
  const [saved, setSaved] = useState<Record<string, Partial<OrderListRow>>>({});
  const [editing, setEditing] = useState<OrderListRow | null>(null);
  const rows = page.rows.map(row => ({ ...row, ...saved[row.lineId] }));

  // The side panel of the row clicked (T-55). The Edit button sits in a row too, so its
  // click is not a row open.
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const handleRowOpen = useCallback(
    (
      event:
        MouseEvent<HTMLTableRowElement> | KeyboardEvent<HTMLTableRowElement>,
    ) => {
      if ((event.target as HTMLElement).closest('button')) return;
      const orderId = event.currentTarget.dataset.orderId;
      if (!orderId) return;
      // The panel opens only with the full order in hand, never on an empty shell.
      getOrderDetail(orderId).then(
        loaded => {
          setDetail(loaded);
          setIsPanelOpen(true);
        },
        // A failed load leaves the panel closed rather than showing an empty shell.
        () => undefined,
      );
    },
    [setDetail, setIsPanelOpen],
  );
  const handleRowKeyDown = useCallback(
    (event: KeyboardEvent<HTMLTableRowElement>) => {
      if (event.key === 'Enter') handleRowOpen(event);
    },
    [handleRowOpen],
  );

  const handleSaved = (change: Pick<OrderListRow, 'status' | 'outcome'>) => {
    if (!editing) return;
    setSaved(current => ({ ...current, [editing.lineId]: change }));
  };

  // The sort state of a column, for screen readers (on its header cell).
  const ariaSort = (key: SortKey) => {
    if (query.sort !== key) return undefined;
    return query.dir === 'asc' ? 'ascending' : 'descending';
  };

  const sortHeader = (key: SortKey, label: string) => {
    const isActive = query.sort === key;
    const nextDirection = isActive && query.dir === 'desc' ? 'asc' : 'desc';
    const handleSort = () =>
      router.push(
        orderListHref(pathname, params, { sort: key, dir: nextDirection }),
      );
    return (
      <button type="button" onClick={handleSort} className="font-medium">
        {label}
      </button>
    );
  };

  return (
    <Card className="flex flex-col gap-md">
      <div className="flex justify-end">
        <Link
          href="/sales/provinces"
          className="text-sm font-medium text-primary"
        >
          {t('byProvince')}
        </Link>
      </div>
      <OrderListFilters query={query} />
      <div className="overflow-x-auto">
        <table className="w-full whitespace-nowrap text-sm [&_td]:px-md [&_td]:py-sm [&_th]:px-md [&_th]:py-sm [&_th]:text-center">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th scope="col">{t('columns.orderId')}</th>
              <th scope="col">{t('columns.platformShop')}</th>
              <th scope="col" aria-sort={ariaSort('date')}>
                {sortHeader('date', t('columns.date'))}
              </th>
              <th scope="col">{t('columns.productSku')}</th>
              <th scope="col" aria-sort={ariaSort('quantity')}>
                {sortHeader('quantity', t('columns.quantity'))}
              </th>
              <th scope="col">{t('columns.price')}</th>
              <th scope="col">{t('columns.discount')}</th>
              <th scope="col" aria-sort={ariaSort('value')}>
                {sortHeader('value', t('columns.value'))}
              </th>
              <th scope="col">{t('columns.status')}</th>
              <th scope="col">{t('columns.cancelReturn')}</th>
              {canEdit && <th scope="col">{t('columns.actions')}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr
                key={row.lineId}
                className="cursor-pointer border-t border-border hover:bg-muted"
                tabIndex={0}
                data-order-id={row.orderId}
                onClick={handleRowOpen}
                onKeyDown={handleRowKeyDown}
              >
                <td>{row.platformOrderId}</td>
                <td>{row.shopName}</td>
                <td>{formatDateTime(row.orderTime, locale)}</td>
                <td className="max-w-64 whitespace-normal">
                  <span className="block">{row.sku}</span>
                  <span className="block text-muted-foreground">
                    {row.productName ?? ''}
                  </span>
                </td>
                <td className="tabular-nums">{row.quantity}</td>
                <td className="tabular-nums">
                  {formatMoney(row.price, locale)}
                </td>
                <td className="tabular-nums">
                  {formatMoney(row.discount, locale)}
                </td>
                <td className="tabular-nums">
                  {formatMoney(row.value, locale)}
                </td>
                <td>{t(`statusText.${row.status}`)}</td>
                <td>
                  {row.outcome === 'valid'
                    ? '—'
                    : t(`outcomeText.${row.outcome}`)}
                </td>
                {canEdit && (
                  <td>
                    {row.source === 'manual' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setEditing(row)}
                      >
                        {t('edit')}
                      </Button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (
          <p className="py-lg text-center text-muted-foreground">
            {t('empty')}
          </p>
        )}
      </div>
      <InventoryPagination
        paging={pagingOf(page)}
        sizes={ORDER_LIST_PAGE_SIZES}
      />
      <OrderEditDialog
        row={editing}
        onOpenChange={isOpen => !isOpen && setEditing(null)}
        onSaved={handleSaved}
      />
      <OrderDetailPanel
        detail={detail}
        isOpen={isPanelOpen}
        onOpenChange={setIsPanelOpen}
      />
    </Card>
  );
};
