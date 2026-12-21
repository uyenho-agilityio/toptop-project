'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { Button } from '@/components/commons';
import type { InventoryItemView } from '@/types';

type ItemActionsProps = {
  item: InventoryItemView;
  /** True for the Admin, who sees Edit and deactivate; every role sees the history. */
  canEdit: boolean;
  onEdit: (item: InventoryItemView) => void;
  onToggle: (item: InventoryItemView) => void;
  onViewHistory: (item: InventoryItemView) => void;
  /** True while this item's stock history is loading; the history button shows a loader. */
  isHistoryLoading?: boolean;
};

// The actions on one item. The Admin edits it or deactivates it (or reactivates an inactive
// one); an item is never deleted (Q-CAT-6). Everyone can open its stock history.
export const ItemActions = ({
  item,
  canEdit,
  onEdit,
  onToggle,
  onViewHistory,
  isHistoryLoading = false,
}: ItemActionsProps) => {
  const t = useTranslations('Inventory');
  const handleEdit = useCallback(() => onEdit(item), [item, onEdit]);
  const handleHistory = useCallback(
    () => onViewHistory(item),
    [item, onViewHistory],
  );
  const handleToggle = useCallback(() => onToggle(item), [item, onToggle]);

  return (
    <div className="flex flex-nowrap items-center gap-sm whitespace-nowrap">
      {canEdit && (
        <Button
          variant="secondary"
          fill="outline"
          size="sm"
          onClick={handleEdit}
        >
          {t('edit')}
        </Button>
      )}
      <Button
        variant="secondary"
        fill="ghost"
        size="sm"
        onClick={handleHistory}
        isLoading={isHistoryLoading}
        loadingLabel={t('historyLoading')}
      >
        {t('viewHistory')}
      </Button>
      {canEdit && (
        <Button
          variant="secondary"
          fill="ghost"
          size="sm"
          onClick={handleToggle}
        >
          {item.status === 'inactive' ? t('reactivate') : t('deactivate')}
        </Button>
      )}
    </div>
  );
};
