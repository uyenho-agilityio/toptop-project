'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { Dialog, DialogContent } from '@/components/ui';
import type { SupplierView } from '@/types';
import { SupplierForm } from './SupplierForm';

type SupplierDialogProps = {
  isOpen: boolean;
  /** The supplier to edit; null when adding one. */
  supplier: SupplierView | null;
  onOpenChange: (isOpen: boolean) => void;
  /** Called after a save, so the list can reload from the server. */
  onSaved: () => void;
};

// Adds a supplier or edits one (T-76). The form is mounted only while the dialog is open,
// so each opening starts from the supplier it shows and no old text is kept.
export const SupplierDialog = ({
  isOpen,
  supplier,
  onOpenChange,
  onSaved,
}: SupplierDialogProps) => {
  const t = useTranslations('Suppliers');
  const handleCancel = useCallback(() => onOpenChange(false), [onOpenChange]);

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      {/* The form can be taller than the screen: the dialog fills the viewport and scrolls. */}
      <DialogContent
        closeLabel={t('dialog.close')}
        className="top-md bottom-md translate-y-0 overflow-y-auto md:max-w-2xl"
      >
        {isOpen && (
          <SupplierForm
            supplier={supplier}
            onCancel={handleCancel}
            onSaved={onSaved}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};
