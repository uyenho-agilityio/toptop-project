import { z } from 'zod';
import {
  DEFAULT_TRACKING_MODE,
  LEAD_TIME_DAYS_MAX,
  MAX_OPTION_COUNT,
  OPTION_NAME_MAX_LENGTH,
  OPTION_VALUE_MAX_LENGTH,
  PURCHASE_UNIT_FACTOR_MAX,
  PURCHASE_UNIT_NAME_MAX_LENGTH,
  STOCK_QUANTITY_MAX,
  TRACKING_MODES,
} from '@/constants';

// Validation of the configuration attributes of an item (T-66). The same rules run in
// the form and on the server.

const trimmedText = (max: number) => z.string().trim().min(1).max(max);

// Up to three variant names, each unique within the product, ignoring case (Q-CAT-3).
export const inventoryOptionNamesSchema = z
  .array(trimmedText(OPTION_NAME_MAX_LENGTH))
  .max(MAX_OPTION_COUNT)
  .superRefine((names, context) => {
    const seen = new Set<string>();
    names.forEach((name, index) => {
      const key = name.toLowerCase();
      if (seen.has(key))
        context.addIssue({
          code: 'custom',
          message: 'Variant names must be different',
          path: [index],
        });
      seen.add(key);
    });
  });

// The variant values of one item, in the order of the product's names.
export const inventoryOptionValuesSchema = z
  .array(trimmedText(OPTION_VALUE_MAX_LENGTH))
  .max(MAX_OPTION_COUNT);

// A purchase unit is optional; when given it needs a name and a whole factor (Q-CAT-8).
export const inventoryPurchaseUnitSchema = z.union([
  z.null(),
  z.object({
    name: trimmedText(PURCHASE_UNIT_NAME_MAX_LENGTH),
    factor: z.number().int().min(1).max(PURCHASE_UNIT_FACTOR_MAX),
  }),
]);

export const inventoryTrackingModeSchema = z.enum(TRACKING_MODES);

const wholeAmount = (max: number) =>
  z.number().int().min(0).max(max).nullable();

// The attributes an item carries. A missing field takes its default: quantity-only
// tracking and safety stock 0 (Q-ROP-1). The lead time and reorder level stay empty
// until the Admin sets them.
export const inventoryAttributesShape = {
  trackingMode: inventoryTrackingModeSchema.default(DEFAULT_TRACKING_MODE),
  optionNames: inventoryOptionNamesSchema.default([]),
  optionValues: inventoryOptionValuesSchema.default([]),
  purchaseUnit: inventoryPurchaseUnitSchema.default(null),
  leadTimeDays: wholeAmount(LEAD_TIME_DAYS_MAX).default(null),
  safetyStock: z.number().int().min(0).max(STOCK_QUANTITY_MAX).default(0),
  reorderLevel: wholeAmount(STOCK_QUANTITY_MAX).default(null),
};

// On update each attribute is optional and gets no default, so an untouched field stays
// out of the change.
export const inventoryAttributesUpdateShape = {
  trackingMode: inventoryTrackingModeSchema.optional(),
  optionNames: inventoryOptionNamesSchema.optional(),
  optionValues: inventoryOptionValuesSchema.optional(),
  purchaseUnit: inventoryPurchaseUnitSchema.optional(),
  leadTimeDays: wholeAmount(LEAD_TIME_DAYS_MAX).optional(),
  safetyStock: z.number().int().min(0).max(STOCK_QUANTITY_MAX).optional(),
  reorderLevel: wholeAmount(STOCK_QUANTITY_MAX).optional(),
};

export const inventoryAttributesSchema = z.object(inventoryAttributesShape);

export type InventoryAttributesInput = z.infer<
  typeof inventoryAttributesSchema
>;
