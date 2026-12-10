'use client';

import { Text } from '@/components/commons';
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
};

// One item in the table (md and wider): the nine columns of T-64, then the Admin's
// actions. A User gets no actions column.
export const InventoryRow = ({
  item,
  canEdit,
  onEdit,
  onToggle,
  onEnterStock,
}: InventoryRowProps) => (
  <tr className="border-border align-top border-b last:border-b-0">
    <td className="px-lg py-md font-medium">{item.name}</td>
    <td className="px-md py-md">
      <ItemVariant item={item} />
    </td>
    <td className="px-md py-md tabular-nums">
      <Text as="span" size="sm">
        {item.code}
      </Text>
    </td>
    <td className="px-md py-md">
      <ItemCategory item={item} />
    </td>
    <td className="px-md py-md">
      <ItemPrice item={item} />
    </td>
    <td className="px-md py-md">
      <NotAvailable />
    </td>
    <td className="px-md py-md">
      <ItemStock item={item} canEnter={canEdit} onEnter={onEnterStock} />
    </td>
    <td className="px-md py-md">
      <ItemReorderLevel item={item} />
    </td>
    <td className="px-md py-md">
      <ItemStatus item={item} />
    </td>
    {canEdit && (
      <td className="px-lg py-md">
        <ItemActions item={item} onEdit={onEdit} onToggle={onToggle} />
      </td>
    )}
  </tr>
);
