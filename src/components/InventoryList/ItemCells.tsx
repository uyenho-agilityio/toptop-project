'use client';

import { useTranslations } from 'next-intl';
import { Badge, Button, Text } from '@/components/commons';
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

// The stock of one item (T-72). Until the Admin enters its opening stock, the cell says so
// and offers "Enter stock" (Admin only); a negative ledger shows 0 and the amount beyond.
export const ItemStock = ({
  item,
  canEnter,
  onEnter,
  onAdjust,
}: ItemValueProps & {
  canEnter: boolean;
  onEnter: (item: InventoryItemView) => void;
  /** Opens the adjustment of a counted item (T-68); the Admin only. */
  onAdjust: (item: InventoryItemView) => void;
}) => {
  const t = useTranslations('Inventory');
  if (!item.openingStockEntered)
    return (
      <div className="flex flex-col items-start gap-xs">
        <Text as="span" size="xs" variant="muted">
          {t('stockNotEntered')}
        </Text>
        {canEnter && (
          <Button
            size="sm"
            variant="secondary"
            fill="outline"
            onClick={() => onEnter(item)}
          >
            {t('enterStock')}
          </Button>
        )}
      </div>
    );
  return (
    <div className="flex flex-col items-start gap-xs">
      <Text as="span" size="sm" className="tabular-nums">
        {item.stock ?? 0}
      </Text>
      {(item.beyondStock ?? 0) > 0 && (
        <Text as="span" size="xs" variant="warning">
          {t('beyondStock', { count: item.beyondStock ?? 0 })}
        </Text>
      )}
      {item.stock === 0 && (item.beyondStock ?? 0) === 0 && (
        <Text as="span" size="xs" variant="warning">
          {t('zeroStock')}
        </Text>
      )}
      {canEnter && (
        <Button
          size="sm"
          variant="secondary"
          fill="outline"
          onClick={() => onAdjust(item)}
        >
          {t('adjustStock')}
        </Button>
      )}
    </div>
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
    <span className="flex flex-col">
      <Text as="span" size="sm" className="tabular-nums">
        {item.reorderLevel}
      </Text>
      <Text as="span" size="xs" variant="muted">
        {t('setManually')}
      </Text>
    </span>
  );
};
