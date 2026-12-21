'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { Button, Text } from '@/components/commons';
import { isComboLines } from '@/utils';
import type { PlatformListingRow } from '@/types';

type PlatformProductRowProps = {
  row: PlatformListingRow;
  canEdit: boolean;
  /** Pending products of an Admin can be picked for a bulk confirmation. */
  isPickable: boolean;
  isPicked: boolean;
  onOpen: (row: PlatformListingRow) => void;
  onTogglePick: (row: PlatformListingRow) => void;
};

// One platform product: its name, its platform SKU, the items it uses, and the action
// the Admin takes on it (confirm when pending, change the link when linked).
export const PlatformProductRow = ({
  row,
  canEdit,
  isPickable,
  isPicked,
  onOpen,
  onTogglePick,
}: PlatformProductRowProps) => {
  const t = useTranslations('PlatformProducts');
  const handleOpen = useCallback(() => onOpen(row), [onOpen, row]);
  const handleTogglePick = useCallback(
    () => onTogglePick(row),
    [onTogglePick, row],
  );
  const isComboRow = isComboLines(row.items);
  const itemsText = row.items
    .map(item => `${item.code} × ${item.quantity}`)
    .join(', ');

  return (
    <li className="flex flex-col gap-xs border-b border-border py-md md:flex-row md:items-center md:justify-between">
      <div className="flex gap-sm">
        {isPickable && (
          <input
            type="checkbox"
            aria-label={t('select', { name: row.name })}
            checked={isPicked}
            disabled={isComboRow}
            onChange={handleTogglePick}
            className="mt-xs size-4 accent-primary"
          />
        )}
        <div className="flex flex-col gap-xs">
          <Text className="font-medium">{row.name}</Text>
          {row.variation && <Text size="sm">{row.variation}</Text>}
          <Text size="sm" variant="muted">
            {t('sku')}: {row.platformSkuId}
          </Text>
          <Text size="sm">{itemsText}</Text>
          {isPickable && isComboRow && (
            <Text size="sm" variant="muted">
              {t('comboNote')}
            </Text>
          )}
        </div>
      </div>
      {canEdit && (
        <Button variant="secondary" size="sm" onClick={handleOpen}>
          {row.status === 'pending' ? t('confirm') : t('changeLink')}
        </Button>
      )}
    </li>
  );
};
