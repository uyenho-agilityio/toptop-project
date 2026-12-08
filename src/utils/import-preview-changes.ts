import type { ImportChangedValue, ImportValues } from '@/types';

// The values an import changes on one row, for the preview (spec Q-DUP-2): each value
// that differs from the stored one, with both. A new row has no stored values.

// The values in the order the preview lists them.
const VALUE_NAMES = [
  'status',
  'orderTime',
  'productName',
  'quantity',
  'unitPrice',
  'discount',
] as const;

const valuesOf = (values: ImportValues) => ({
  status: values.header.status,
  orderTime: values.header.orderTime,
  productName: values.fields.productName,
  quantity: values.fields.quantity,
  unitPrice: values.fields.unitPrice,
  discount: values.fields.discount,
});

export const changedValuesOf = (
  before: ImportValues | null,
  after: ImportValues,
): ImportChangedValue[] => {
  if (before === null) return [];
  const stored = valuesOf(before);
  const incoming = valuesOf(after);
  return VALUE_NAMES.filter(name => stored[name] !== incoming[name]).map(
    name => ({ field: name, from: stored[name], to: incoming[name] }),
  );
};
