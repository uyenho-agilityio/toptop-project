'use client';

import type { SupplierView } from '@/types';
import { SupplierActions } from './SupplierActions';
import { DaysValue, OptionalText, SupplierStatusBadge } from './SupplierValues';

type SupplierRowProps = {
  supplier: SupplierView;
  canEdit: boolean;
  onEdit: (supplier: SupplierView) => void;
  onToggle: (supplier: SupplierView) => void;
};

// One supplier in the table (md and wider). A User gets no actions column.
export const SupplierRow = ({
  supplier,
  canEdit,
  onEdit,
  onToggle,
}: SupplierRowProps) => (
  <tr className="border-border align-top border-b last:border-b-0">
    <td className="px-lg py-md font-medium">{supplier.name}</td>
    <td className="px-md py-md">
      <OptionalText value={supplier.contactPerson} />
    </td>
    <td className="px-md py-md tabular-nums">
      <OptionalText value={supplier.phone} />
    </td>
    <td className="px-md py-md">
      <OptionalText value={supplier.email} />
    </td>
    <td className="px-md py-md">
      <DaysValue days={supplier.leadTimeDays} />
    </td>
    <td className="px-md py-md">
      <DaysValue days={supplier.creditDays} />
    </td>
    <td className="px-md py-md">
      <SupplierStatusBadge supplier={supplier} />
    </td>
    {canEdit && (
      <td className="px-lg py-md">
        <SupplierActions
          supplier={supplier}
          onEdit={onEdit}
          onToggle={onToggle}
        />
      </td>
    )}
  </tr>
);
