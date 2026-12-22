'use client';

import { ExpirySettingForm } from '@/components/ExpirySettingForm';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useState } from 'react';
import {
  Button,
  Card,
  Heading,
  Table,
  TableBody,
  TableHead,
  TableHeaderCell,
  TableRow,
  Text,
} from '@/components/commons';
import { InventoryItemDialog } from '@/components/InventoryItemDialog';
import {
  listStockMovements,
  type StockHistoryPage,
  updateInventoryItem,
} from '@/services';
import type {
  InventoryItemView,
  InventoryListFilter,
  InventoryListPage,
} from '@/types';
import { cn } from '@/utils';
import { StockEntryDialog } from '@/components/StockEntryDialog';
import { InventoryCard } from './InventoryCard';
import { InventoryPagination } from '@/components/InventoryPagination';
import { InventoryFilters } from './InventoryFilters';
import { InventoryRow } from './InventoryRow';
import { ItemLotsDialog } from '@/components/ItemLotsDialog';
import { StockHistory } from '@/components/StockHistory';
import { Dialog, DialogContent } from '@/components/ui';

type InventoryListProps = {
  /** The items and categories, loaded on the server for the filter in the URL. */
  page: InventoryListPage;
  filter: InventoryListFilter;
  /** True for the Admin, who adds, edits and deactivates; a User only views. */
  canEdit: boolean;
  className?: string;
};

type DialogState = { isOpen: boolean; item: InventoryItemView | null };

// The stock figure an item shows right after a stock save or reversal, read from the
// stock API before the page reloads (T-72).
type StockFigure = Pick<
  InventoryItemView,
  'stock' | 'beyondStock' | 'openingStockEntered'
>;
type StockFigures = {
  page: InventoryListPage;
  items: Record<string, StockFigure>;
};

// The item whose stock history is open, with the history it was loaded with (T-72).
type HistoryView = { item: InventoryItemView; page: StockHistoryPage };

// The Inventory tab (T-64): one row per product item, with search and filters. A table
// from md up; one card per item below it. Saves reload the page from the server, so
// the list never shows a value the server did not confirm.
export const InventoryList = ({
  page,
  filter,
  canEdit,
  className,
}: InventoryListProps) => {
  const t = useTranslations('Inventory');
  const tDialog = useTranslations('Inventory.dialog');
  const router = useRouter();
  const [dialog, setDialog] = useState<DialogState>({
    isOpen: false,
    item: null,
  });
  const [isToggleFailed, setIsToggleFailed] = useState(false);
  // The item whose opening stock or count the Admin is entering (T-72); null when closed.
  const [stockItem, setStockItem] = useState<InventoryItemView | null>(null);
  // The lot-tracked item whose lots are shown read-only (T-68); null when closed.
  const [lotsItem, setLotsItem] = useState<InventoryItemView | null>(null);
  // The item whose stock history is open, with its history loaded before the dialog opens
  // (T-72); null when closed. The dialog never opens on a half-loaded history.
  const [history, setHistory] = useState<HistoryView | null>(null);
  // The item whose history is loading, so its button shows a loader; null when none is.
  const [historyLoadingId, setHistoryLoadingId] = useState<string | null>(null);
  const [isHistoryFailed, setIsHistoryFailed] = useState(false);
  // Figures read after a stock change, kept only for the page they were read for: a new page
  // from the server drops them.
  const [stockFigures, setStockFigures] = useState<StockFigures | null>(null);

  const applyStockFigure = useCallback(
    async (skuId: string) => {
      try {
        const figure = await listStockMovements(skuId);
        setStockFigures(current => ({
          page,
          items: {
            ...(current?.page === page ? current.items : {}),
            [skuId]: {
              stock: figure.shown,
              beyondStock: figure.beyondStock,
              openingStockEntered: true,
            },
          },
        }));
      } catch {
        // The refresh below still brings the figure from the server.
      }
      router.refresh();
    },
    [page, router],
  );
  const items = useMemo(
    () =>
      page.items.map(item =>
        stockFigures?.page === page && stockFigures.items[item.id]
          ? { ...item, ...stockFigures.items[item.id] }
          : item,
      ),
    [page, stockFigures],
  );

  const handleAddClick = useCallback(
    () => setDialog({ isOpen: true, item: null }),
    [],
  );
  const handleEditItem = useCallback(
    (item: InventoryItemView) => setDialog({ isOpen: true, item }),
    [],
  );
  const handleDialogOpenChange = useCallback(
    (isOpen: boolean) => setDialog(current => ({ ...current, isOpen })),
    [],
  );
  const handleSaved = useCallback(() => {
    setDialog({ isOpen: false, item: null });
    router.refresh();
  }, [router]);
  const handleEnterStock = useCallback(
    (item: InventoryItemView) => setStockItem(item),
    [],
  );
  const handleAdjustStock = useCallback(
    (item: InventoryItemView) => setStockItem(item),
    [],
  );
  const handleStockDialogOpenChange = useCallback((isOpen: boolean) => {
    if (!isOpen) setStockItem(null);
  }, []);
  const handleStockSaved = useCallback(() => {
    if (stockItem) void applyStockFigure(stockItem.id);
  }, [stockItem, applyStockFigure]);
  const handleViewLots = useCallback(
    (item: InventoryItemView) => setLotsItem(item),
    [],
  );
  const handleLotsDialogOpenChange = useCallback((isOpen: boolean) => {
    if (!isOpen) setLotsItem(null);
  }, []);
  // Reads the history first; the dialog opens only when it is in hand, so no empty dialog shows.
  const loadHistory = useCallback(async (item: InventoryItemView) => {
    setIsHistoryFailed(false);
    setHistoryLoadingId(item.id);
    try {
      const historyPage = await listStockMovements(item.id);
      setHistory({ item, page: historyPage });
    } catch {
      setIsHistoryFailed(true);
    } finally {
      setHistoryLoadingId(null);
    }
  }, []);
  const handleViewHistory = useCallback(
    (item: InventoryItemView) => void loadHistory(item),
    [loadHistory],
  );
  const handleHistoryDialogOpenChange = useCallback((isOpen: boolean) => {
    if (!isOpen) setHistory(null);
  }, []);
  const handleHistoryReversed = useCallback(() => {
    if (history) void applyStockFigure(history.item.id);
  }, [history, applyStockFigure]);
  const handleToggleItem = useCallback(
    async (item: InventoryItemView) => {
      setIsToggleFailed(false);
      try {
        await updateInventoryItem(item.id, {
          status: item.status === 'inactive' ? 'active' : 'inactive',
        });
        router.refresh();
      } catch {
        setIsToggleFailed(true);
      }
    },
    [router],
  );
  const handleToggle = useCallback(
    (item: InventoryItemView) => {
      void handleToggleItem(item);
    },
    [handleToggleItem],
  );

  return (
    <div className={cn('flex flex-col gap-xl', className)}>
      <header className="flex flex-wrap items-start justify-between gap-md">
        <div className="flex flex-col gap-xs">
          <Heading level={1}>{t('title')}</Heading>
          <Text size="sm" variant="muted">
            {t('description')}
          </Text>
        </div>
        {canEdit && <Button onClick={handleAddClick}>{t('add')}</Button>}
      </header>

      <ExpirySettingForm canChange={canEdit} />
      <InventoryFilters
        categories={page.categories}
        filter={filter}
        showCategory={page.hasCategories}
      />

      {isHistoryFailed && (
        <Text variant="error" size="sm" role="alert">
          {t('historyFailed')}
        </Text>
      )}

      {isToggleFailed && (
        <Text variant="error" size="sm" role="alert">
          {t('toggleFailed')}
        </Text>
      )}

      {page.items.length === 0 ? (
        <Card className="flex flex-col items-center p-2xl text-center">
          <Text variant="muted">{t('empty')}</Text>
        </Card>
      ) : (
        <>
          <Card className="hidden overflow-hidden p-0 md:block">
            <Table className="w-full text-sm">
              <TableHead className="bg-background text-muted-foreground text-left text-xs">
                <TableRow className="border-border border-b">
                  <TableHeaderCell
                    scope="col"
                    className="px-lg py-md font-medium"
                  >
                    {t('columns.name')}
                  </TableHeaderCell>
                  {page.hasVariants && (
                    <TableHeaderCell
                      scope="col"
                      className="px-md py-md font-medium whitespace-nowrap"
                    >
                      {t('columns.variant')}
                    </TableHeaderCell>
                  )}
                  <TableHeaderCell
                    scope="col"
                    className="px-md py-md font-medium whitespace-nowrap"
                  >
                    {t('columns.code')}
                  </TableHeaderCell>
                  {page.hasCategories && (
                    <TableHeaderCell
                      scope="col"
                      className="px-md py-md font-medium whitespace-nowrap"
                    >
                      {t('columns.category')}
                    </TableHeaderCell>
                  )}
                  <TableHeaderCell
                    scope="col"
                    className="px-md py-md font-medium whitespace-nowrap"
                  >
                    {t('columns.sellingPrice')}
                  </TableHeaderCell>
                  <TableHeaderCell
                    scope="col"
                    className="px-md py-md font-medium whitespace-nowrap"
                  >
                    {t('columns.mainSupplier')}
                  </TableHeaderCell>
                  <TableHeaderCell
                    scope="col"
                    className="px-md py-md font-medium whitespace-nowrap"
                  >
                    {t('columns.stock')}
                  </TableHeaderCell>
                  <TableHeaderCell
                    scope="col"
                    className="px-md py-md font-medium whitespace-nowrap"
                  >
                    {t('columns.reorderLevel')}
                  </TableHeaderCell>
                  <TableHeaderCell
                    scope="col"
                    className="px-md py-md font-medium whitespace-nowrap"
                  >
                    {t('columns.status')}
                  </TableHeaderCell>
                  <TableHeaderCell
                    scope="col"
                    className="px-lg py-md font-medium whitespace-nowrap"
                  >
                    {t('columns.actions')}
                  </TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map(item => (
                  <InventoryRow
                    key={item.id}
                    item={item}
                    canEdit={canEdit}
                    onEdit={handleEditItem}
                    onToggle={handleToggle}
                    onEnterStock={handleEnterStock}
                    onAdjustStock={handleAdjustStock}
                    onViewLots={handleViewLots}
                    onViewHistory={handleViewHistory}
                    isHistoryLoading={historyLoadingId === item.id}
                    showCategory={page.hasCategories}
                    showVariant={page.hasVariants}
                  />
                ))}
              </TableBody>
            </Table>
          </Card>

          <ul className="flex flex-col gap-md md:hidden">
            {items.map(item => (
              <li key={item.id}>
                <InventoryCard
                  item={item}
                  canEdit={canEdit}
                  onEdit={handleEditItem}
                  onToggle={handleToggle}
                  onEnterStock={handleEnterStock}
                  onAdjustStock={handleAdjustStock}
                  onViewLots={handleViewLots}
                  onViewHistory={handleViewHistory}
                  isHistoryLoading={historyLoadingId === item.id}
                  showCategory={page.hasCategories}
                  showVariant={page.hasVariants}
                />
              </li>
            ))}
          </ul>
          <InventoryPagination paging={page.paging} />
        </>
      )}

      {canEdit && (
        <InventoryItemDialog
          isOpen={dialog.isOpen}
          item={dialog.item}
          categories={page.categories}
          onOpenChange={handleDialogOpenChange}
          onSaved={handleSaved}
          canChangeWindow={canEdit}
        />
      )}

      <Dialog
        open={history !== null}
        onOpenChange={handleHistoryDialogOpenChange}
      >
        <DialogContent
          closeLabel={tDialog('close')}
          className="max-h-dvh max-w-3xl overflow-y-auto"
        >
          {history && (
            <StockHistory
              skuId={history.item.id}
              itemName={history.item.name}
              canReverse={canEdit}
              version={0}
              initialPage={history.page}
              onReversed={handleHistoryReversed}
            />
          )}
        </DialogContent>
      </Dialog>
      <ItemLotsDialog
        isOpen={lotsItem !== null}
        item={lotsItem}
        onOpenChange={handleLotsDialogOpenChange}
      />
      {canEdit && stockItem && (
        <StockEntryDialog
          isOpen
          skuId={stockItem.id}
          isLotTracked={stockItem.trackingMode === 'lot'}
          isCounted={stockItem.openingStockEntered}
          initialMovement={
            stockItem.openingStockEntered ? 'adjustment' : undefined
          }
          onOpenChange={handleStockDialogOpenChange}
          onSaved={handleStockSaved}
        />
      )}
    </div>
  );
};
