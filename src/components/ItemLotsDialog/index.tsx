'use client';

import { useTranslations } from 'next-intl';
import { ExpiryLots } from '@/components/ExpiryLots';
import { Dialog, DialogContent } from '@/components/ui';
import type { InventoryItemView } from '@/types';

type ItemLotsDialogProps = {
  isOpen: boolean;
  /** The lot-tracked item whose lots are shown. */
  item: InventoryItemView | null;
  onOpenChange: (isOpen: boolean) => void;
};

// The lots of one lot-tracked item, read-only (T-68, spec m3-inventory Q-TRK-3). Anyone with
// inventory access can open it: quantities and expiry dates, never money.
export const ItemLotsDialog = ({
  isOpen,
  item,
  onOpenChange,
}: ItemLotsDialogProps) => {
  const t = useTranslations('ItemLots');
  const tInventory = useTranslations('Inventory');

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        closeLabel={tInventory('dialog.close')}
        className="max-h-dvh overflow-y-auto"
      >
        {isOpen && item && (
          <div className="flex flex-col gap-md">
            <h2 className="text-lg font-semibold">{item.name}</h2>
            <p className="text-sm">{t('description')}</p>
            <ExpiryLots skuId={item.id} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
