'use client';

import { useTranslations } from 'next-intl';
import { Card, Heading } from '@/components/commons';
import type { SupplierView } from '@/types';
import { SupplierActions } from './SupplierActions';
import { DaysValue, OptionalText, SupplierStatusBadge } from './SupplierValues';

type SupplierCardProps = {
  supplier: SupplierView;
  canEdit: boolean;
  onEdit: (supplier: SupplierView) => void;
  onToggle: (supplier: SupplierView) => void;
};

// One supplier on a phone (below md): the same values as the table row, stacked with
// their labels, so nothing scrolls sideways.
export const SupplierCard = ({
  supplier,
  canEdit,
  onEdit,
  onToggle,
}: SupplierCardProps) => {
  const t = useTranslations('Suppliers.columns');
  return (
    <Card size="sm" className="flex flex-col gap-md">
      <div className="flex flex-wrap items-start justify-between gap-sm">
        <Heading level={3} size="sm">
          {supplier.name}
        </Heading>
        <SupplierStatusBadge supplier={supplier} />
      </div>
      <dl className="grid grid-cols-2 gap-sm text-sm">
        <dt className="text-muted-foreground">{t('contactPerson')}</dt>
        <dd>
          <OptionalText value={supplier.contactPerson} />
        </dd>
        <dt className="text-muted-foreground">{t('phone')}</dt>
        <dd>
          <OptionalText value={supplier.phone} />
        </dd>
        <dt className="text-muted-foreground">{t('email')}</dt>
        <dd>
          <OptionalText value={supplier.email} />
        </dd>
        <dt className="text-muted-foreground">{t('address')}</dt>
        <dd>
          <OptionalText value={supplier.address} />
        </dd>
        <dt className="text-muted-foreground">{t('leadTime')}</dt>
        <dd>
          <DaysValue days={supplier.leadTimeDays} />
        </dd>
        <dt className="text-muted-foreground">{t('creditDays')}</dt>
        <dd>
          <DaysValue days={supplier.creditDays} />
        </dd>
      </dl>
      {canEdit && (
        <SupplierActions
          supplier={supplier}
          onEdit={onEdit}
          onToggle={onToggle}
        />
      )}
    </Card>
  );
};
