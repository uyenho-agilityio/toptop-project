'use client';

import { ExpiryLots } from '@/components/ExpiryLots';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { ReorderPoint } from '@/components/ReorderPoint';
import { UnitCostEstimate } from '@/components/UnitCostEstimate';
import { Dialog, DialogContent } from '@/components/ui';
import type { InventoryCategoryOption, InventoryItemView } from '@/types';
import { InventoryItemForm } from './InventoryItemForm';

type InventoryItemDialogProps = {
  isOpen: boolean;
  /** The item to edit; null when adding one. */
  item: InventoryItemView | null;
  /** The existing categories, offered as suggestions for the category field. */
  categories: readonly InventoryCategoryOption[];
  onOpenChange: (isOpen: boolean) => void;
  /** Called after a save, so the list can reload from the server. */
  onSaved: () => void;
  /** Whether the Admin may change the reorder window (T-69). */
  canChangeWindow: boolean;
};

// Adds an inventory item or edits one (T-64). The form lives in its own component and
// is mounted only while the dialog is open, so each opening starts from the item it
// shows and no old text is kept.
export const InventoryItemDialog = ({
  isOpen,
  item,
  categories,
  onOpenChange,
  onSaved,
  canChangeWindow,
}: InventoryItemDialogProps) => {
  const t = useTranslations('Inventory');
  const handleCancel = useCallback(() => onOpenChange(false), [onOpenChange]);

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        closeLabel={t('dialog.close')}
        className="max-h-dvh overflow-y-auto"
      >
        {isOpen && (
          <InventoryItemForm
            item={item}
            categories={categories}
            onCancel={handleCancel}
            onSaved={onSaved}
          />
        )}
        {isOpen && item && (
          <ReorderPoint itemId={item.id} canChangeWindow={canChangeWindow} />
        )}
        {isOpen &&
          item &&
          item.trackingMode === 'quantity' &&
          canChangeWindow && (
            <UnitCostEstimate skuId={item.id} canChange={canChangeWindow} />
          )}
        {isOpen && item && item.trackingMode === 'lot' && (
          <ExpiryLots skuId={item.id} />
        )}
      </DialogContent>
    </Dialog>
  );
};
