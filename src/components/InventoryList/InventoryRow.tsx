'use client';

import { useTranslations } from 'next-intl';
import { Button, Text } from '@/components/commons';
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
  /** False when no item has a category, so the column is left out. */
  showCategory?: boolean;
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
  showCategory = true,
}: InventoryRowProps) => {
  const t = useTranslations('Inventory');
  return (
    <tr
      className={cn(
        'border-border align-top border-b last:border-b-0',
        item.hasExpiringLot && 'bg-error-soft text-error',
      )}
    >
      <td className="px-lg py-md font-medium">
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
      </td>
      <td className="px-md py-md whitespace-nowrap">
        <ItemVariant item={item} />
      </td>
      <td className="px-md py-md tabular-nums whitespace-nowrap">
        <Text as="span" size="sm">
          {item.code}
        </Text>
      </td>
      {showCategory && (
        <td className="px-md py-md whitespace-nowrap">
          <ItemCategory item={item} />
        </td>
      )}
      <td className="px-md py-md whitespace-nowrap">
        <ItemPrice item={item} />
      </td>
      <td className="px-md py-md whitespace-nowrap">
        <NotAvailable />
      </td>
      <td className="px-md py-md whitespace-nowrap">
        <ItemStock
          item={item}
          canEnter={canEdit}
          onEnter={onEnterStock}
          onAdjust={onAdjustStock}
        />
      </td>
      <td className="px-md py-md whitespace-nowrap">
        <ItemReorderLevel item={item} />
      </td>
      <td className="px-md py-md whitespace-nowrap">
        <ItemStatus item={item} />
      </td>
      {canEdit && (
        <td className="px-lg py-md whitespace-nowrap">
          <ItemActions item={item} onEdit={onEdit} onToggle={onToggle} />
        </td>
      )}
    </tr>
  );
};
