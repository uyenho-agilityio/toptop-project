'use client';

import { useTranslations } from 'next-intl';
import { Button, Card, Heading } from '@/components/commons';
import { cn } from '@/utils';
import type { InventoryItemView } from '@/types';
import { ItemActions } from './ItemActions';
import {
  ItemCategory,
  ItemPrice,
  ItemReorderLevel,
  ItemStatus,
  ItemStock,
  ItemVariant,
  NotAvailable,
} from './ItemCells';

type InventoryCardProps = {
  item: InventoryItemView;
  canEdit: boolean;
  onEdit: (item: InventoryItemView) => void;
  onToggle: (item: InventoryItemView) => void;
  onEnterStock: (item: InventoryItemView) => void;
  /** Opens the adjustment of a counted item (T-68). */
  onAdjustStock: (item: InventoryItemView) => void;
  /** Opens the read-only lots of a lot-tracked item (T-68). */
  onViewLots: (item: InventoryItemView) => void;
  onViewHistory: (item: InventoryItemView) => void;
  /** True while this item's stock history is loading. */
  isHistoryLoading?: boolean;
  /** False when no item has a category, so the line is left out. */
  showCategory?: boolean;
  showVariant?: boolean;
};

// One item on a phone (below md): the same values as the table row, stacked with their
// labels, so nothing scrolls sideways.
export const InventoryCard = ({
  item,
  canEdit,
  onEdit,
  onToggle,
  onEnterStock,
  onAdjustStock,
  onViewLots,
  onViewHistory,
  isHistoryLoading,
  showCategory = true,
  showVariant = true,
}: InventoryCardProps) => {
  const t = useTranslations('Inventory.columns');
  const tInventory = useTranslations('Inventory');
  return (
    <Card
      size="sm"
      className={cn(
        'flex flex-col gap-md',
        item.hasExpiringLot && 'bg-error-soft text-error',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-sm">
        <Heading level={3} size="sm">
          {item.name}
        </Heading>
        <ItemStatus item={item} />
      </div>
      <dl className="grid grid-cols-2 gap-sm text-sm">
        {showVariant && (
          <>
            <dt className="text-muted-foreground">{t('variant')}</dt>
            <dd>
              <ItemVariant item={item} />
            </dd>
          </>
        )}
        <dt className="text-muted-foreground">{t('code')}</dt>
        <dd className="tabular-nums">{item.code}</dd>
        {showCategory && (
          <>
            <dt className="text-muted-foreground">{t('category')}</dt>
            <dd>
              <ItemCategory item={item} />
            </dd>
          </>
        )}
        <dt className="text-muted-foreground">{t('sellingPrice')}</dt>
        <dd>
          <ItemPrice item={item} />
        </dd>
        <dt className="text-muted-foreground">{t('mainSupplier')}</dt>
        <dd>
          <NotAvailable />
        </dd>
        <dt className="text-muted-foreground">{t('stock')}</dt>
        <dd>
          <ItemStock
            item={item}
            canEnter={canEdit}
            onEnter={onEnterStock}
            onAdjust={onAdjustStock}
          />
        </dd>
        <dt className="text-muted-foreground">{t('reorderLevel')}</dt>
        <dd>
          <ItemReorderLevel item={item} />
        </dd>
      </dl>
      {item.trackingMode === 'lot' && (
        <Button
          variant="secondary"
          fill="outline"
          onClick={() => onViewLots(item)}
        >
          {tInventory('viewLots')}
        </Button>
      )}
      <ItemActions
        item={item}
        canEdit={canEdit}
        onEdit={onEdit}
        onToggle={onToggle}
        onViewHistory={onViewHistory}
        isHistoryLoading={isHistoryLoading}
      />
    </Card>
  );
};
