'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { Button, Text } from '@/components/commons';
import type { PlatformListingRow } from '@/types';

type PlatformProductRowProps = {
  row: PlatformListingRow;
  canEdit: boolean;
  onOpen: (row: PlatformListingRow) => void;
};

// One platform product: its name, its platform SKU, the items it uses, and the action
// the Admin takes on it (confirm when pending, change the link when linked).
export const PlatformProductRow = ({
  row,
  canEdit,
  onOpen,
}: PlatformProductRowProps) => {
  const t = useTranslations('PlatformProducts');
  const handleOpen = useCallback(() => onOpen(row), [onOpen, row]);
  const itemsText = row.items
    .map(item => `${item.code} × ${item.quantity}`)
    .join(', ');

  return (
    <li className="flex flex-col gap-xs border-b border-border py-md md:flex-row md:items-center md:justify-between">
      <div className="flex flex-col gap-xs">
        <Text className="font-medium">{row.name}</Text>
        {row.variation && <Text size="sm">{row.variation}</Text>}
        <Text size="sm" variant="muted">
          {t('sku')}: {row.platformSkuId}
        </Text>
        <Text size="sm">{itemsText}</Text>
      </div>
      {canEdit && (
        <Button variant="secondary" size="sm" onClick={handleOpen}>
          {row.status === 'pending' ? t('confirm') : t('changeLink')}
        </Button>
      )}
    </li>
  );
};
