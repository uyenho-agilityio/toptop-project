import { z } from 'zod';
import {
  ENTRY_ID_MAX_LENGTH,
  INVENTORY_CODE_MAX_LENGTH,
  INVENTORY_UNIT_MAX_LENGTH,
  LISTING_NAME_MAX_LENGTH,
  SUPPLIER_NAME_MAX_LENGTH,
  TEMPLATE_LISTING_TEXT_MAX_LENGTH,
  TEMPLATE_STATUS_MAX_LENGTH,
  type TemplateKind,
} from '@/constants';
import {
  inventoryCategorySchema,
  inventoryCreateCodeSchema,
  inventoryNameSchema,
  inventoryPriceSchema,
  inventoryUnitSchema,
  inventoryUpdateCodeSchema,
} from './inventory-item';
import {
  NON_NEGATIVE,
  POSITIVE,
  dayText,
  optionalCount,
  optionalDay,
  optionalText,
  optionalVnd,
  requiredCount,
  requiredText,
  requiredVnd,
} from './entry-fields';

// The rows of the template files (T-39, spec m3-catalog, Q-TPL-2). Each field reuses
// the rule of the manual entry form it comes from, so a value a template accepts is a
// value the form accepts. Input is the text of a cell; output is the typed value.

// Products and inventory items: the form's rules (T-64). An empty code is generated.
const inventoryItemRowSchema = z.object({
  name: inventoryNameSchema,
  unit: inventoryUnitSchema,
  category: inventoryCategorySchema,
  code: inventoryCreateCodeSchema,
  sellingPrice: optionalVnd(NON_NEGATIVE).pipe(inventoryPriceSchema),
  status: optionalText(TEMPLATE_STATUS_MAX_LENGTH),
});

// Opening stock: an item code that is set and a whole count of 0 or more; the unit
// cost is optional (spec m3-suppliers, P-VAL-3).
const openingStockRowSchema = z.object({
  itemCode: inventoryUpdateCodeSchema,
  quantity: requiredCount(NON_NEGATIVE),
  unitCost: optionalVnd(NON_NEGATIVE),
});

// Purchase records: one line per row; rows with the same record reference make one
// record (spec m3-suppliers, Q-PUR-1 and Q-PUR-3).
const purchaseRecordRowSchema = z.object({
  recordRef: requiredText(ENTRY_ID_MAX_LENGTH),
  supplier: requiredText(SUPPLIER_NAME_MAX_LENGTH),
  purchaseDate: dayText(),
  dueDate: optionalDay(),
  itemCode: inventoryUpdateCodeSchema,
  quantity: requiredCount(POSITIVE),
  purchaseUnit: optionalText(INVENTORY_UNIT_MAX_LENGTH),
  unitPrice: requiredVnd(NON_NEGATIVE),
});

// Platform products with their item links (Q-TPL-2, the export of Q-TPL-3): one row per
// link. A product with no item yet has an empty item code and quantity; a combo has one
// row per item. The platform's own identifiers are text, never checked as codes.
const platformListingRowSchema = z.object({
  platformSkuId: requiredText(TEMPLATE_LISTING_TEXT_MAX_LENGTH),
  sellerSku: optionalText(TEMPLATE_LISTING_TEXT_MAX_LENGTH),
  name: requiredText(LISTING_NAME_MAX_LENGTH),
  variation: optionalText(TEMPLATE_LISTING_TEXT_MAX_LENGTH),
  listingStatus: optionalText(TEMPLATE_STATUS_MAX_LENGTH),
  itemCode: optionalText(INVENTORY_CODE_MAX_LENGTH),
  quantity: optionalCount(POSITIVE),
});

// The row schema of each template, by kind.
export const templateRowSchemas = {
  inventory_items: inventoryItemRowSchema,
  opening_stock: openingStockRowSchema,
  purchase_records: purchaseRecordRowSchema,
  platform_listings: platformListingRowSchema,
} satisfies Record<TemplateKind, z.ZodObject>;

export type TemplateRowSchemas = typeof templateRowSchemas;
