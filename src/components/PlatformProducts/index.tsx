'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useState } from 'react';
import { Button, Card, Heading, Text } from '@/components/commons';
import { PlatformCreateItems } from '@/components/PlatformCreateItems';
import { PlatformProductConfirm } from '@/components/PlatformProductConfirm';
import { isComboLines } from '@/utils';
import type { InventoryPaging, PlatformListingRow } from '@/types';
import { InventoryPagination } from '@/components/InventoryPagination';
import { PlatformProductRow } from './PlatformProductRow';

type ItemOption = { id: string; code: string; name: string };

type PlatformProductsProps = {
  /** The platform products of the status shown. */
  rows: PlatformListingRow[];
  /** The paging footer of the page of rows (list-pagination rule). */
  paging: InventoryPaging;
  status: 'pending' | 'linked';
  /** The Business's inventory items, offered when a link is confirmed or changed. */
  items: readonly ItemOption[];
  /** True for the Admin, who confirms and links; a User only reads the list. */
  canEdit: boolean;
};

// The Platform products list (T-65, Q7): pending products wait for confirmation, linked
// products show the items they use. A save reloads the page from the server.
export const PlatformProducts = ({
  rows,
  paging,
  status,
  items,
  canEdit,
}: PlatformProductsProps) => {
  const t = useTranslations('PlatformProducts');
  const router = useRouter();
  const [selected, setSelected] = useState<PlatformListingRow | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  // Nothing can be linked before the Business has an item, so the actions wait for one.
  const hasItems = items.length > 0;
  const isPickable = canEdit && status === 'pending' && hasItems;
  const bulkRows = rows.filter(row => picked.includes(row.id));
  // Select all covers the single-item rows of this page only (T-155, P-CAT-3, P-CAT-4).
  const pickableIds = useMemo(
    () =>
      rows
        .filter(row => isPickable && !isComboLines(row.items))
        .map(row => row.id),
    [rows, isPickable],
  );
  const isAllPicked =
    pickableIds.length > 0 && pickableIds.every(id => picked.includes(id));

  const handleOpen = useCallback(
    (row: PlatformListingRow) => setSelected(row),
    [],
  );
  const handleTogglePick = useCallback(
    (row: PlatformListingRow) =>
      setPicked(current =>
        current.includes(row.id)
          ? current.filter(id => id !== row.id)
          : [...current, row.id],
      ),
    [],
  );
  const handleTogglePickAll = useCallback(
    () =>
      setPicked(current =>
        isAllPicked
          ? current.filter(id => !pickableIds.includes(id))
          : [...new Set([...current, ...pickableIds])],
      ),
    [isAllPicked, pickableIds],
  );
  const handleOpenBulk = useCallback(() => setIsBulkOpen(true), []);
  const handleClose = useCallback((isOpen: boolean) => {
    if (!isOpen) {
      setSelected(null);
      setIsBulkOpen(false);
    }
  }, []);
  const handleSaved = useCallback(() => {
    setSelected(null);
    setIsBulkOpen(false);
    setPicked([]);
    router.refresh();
  }, [router]);
  const handleShowPending = useCallback(
    () => router.push('?view=platform&status=pending'),
    [router],
  );
  const handleShowLinked = useCallback(
    () => router.push('?view=platform&status=linked'),
    [router],
  );

  return (
    <Card className="flex flex-col gap-md">
      <Heading level={2}>{t('title')}</Heading>
      <Text size="sm">{t('description')}</Text>
      <div className="flex flex-wrap items-center justify-between gap-sm">
        <div className="flex gap-sm">
          <Button
            variant={status === 'pending' ? 'primary' : 'secondary'}
            size="sm"
            onClick={handleShowPending}
          >
            {t('tabPending')}
          </Button>
          <Button
            variant={status === 'linked' ? 'primary' : 'secondary'}
            size="sm"
            onClick={handleShowLinked}
          >
            {t('tabLinked')}
          </Button>
        </div>
        {canEdit && status === 'pending' && (
          <PlatformCreateItems
            onSaved={handleSaved}
            isDisabled={paging.total === 0}
          />
        )}
      </div>
      {isPickable && bulkRows.length > 0 && (
        <Button size="sm" onClick={handleOpenBulk}>
          {t('confirmSelected', { n: bulkRows.length })}
        </Button>
      )}
      {pickableIds.length > 0 && (
        <label className="flex items-center gap-sm">
          <input
            type="checkbox"
            aria-label={t('selectAll')}
            checked={isAllPicked}
            onChange={handleTogglePickAll}
            className="size-4 accent-primary"
          />
          <Text size="sm">{t('selectAll')}</Text>
        </label>
      )}
      {rows.length === 0 ? (
        <Text size="sm">{t('empty')}</Text>
      ) : (
        <ul>
          {rows.map(row => (
            <PlatformProductRow
              key={row.id}
              row={row}
              canEdit={canEdit}
              hasItems={hasItems}
              isPickable={isPickable}
              isPicked={picked.includes(row.id)}
              onOpen={handleOpen}
              onTogglePick={handleTogglePick}
            />
          ))}
        </ul>
      )}
      {rows.length > 0 && <InventoryPagination paging={paging} />}
      <PlatformProductConfirm
        key={selected?.id ?? (isBulkOpen ? 'bulk' : 'closed')}
        isOpen={selected !== null || isBulkOpen}
        row={selected}
        bulkRows={isBulkOpen ? bulkRows : []}
        items={items}
        onOpenChange={handleClose}
        onSaved={handleSaved}
      />
    </Card>
  );
};
