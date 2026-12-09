'use client';

import { useTranslations } from 'next-intl';
import { Badge, Text } from '@/components/commons';
import type { SupplierView } from '@/types';

// The values of one supplier, shown the same way in the table row and on a phone card.
// A missing value is a note, not a number (ui-ux rules): a real 0 days is a value.

type SupplierValueProps = { supplier: SupplierView };

// A text value, or "Not entered" when the Admin left it empty.
export const OptionalText = ({ value }: { value: string | null }) => {
  const t = useTranslations('Suppliers');
  return value ? (
    <Text as="span" size="sm">
      {value}
    </Text>
  ) : (
    <Text as="span" size="xs" variant="muted">
      {t('notEntered')}
    </Text>
  );
};

// A number of days, or "Not entered" when none is set.
export const DaysValue = ({ days }: { days: number | null }) => {
  const t = useTranslations('Suppliers');
  return days === null ? (
    <Text as="span" size="xs" variant="muted">
      {t('notEntered')}
    </Text>
  ) : (
    <Text as="span" size="sm" className="tabular-nums">
      {t('days', { days })}
    </Text>
  );
};

export const SupplierStatusBadge = ({ supplier }: SupplierValueProps) => {
  const t = useTranslations('Suppliers');
  return (
    <Badge variant={supplier.status === 'active' ? 'success' : 'secondary'}>
      {t(`status.${supplier.status}`)}
    </Badge>
  );
};
