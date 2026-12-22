'use client';

import { useTranslations } from 'next-intl';
import { Button, TableCell, TableRow, Text } from '@/components/commons';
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

type InventoryRowProps = {
  item: InventoryItemView;
  canEdit: boolean;
  onEdit: (item: InventoryItemView) => void;
  onToggle: (item: InventoryItemView) => void;
  onEnterStock: (item: InventoryItemView) => void;
  /** Opens the adjustment of a counted item (T-68). */
  onAdjustStock: (item: InventoryItemView) => void;
  /** Opens the read-only lots of a lot-tracked item (T-68); anyone with inventory access. */
  onViewLots: (item: InventoryItemView) => void;
  onViewHistory: (item: InventoryItemView) => void;
  /** True while this item's stock history is loading. */
  isHistoryLoading?: boolean;
  /** False when no item has a category, so the column is left out. */
  showCategory?: boolean;
  showVariant?: boolean;
};

// One item in the table (md and wider): the nine columns of T-64, then the Admin's
// actions. A User gets no actions column.
export const InventoryRow = ({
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
}: InventoryRowProps) => {
  const t = useTranslations('Inventory');
  return (
    <TableRow
      className={cn(
        'border-border align-top border-b last:border-b-0',
        item.hasExpiringLot && 'bg-error-soft text-error',
      )}
    >
      <TableCell className="px-lg py-md font-medium">
        {item.name}
        {item.trackingMode === 'lot' && (
          <Button
            variant="secondary"
            fill="outline"
            onClick={() => onViewLots(item)}
            className="ml-sm"
          >
            {t('viewLots')}
          </Button>
        )}
      </TableCell>
      {showVariant && (
        <TableCell className="px-md py-md whitespace-nowrap">
          <ItemVariant item={item} />
        </TableCell>
      )}
      <TableCell className="px-md py-md tabular-nums whitespace-nowrap">
        <Text as="span" size="sm">
          {item.code}
        </Text>
      </TableCell>
      {showCategory && (
        <TableCell className="px-md py-md whitespace-nowrap">
          <ItemCategory item={item} />
        </TableCell>
      )}
      <TableCell className="px-md py-md whitespace-nowrap">
        <ItemPrice item={item} />
      </TableCell>
      <TableCell className="px-md py-md whitespace-nowrap">
        <NotAvailable />
      </TableCell>
      <TableCell className="px-md py-md">
        <ItemStock
          item={item}
          canEnter={canEdit}
          onEnter={onEnterStock}
          onAdjust={onAdjustStock}
        />
      </TableCell>
      <TableCell className="px-md py-md whitespace-nowrap">
        <ItemReorderLevel item={item} />
      </TableCell>
      <TableCell className="px-md py-md whitespace-nowrap">
        <ItemStatus item={item} />
      </TableCell>
      <TableCell className="px-lg py-md whitespace-nowrap">
        <ItemActions
          item={item}
          canEdit={canEdit}
          onEdit={onEdit}
          onToggle={onToggle}
          onViewHistory={onViewHistory}
          isHistoryLoading={isHistoryLoading}
        />
      </TableCell>
    </TableRow>
  );
};
