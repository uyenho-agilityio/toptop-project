// The columns of each table in the manual entry form (spec Q-MAN-1). `label` is an
// i18n key under `ManualEntry`. Each name is a key of the schema's entry.

export type FieldSpec = {
  name: string;
  label: string;
  hint?: 'day' | 'time' | 'amount' | 'signedAmount';
  optional?: boolean;
};

// The record types that save one row at a time, each row a record of its own.
export type RowRecordType = 'ad_spend' | 'settlement_line';

// The fields of an order header (one per order). The status is a select.
export const ORDER_HEADER: FieldSpec[] = [
  { name: 'platformOrderId', label: 'fields.platformOrderId' },
  { name: 'orderTime', label: 'fields.orderTime', hint: 'time' },
  { name: 'status', label: 'fields.status' },
  // Shown only for a cancelled or returned order (T-139).
  { name: 'outcome', label: 'fields.outcome', optional: true },
  {
    name: 'buyerNote',
    label: 'fields.buyerNote',
    optional: true,
  },
];

// The lines of an order: one row each.
export const ORDER_LINE: FieldSpec[] = [
  { name: 'sku', label: 'fields.sku' },
  { name: 'productName', label: 'fields.productName', optional: true },
  { name: 'quantity', label: 'fields.quantity' },
  { name: 'unitPrice', label: 'fields.unitPrice', hint: 'amount' },
  {
    name: 'discount',
    label: 'fields.discount',
    hint: 'amount',
    optional: true,
  },
];

export const AD_SPEND: FieldSpec[] = [
  { name: 'spendDate', label: 'fields.spendDate', hint: 'day' },
  { name: 'campaignId', label: 'fields.campaignId', optional: true },
  { name: 'campaignName', label: 'fields.campaignName' },
  { name: 'spend', label: 'fields.spend', hint: 'amount' },
  { name: 'impressions', label: 'fields.impressions', optional: true },
  { name: 'clicks', label: 'fields.clicks', optional: true },
  {
    name: 'attributedRevenue',
    label: 'fields.attributedRevenue',
    hint: 'amount',
    optional: true,
  },
];

export const SETTLEMENT: FieldSpec[] = [
  { name: 'settlementId', label: 'fields.settlementId' },
  { name: 'settledDate', label: 'fields.settledDate', hint: 'day' },
  { name: 'platformOrderId', label: 'fields.platformOrderId', optional: true },
  { name: 'lineReference', label: 'fields.lineReference', optional: true },
  {
    name: 'grossAmount',
    label: 'fields.grossAmount',
    hint: 'amount',
    optional: true,
  },
  {
    name: 'platformFee',
    label: 'fields.platformFee',
    hint: 'signedAmount',
    optional: true,
  },
  {
    name: 'transactionFee',
    label: 'fields.transactionFee',
    hint: 'signedAmount',
    optional: true,
  },
  {
    name: 'shippingFee',
    label: 'fields.shippingFee',
    hint: 'signedAmount',
    optional: true,
  },
  {
    name: 'adjustments',
    label: 'fields.adjustments',
    hint: 'signedAmount',
    optional: true,
  },
  {
    name: 'withheldTax',
    label: 'fields.withheldTax',
    hint: 'signedAmount',
    optional: true,
  },
  { name: 'netAmount', label: 'fields.netAmount', hint: 'signedAmount' },
];

// The columns that name a row in the confirmation.
export const SUMMARY_KEYS: Record<RowRecordType, string[]> = {
  ad_spend: ['spendDate', 'campaignName', 'spend'],
  settlement_line: ['settlementId', 'settledDate', 'netAmount'],
};

// A row with every column empty.
export const emptyRow = (specs: FieldSpec[]): Record<string, string> =>
  Object.fromEntries(specs.map(spec => [spec.name, '']));
