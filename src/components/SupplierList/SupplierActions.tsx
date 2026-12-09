'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { Button } from '@/components/commons';
import type { SupplierView } from '@/types';

type SupplierActionsProps = {
  supplier: SupplierView;
  onEdit: (supplier: SupplierView) => void;
  onToggle: (supplier: SupplierView) => void;
};

// The Admin's two actions on one supplier: edit it, or deactivate it (or reactivate an
// inactive one). A supplier is never deleted.
export const SupplierActions = ({
  supplier,
  onEdit,
  onToggle,
}: SupplierActionsProps) => {
  const t = useTranslations('Suppliers');
  const handleEdit = useCallback(() => onEdit(supplier), [supplier, onEdit]);
  const handleToggle = useCallback(
    () => onToggle(supplier),
    [supplier, onToggle],
  );

  return (
    <div className="flex flex-nowrap items-center gap-sm whitespace-nowrap">
      <Button variant="secondary" fill="outline" size="sm" onClick={handleEdit}>
        {t('edit')}
      </Button>
      <Button variant="secondary" fill="ghost" size="sm" onClick={handleToggle}>
        {supplier.status === 'inactive' ? t('reactivate') : t('deactivate')}
      </Button>
    </div>
  );
};
