import { ENTRY_ID_MAX_LENGTH } from './manual-entry';
import {
  INVENTORY_CATEGORY_MAX_LENGTH,
  INVENTORY_CODE_MAX_LENGTH,
  INVENTORY_NAME_MAX_LENGTH,
  INVENTORY_UNIT_MAX_LENGTH,
} from './inventory';
import { SUPPLIER_NAME_MAX_LENGTH } from './supplier';
import { LISTING_NAME_MAX_LENGTH } from './listing';

// Status and platform text limits (the platform products template, Q-TPL-2).
export const TEMPLATE_STATUS_MAX_LENGTH = 20;
export const TEMPLATE_LISTING_TEXT_MAX_LENGTH = 120;

// Template files (spec m3-catalog, T-39, Q-TPL-2): empty CSV and .xlsx files with the
// header row of the data the platforms do not export. Each column carries the rules
// of the manual entry form; the schemas in `src/schemas/template-rows.ts` run them.

export const TEMPLATE_KINDS = [
  'inventory_items',
  'opening_stock',
  'purchase_records',
  'platform_listings',
] as const;
export type TemplateKind = (typeof TEMPLATE_KINDS)[number];

// How a column's values are written. The Guide sheet of the .xlsx describes each one.
export const TEMPLATE_FORMATS = [
  'text',
  'code',
  'wholeNumber',
  'positiveWholeNumber',
  'vnd',
  'day',
] as const;
export type TemplateFormat = (typeof TEMPLATE_FORMATS)[number];

// The columns of all templates. Each key names a field of the row schemas.
export const TEMPLATE_COLUMN_KEYS = [
  'name',
  'unit',
  'category',
  'code',
  'sellingPrice',
  'itemCode',
  'quantity',
  'unitCost',
  'recordRef',
  'supplier',
  'purchaseDate',
  'dueDate',
  'purchaseUnit',
  'unitPrice',
  'platformSkuId',
  'sellerSku',
  'variation',
  'listingStatus',
  'status',
] as const;
export type TemplateColumnKey = (typeof TEMPLATE_COLUMN_KEYS)[number];

// One column: its key, whether it is required, its format and, for text, its limit.
export type TemplateColumn = {
  key: TemplateColumnKey;
  required: boolean;
  format: TemplateFormat;
  max?: number;
};

export const TEMPLATE_COLUMNS: Record<TemplateKind, readonly TemplateColumn[]> =
  {
    inventory_items: [
      {
        key: 'name',
        required: true,
        format: 'text',
        max: INVENTORY_NAME_MAX_LENGTH,
      },
      {
        key: 'unit',
        required: true,
        format: 'text',
        max: INVENTORY_UNIT_MAX_LENGTH,
      },
      {
        key: 'category',
        required: false,
        format: 'text',
        max: INVENTORY_CATEGORY_MAX_LENGTH,
      },
      {
        key: 'code',
        required: false,
        format: 'code',
        max: INVENTORY_CODE_MAX_LENGTH,
      },
      { key: 'sellingPrice', required: false, format: 'vnd' },
      {
        key: 'status',
        required: false,
        format: 'text',
        max: TEMPLATE_STATUS_MAX_LENGTH,
      },
    ],
    opening_stock: [
      {
        key: 'itemCode',
        required: true,
        format: 'code',
        max: INVENTORY_CODE_MAX_LENGTH,
      },
      { key: 'quantity', required: true, format: 'wholeNumber' },
      { key: 'unitCost', required: false, format: 'vnd' },
    ],
    purchase_records: [
      {
        key: 'recordRef',
        required: true,
        format: 'text',
        max: ENTRY_ID_MAX_LENGTH,
      },
      {
        key: 'supplier',
        required: true,
        format: 'text',
        max: SUPPLIER_NAME_MAX_LENGTH,
      },
      { key: 'purchaseDate', required: true, format: 'day' },
      { key: 'dueDate', required: false, format: 'day' },
      {
        key: 'itemCode',
        required: true,
        format: 'code',
        max: INVENTORY_CODE_MAX_LENGTH,
      },
      { key: 'quantity', required: true, format: 'positiveWholeNumber' },
      {
        key: 'purchaseUnit',
        required: false,
        format: 'text',
        max: INVENTORY_UNIT_MAX_LENGTH,
      },
      { key: 'unitPrice', required: true, format: 'vnd' },
    ],
    platform_listings: [
      {
        key: 'platformSkuId',
        required: true,
        format: 'text',
        max: TEMPLATE_LISTING_TEXT_MAX_LENGTH,
      },
      {
        key: 'sellerSku',
        required: false,
        format: 'text',
        max: TEMPLATE_LISTING_TEXT_MAX_LENGTH,
      },
      {
        key: 'name',
        required: true,
        format: 'text',
        max: LISTING_NAME_MAX_LENGTH,
      },
      {
        key: 'variation',
        required: false,
        format: 'text',
        max: TEMPLATE_LISTING_TEXT_MAX_LENGTH,
      },
      {
        key: 'listingStatus',
        required: false,
        format: 'text',
        max: TEMPLATE_STATUS_MAX_LENGTH,
      },
      {
        key: 'itemCode',
        required: false,
        format: 'code',
        max: INVENTORY_CODE_MAX_LENGTH,
      },
      { key: 'quantity', required: false, format: 'positiveWholeNumber' },
    ],
  };

// File names without the extension, and the sheet names of the .xlsx.
export const TEMPLATE_FILE_NAMES: Record<TemplateKind, string> = {
  inventory_items: 'toptop-inventory-items-template',
  opening_stock: 'toptop-opening-stock-template',
  purchase_records: 'toptop-purchase-records-template',
  platform_listings: 'toptop-platform-listings-template',
};
export const TEMPLATE_SHEET_NAME = 'Template';
export const TEMPLATE_GUIDE_SHEET_NAME = 'Guide';
