'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { Button } from '@/components/commons';
import type { InventoryItemView } from '@/types';

type ItemActionsProps = {
  item: InventoryItemView;
  onEdit: (item: InventoryItemView) => void;
  onToggle: (item: InventoryItemView) => void;
};

// The Admin's two actions on one item: edit it, or deactivate it (or reactivate an
// inactive one). An item is never deleted (Q-CAT-6).
export const ItemActions = ({ item, onEdit, onToggle }: ItemActionsProps) => {
  const t = useTranslations('Inventory');
  const handleEdit = useCallback(() => onEdit(item), [item, onEdit]);
  const handleToggle = useCallback(() => onToggle(item), [item, onToggle]);

  return (
    <div className="flex flex-nowrap items-center gap-sm whitespace-nowrap">
      <Button variant="secondary" fill="outline" size="sm" onClick={handleEdit}>
        {t('edit')}
      </Button>
      <Button variant="secondary" fill="ghost" size="sm" onClick={handleToggle}>
        {item.status === 'inactive' ? t('reactivate') : t('deactivate')}
      </Button>
    </div>
  );
};
