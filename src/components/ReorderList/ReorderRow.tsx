'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { Button, Text } from '@/components/commons';
import type { ReorderListRow } from '@/types';

type ReorderRowProps = {
  row: ReorderListRow;
  /** Only the Admin may start a purchase; a User reads the row. */
  canEdit: boolean;
  /** False for a User without the Suppliers permission: the supplier line is left out. */
  canSeeSuppliers: boolean;
  onCreate: (row: ReorderListRow) => void;
};

// One item of the Products-to-reorder list (T-71): its figures, the reminder and, for the
// Admin, the button that starts a purchase. No money figure is shown.
export const ReorderRow = ({
  row,
  canEdit,
  canSeeSuppliers,
  onCreate,
}: ReorderRowProps) => {
  const t = useTranslations('ReorderList');
  const handleCreate = useCallback(() => onCreate(row), [onCreate, row]);
  const reminderText =
    row.reminder === null
      ? null
      : row.reminder === 'leadTimeMissing'
        ? t('reminder.leadTimeMissing')
        : t(`reminder.${row.reminder}`, { days: row.leadTimeDays ?? 0 });

  return (
    <li className="flex flex-col gap-sm border-b border-border py-lg sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-sm">
        <Text>{row.variant ? `${row.name} ${row.variant}` : row.name}</Text>
        <Text variant="muted" size="sm">
          {row.code}
        </Text>
        <Text variant="muted" size="sm">
          {t('stock', { value: row.stock })}
        </Text>
        {row.reorderPoint !== null && (
          <Text variant="muted" size="sm">
            {t('reorderPoint', { value: row.reorderPoint })}
          </Text>
        )}
        <Text variant="muted" size="sm">
          {t('onOrder', { value: row.onOrder })}
        </Text>
        {canSeeSuppliers && (
          <Text variant="muted" size="sm">
            {row.supplierName ?? t('noSupplier')}
          </Text>
        )}
        {reminderText && (
          <Text variant={row.isOutOfStock ? 'error' : 'default'}>
            {reminderText}
          </Text>
        )}
      </div>
      {canEdit && (
        <Button variant="secondary" size="sm" onClick={handleCreate}>
          {t('createPurchase')}
        </Button>
      )}
    </li>
  );
};
