import { z } from 'zod';
import {
  INVENTORY_CATEGORY_MAX_LENGTH,
  INVENTORY_CODE_MAX_LENGTH,
  INVENTORY_CODE_PATTERN,
  INVENTORY_EDIT_STATUSES,
  INVENTORY_NAME_MAX_LENGTH,
  INVENTORY_PRICE_MAX,
  INVENTORY_PAGE_SIZES,
  INVENTORY_UNIT_MAX_LENGTH,
  SLOW_MOVING_WINDOW_DAYS,
  SLOW_MOVING_WINDOW_DEFAULT,
} from '@/constants';
import {
  inventoryAttributesShape,
  inventoryAttributesUpdateShape,
} from './product-attributes';

// Validation of an inventory item (T-64, spec m3-catalog). The same rules run in the
// form and on the server. The form requires only the name and the unit (Q-CAT-7);
// a category, a code and a selling price are optional.

export const inventoryNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(INVENTORY_NAME_MAX_LENGTH);

export const inventoryUnitSchema = z
  .string()
  .trim()
  .min(1)
  .max(INVENTORY_UNIT_MAX_LENGTH);

// An empty category means none (Uncategorised, Q-CAT-5).
export const inventoryCategorySchema = z
  .string()
  .trim()
  .max(INVENTORY_CATEGORY_MAX_LENGTH);

const inventoryCodeText = z
  .string()
  .trim()
  .max(INVENTORY_CODE_MAX_LENGTH)
  .regex(
    INVENTORY_CODE_PATTERN,
    'A code uses letters, digits, dots, dashes or underscores',
  );

// On create an empty code asks the server to generate one (Q-CAT-4).
export const inventoryCreateCodeSchema = z.union([
  z.literal(''),
  inventoryCodeText,
]);

// On update a code can change but not be cleared.
export const inventoryUpdateCodeSchema = inventoryCodeText.min(1);

// A selling price in whole VND, or null for none entered.
export const inventoryPriceSchema = z.union([
  z.null(),
  z.number().int().min(0).max(INVENTORY_PRICE_MAX),
]);

export const inventoryEditStatusSchema = z.enum(INVENTORY_EDIT_STATUSES);

// Adding an item: a product name and a unit; the rest is optional.
export const createInventoryItemInputSchema = z.strictObject({
  name: inventoryNameSchema,
  unit: inventoryUnitSchema,
  category: inventoryCategorySchema.default(''),
  code: inventoryCreateCodeSchema.default(''),
  sellingPrice: inventoryPriceSchema.default(null),
  ...inventoryAttributesShape,
});

// Editing an item: any of the fields, at least one of them. The `draft` status is
// not accepted here; only an import sets it (T-65).
export const updateInventoryItemInputSchema = z
  .strictObject({
    name: inventoryNameSchema.optional(),
    unit: inventoryUnitSchema.optional(),
    category: inventoryCategorySchema.optional(),
    code: inventoryUpdateCodeSchema.optional(),
    sellingPrice: inventoryPriceSchema.optional(),
    status: inventoryEditStatusSchema.optional(),
    ...inventoryAttributesUpdateShape,
  })
  .refine(input => Object.values(input).some(value => value !== undefined), {
    message: 'Nothing to change',
  });

export type CreateInventoryItemInput = z.infer<
  typeof createInventoryItemInputSchema
>;
export type UpdateInventoryItemInput = z.infer<
  typeof updateInventoryItemInputSchema
>;

// The filters in the URL of the Inventory tab. A blank value means "all" and is
// dropped; a bad value makes the page ignore the filters (see the page).
const blankAsMissing = (value: unknown) => (value === '' ? undefined : value);

export const inventoryListSearchSchema = z.object({
  q: z.preprocess(blankAsMissing, z.string().trim().max(80).optional()),
  category: z.preprocess(
    blankAsMissing,
    z.union([z.uuid(), z.literal('none')]).optional(),
  ),
  status: z.preprocess(
    blankAsMissing,
    z.enum(INVENTORY_EDIT_STATUSES).optional(),
  ),
  pending: z.preprocess(
    blankAsMissing,
    z
      .literal('1')
      .optional()
      .transform(value => (value === '1' ? true : undefined)),
  ),
  noStock: z.preprocess(
    blankAsMissing,
    z
      .literal('1')
      .optional()
      .transform(value => (value === '1' ? true : undefined)),
  ),
  beyond: z.preprocess(
    blankAsMissing,
    z
      .literal('1')
      .optional()
      .transform(value => (value === '1' ? true : undefined)),
  ),
  // The page (from 1) and the rows per page of the table (5, 10, 15 or 20); blank means the default.
  page: z.preprocess(
    blankAsMissing,
    z
      .string()
      .regex(/^\d+$/)
      .transform(Number)
      .pipe(z.number().int().min(1).max(10_000))
      .optional(),
  ),
  pageSize: z.preprocess(
    blankAsMissing,
    z
      .string()
      .transform(Number)
      .pipe(
        z.union(
          INVENTORY_PAGE_SIZES.map(size => z.literal(size)) as [
            z.ZodLiteral<5>,
            z.ZodLiteral<10>,
            z.ZodLiteral<15>,
            z.ZodLiteral<20>,
          ],
        ),
      )
      .optional(),
  ),
});

// The slow-moving window of the overview (T-74, Q-ANL-2): 30, 60 or 90 days; missing means the default.
export const slowMovingWindowSchema = z.preprocess(
  value =>
    value === undefined || value === ''
      ? SLOW_MOVING_WINDOW_DEFAULT
      : Number(value),
  z.union(
    SLOW_MOVING_WINDOW_DAYS.map(days => z.literal(days)) as [
      z.ZodLiteral<30>,
      z.ZodLiteral<60>,
      z.ZodLiteral<90>,
    ],
  ),
);
