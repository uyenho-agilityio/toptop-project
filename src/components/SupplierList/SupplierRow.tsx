'use client';

import type { SupplierView } from '@/types';
import { SupplierActions } from './SupplierActions';
import { DaysValue, OptionalText, SupplierStatusBadge } from './SupplierValues';
import { TableCell, TableRow } from '@/components/commons';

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
  <TableRow className="border-border align-top border-b last:border-b-0">
    <TableCell className="px-lg py-md font-medium">{supplier.name}</TableCell>
    <TableCell className="px-md py-md">
      <OptionalText value={supplier.contactPerson} />
    </TableCell>
    <TableCell className="px-md py-md tabular-nums">
      <OptionalText value={supplier.phone} />
    </TableCell>
    <TableCell className="px-md py-md">
      <OptionalText value={supplier.email} />
    </TableCell>
    <TableCell className="px-md py-md">
      <DaysValue days={supplier.leadTimeDays} />
    </TableCell>
    <TableCell className="px-md py-md">
      <DaysValue days={supplier.creditDays} />
    </TableCell>
    <TableCell className="px-md py-md">
      <SupplierStatusBadge supplier={supplier} />
    </TableCell>
    {canEdit && (
      <TableCell className="px-lg py-md">
        <SupplierActions
          supplier={supplier}
          onEdit={onEdit}
          onToggle={onToggle}
        />
      </TableCell>
    )}
  </TableRow>
);
