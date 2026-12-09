'use client';

import { useTranslations } from 'next-intl';
import { Badge, Text } from '@/components/commons';
import type { InventoryItemView } from '@/types';
import { itemStatusVariant } from '@/utils';
import { useFormat } from '@/hooks';

// The values of one item, shown the same way in the table row and on a phone card.
// A missing value is a note, not a number (ui-ux rules): stock and the main supplier
// are "Not available yet" until their tickets build them, and a price is "Not entered"
// until the Admin enters one.

type ItemValueProps = { item: InventoryItemView };

export const ItemStatus = ({ item }: ItemValueProps) => {
  const t = useTranslations('Inventory');
  return (
    <Badge variant={itemStatusVariant(item.status)}>
      {t(`status.${item.status}`)}
    </Badge>
  );
};

export const ItemVariant = ({ item }: ItemValueProps) => (
  <Text as="span" size="sm" variant="muted">
    {item.variant ?? '—'}
  </Text>
);

export const ItemCategory = ({ item }: ItemValueProps) => {
  const t = useTranslations('Inventory');
  return item.categoryName ? (
    <Text as="span" size="sm">
      {item.categoryName}
    </Text>
  ) : (
    <Text as="span" size="sm" variant="muted">
      {t('uncategorised')}
    </Text>
  );
};

export const ItemPrice = ({ item }: ItemValueProps) => {
  const t = useTranslations('Inventory');
  const { formatMoney } = useFormat();
  return item.sellingPrice === null ? (
    <Text as="span" size="xs" variant="muted">
      {t('notEntered')}
    </Text>
  ) : (
    <Text as="span" size="sm" className="tabular-nums whitespace-nowrap">
      {formatMoney(item.sellingPrice)}
    </Text>
  );
};

// A value the app does not hold yet (see InventoryItemView): a note with its reason.
export const NotAvailable = () => {
  const t = useTranslations('Inventory');
  return (
    <Text as="span" size="xs" variant="muted">
      {t('notAvailable')}
    </Text>
  );
};

export const ItemReorderLevel = ({ item }: ItemValueProps) => {
  const t = useTranslations('Inventory');
  return item.reorderLevel === null ? (
    <Text as="span" size="xs" variant="muted">
      {t('notAvailable')}
    </Text>
  ) : (
    <Text as="span" size="sm" className="tabular-nums">
      {item.reorderLevel}
    </Text>
  );
};
