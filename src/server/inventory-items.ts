import 'server-only';

import {
  and,
  asc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import {
  INVENTORY_GENERATED_CODE_ATTEMPTS,
  INVENTORY_ITEM_RECORD_TYPE,
  OPTION_NAMES_IN_USE_REASON,
  type InventoryItemStatus,
  type TrackingMode,
  INVENTORY_PAGE_SIZE_DEFAULT,
} from '@/constants';
import type {
  CreateInventoryItemInput,
  UpdateInventoryItemInput,
} from '@/schemas';
import type {
  BusinessScope,
  InventoryItemView,
  InventoryListFilter,
  InventoryListPage,
} from '@/types';
import {
  displayStock,
  escapeLikePattern,
  generateSkuCode,
  itemVariantText,
} from '@/utils';
import { recordChange } from './change-log';
import {
  isUniqueViolation,
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { assertModeChangeIn } from './lots';
import {
  listingComponent,
  product,
  productCategory,
  sku,
  skuPurchaseUnit,
  stockLot,
  stockMovement,
} from './database/tables';
import { appToday, expiringSkuIdsIn } from './lot-stock';
import { readIn } from './expiry-setting';
import { assertAdmin, canOpenModule } from './module-access';

// Inventory items (T-64, spec m3-catalog, Q-CAT-1 to Q-CAT-6, Q-PERM-1). Every function
// runs inside `withBusiness`, so it only sees the caller's Business. The list needs the
// `inventory` permission; writes need the Admin role (checked here, not only in the
// route). Items are deactivated, never deleted (Q-CAT-6).

export class InventoryItemError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    // A machine-readable reason, so the screen can say what to change (optional).
    public readonly reason?: string,
  ) {
    super(message);
  }
}

const NOT_FOUND = 'Item not found';
const CODE_TAKEN = 'An item with this code already exists in this Business';
const OPTION_VALUES_TOO_MANY =
  'An item has more variant values than the product has variant names';
const OPTION_NAMES_IN_USE =
  'The product has other items, so its variant names cannot change in number';
const NO_ACCESS = 'No access to the inventory';

type Context = BusinessContext;

// The columns of one item row: the item, its product and the product's category.
// The ledger of each item as a subquery (T-72): its sum, whether a count was posted (T-74
// Q-STK-7), and the quantity in lots that have expired (Q-TRK-3). Filters and paging run on
// these in SQL, so the list is cut by the database, not in memory.
const ledgerSubquery = (context: Context) =>
  context.tx
    .select({
      skuId: stockMovement.skuId,
      total: sql<number>`coalesce(sum(${stockMovement.quantity}), 0)::int`.as(
        'total',
      ),
      counted:
        sql<boolean>`bool_or(${stockMovement.movementType} = 'count')`.as(
          'counted',
        ),
    })
    .from(stockMovement)
    .where(eq(stockMovement.businessId, context.businessId))
    .groupBy(stockMovement.skuId)
    .as('item_ledger');

const expiredSubquery = (context: Context) =>
  context.tx
    .select({
      skuId: stockLot.skuId,
      expired: sql<number>`coalesce(sum(${stockMovement.quantity}), 0)::int`.as(
        'expired',
      ),
    })
    .from(stockLot)
    .leftJoin(
      stockMovement,
      and(
        eq(stockMovement.businessId, stockLot.businessId),
        eq(stockMovement.lotId, stockLot.id),
      ),
    )
    .where(
      and(
        eq(stockLot.businessId, context.businessId),
        lt(stockLot.expiresOn, appToday()),
      ),
    )
    .groupBy(stockLot.skuId)
    .as('item_expired');

// The stock each item shows, by sku id (T-156): null until its opening stock is counted.
// Built on the same ledger and expiry subqueries as the item list.
export const shownStockOf = async (
  context: Context,
  skuIds: string[],
): Promise<Map<string, number | null>> => {
  const shown = new Map<string, number | null>();
  if (skuIds.length === 0) return shown;
  const ledger = ledgerSubquery(context);
  const expired = expiredSubquery(context);
  const rows = await context.tx
    .select({
      skuId: ledger.skuId,
      total: ledger.total,
      counted: ledger.counted,
      expired: expired.expired,
    })
    .from(ledger)
    .leftJoin(expired, eq(expired.skuId, ledger.skuId))
    .where(inArray(ledger.skuId, skuIds));
  for (const row of rows) {
    shown.set(
      row.skuId,
      row.counted
        ? displayStock((row.total ?? 0) - (row.expired ?? 0)).shown
        : null,
    );
  }
  return shown;
};

type LedgerJoin = ReturnType<typeof ledgerSubquery>;
type ExpiredJoin = ReturnType<typeof expiredSubquery>;

const selectItems = (
  context: Context,
  conditions: (SQL | undefined)[],
  ledger: LedgerJoin,
  expired: ExpiredJoin,
) =>
  context.tx
    .select({
      id: sku.id,
      productId: sku.productId,
      productName: product.name,
      optionValues: sku.optionValues,
      code: sku.code,
      unit: sku.unit,
      salePrice: sku.salePrice,
      manualReorderLevel: sku.manualReorderLevel,
      status: sku.status,
      categoryId: product.categoryId,
      categoryName: productCategory.name,
      trackingMode: product.trackingMode,
      optionNames: product.optionNames,
      safetyStock: sku.safetyStock,
      leadTimeDays: sku.leadTimeDays,
      purchaseUnitName: skuPurchaseUnit.name,
      purchaseUnitFactor: skuPurchaseUnit.factor,
      ledgerTotal: sql<number>`coalesce(${ledger.total}, 0)`,
      ledgerCounted: sql<boolean>`coalesce(${ledger.counted}, false)`,
      expiredTotal: sql<number>`coalesce(${expired.expired}, 0)`,
      // The number of items that match the filter, on every row (for the total and the paging).
      matchedCount: sql<number>`count(*) over ()::int`,
    })
    .from(sku)
    .leftJoin(ledger, eq(ledger.skuId, sku.id))
    .leftJoin(expired, eq(expired.skuId, sku.id))
    .innerJoin(
      product,
      and(
        eq(product.businessId, sku.businessId),
        eq(product.id, sku.productId),
      ),
    )
    .leftJoin(
      productCategory,
      and(
        eq(productCategory.businessId, product.businessId),
        eq(productCategory.id, product.categoryId),
      ),
    )
    .leftJoin(
      skuPurchaseUnit,
      and(
        eq(skuPurchaseUnit.businessId, sku.businessId),
        eq(skuPurchaseUnit.skuId, sku.id),
      ),
    )
    .where(and(eq(sku.businessId, context.businessId), ...conditions))
    .orderBy(asc(product.name), asc(sku.code));

type ItemRow = Awaited<ReturnType<typeof selectItems>>[number];

// The ledger of one item: its sum, and whether a stock count (its opening stock) was posted
// (T-72, Q-STK-2, Q-STK-7).
// `expired` is the balance of lots that have passed their expiry date: it is not sellable and is
// taken off the figure shown (T-68, Q-TRK-3), even before the lot is written off.
export type LedgerFigure = { total: number; counted: boolean; expired: number };

// The view the list and the API send. The main supplier is not known yet (T-76), so it is
// null. Stock comes from the ledger: null until the opening stock is entered, and never
// negative (P-STK-1). No purchase money is ever part of it (Q-PERM-1).
const toView = (
  row: ItemRow,
  ledger?: LedgerFigure,
  hasExpiringLot = false,
): InventoryItemView => {
  const counted = ledger?.counted ?? false;
  const displayed = displayStock((ledger?.total ?? 0) - (ledger?.expired ?? 0));
  return {
    id: row.id,
    productId: row.productId,
    name: row.productName,
    variant: itemVariantText(row.optionValues),
    code: row.code,
    categoryId: row.categoryId ?? null,
    categoryName: row.categoryName ?? null,
    unit: row.unit,
    sellingPrice: row.salePrice ?? null,
    mainSupplierName: null,
    stock: counted ? displayed.shown : null,
    beyondStock: counted ? displayed.beyondStock : 0,
    reorderLevel: row.manualReorderLevel ?? null,
    status: row.status as InventoryItemStatus,
    openingStockEntered: counted,
    trackingMode: row.trackingMode as TrackingMode,
    optionNames: [...row.optionNames],
    optionValues: [...row.optionValues],
    purchaseUnit:
      row.purchaseUnitName && row.purchaseUnitFactor
        ? { name: row.purchaseUnitName, factor: row.purchaseUnitFactor }
        : null,
    leadTimeDays: row.leadTimeDays ?? null,
    safetyStock: row.safetyStock,
    hasExpiringLot,
  };
};

// The ledger figures of the given items, read in one query (T-72). An item with no line has
// no entry in the map.
export const ledgerOf = async (
  context: BusinessContext,
  skuIds: string[],
): Promise<Map<string, LedgerFigure>> => {
  if (skuIds.length === 0) return new Map();
  const rows = await context.tx
    .select({
      skuId: stockMovement.skuId,
      total: sql<number>`coalesce(sum(${stockMovement.quantity}), 0)::int`,
      counted: sql<boolean>`bool_or(${stockMovement.movementType} = 'count')`,
    })
    .from(stockMovement)
    .where(
      and(
        eq(stockMovement.businessId, context.businessId),
        inArray(stockMovement.skuId, skuIds),
      ),
    )
    .groupBy(stockMovement.skuId);
  const expiredRows = await context.tx
    .select({
      skuId: stockLot.skuId,
      expired: sql<number>`coalesce(sum(${stockMovement.quantity}), 0)::int`,
    })
    .from(stockLot)
    .leftJoin(
      stockMovement,
      and(
        eq(stockMovement.businessId, stockLot.businessId),
        eq(stockMovement.lotId, stockLot.id),
      ),
    )
    .where(
      and(
        eq(stockLot.businessId, context.businessId),
        inArray(stockLot.skuId, skuIds),
        lt(stockLot.expiresOn, appToday()),
      ),
    )
    .groupBy(stockLot.skuId);
  const expiredBySku = new Map(
    expiredRows.map(row => [row.skuId, Number(row.expired)]),
  );
  return new Map(
    rows.map(row => [
      row.skuId,
      {
        total: Number(row.total),
        counted: Boolean(row.counted),
        expired: expiredBySku.get(row.skuId) ?? 0,
      },
    ]),
  );
};

// Keeps the variant values within the product's variant names (Q-CAT-3).
const assertValuesFit = (
  optionValues: readonly string[],
  optionNames: readonly string[],
) => {
  if (optionValues.length > optionNames.length)
    throw new InventoryItemError(400, OPTION_VALUES_TOO_MANY);
};

// Sets the item's purchase unit, or clears it when the Admin leaves it empty (Q-CAT-8).
const writePurchaseUnit = async (
  { tx, businessId }: Context,
  skuId: string,
  purchaseUnit: { name: string; factor: number } | null,
) => {
  if (purchaseUnit === null) {
    await tx
      .delete(skuPurchaseUnit)
      .where(
        and(
          eq(skuPurchaseUnit.businessId, businessId),
          eq(skuPurchaseUnit.skuId, skuId),
        ),
      );
    return;
  }
  await tx
    .insert(skuPurchaseUnit)
    .values({
      businessId,
      skuId,
      name: purchaseUnit.name,
      factor: purchaseUnit.factor,
    })
    .onConflictDoUpdate({
      target: [skuPurchaseUnit.businessId, skuPurchaseUnit.skuId],
      set: {
        name: purchaseUnit.name,
        factor: purchaseUnit.factor,
        updatedAt: sql`now()`,
      },
    });
};

// One item of the caller's Business by id. Another Business's item is not found.
const findItem = async (context: Context, skuId: string) => {
  const [row] = await selectItems(
    context,
    [eq(sku.id, skuId)],
    ledgerSubquery(context),
    expiredSubquery(context),
  ).limit(1);
  if (!row) throw new InventoryItemError(404, NOT_FOUND);
  return toView(row);
};

// Whether another item of the Business already uses this code, ignoring case and
// surrounding spaces (Q-CAT-4). The unique index is the last guard.
const isCodeTaken = async (
  { tx, businessId }: Context,
  code: string,
  exceptSkuId?: string,
) => {
  const [row] = await tx
    .select({ id: sku.id })
    .from(sku)
    .where(
      and(
        eq(sku.businessId, businessId),
        sql`lower(btrim(${sku.code})) = ${code.trim().toLowerCase()}`,
        exceptSkuId ? ne(sku.id, exceptSkuId) : undefined,
      ),
    )
    .limit(1);
  return row !== undefined;
};

// A code the Business does not use yet, for an item saved with no code (Q-CAT-4).
export const freeGeneratedCode = async (context: Context): Promise<string> => {
  for (
    let attempt = 0;
    attempt < INVENTORY_GENERATED_CODE_ATTEMPTS;
    attempt++
  ) {
    const candidate = generateSkuCode();
    if (!(await isCodeTaken(context, candidate))) return candidate;
  }
  throw new InventoryItemError(409, CODE_TAKEN);
};

// The category with this name in the Business, created on first use. An empty name
// means no category (Uncategorised, Q-CAT-5).
const resolveCategoryId = async (
  { tx, businessId }: Context,
  name: string,
): Promise<string | null> => {
  if (name === '') return null;
  const [existing] = await tx
    .select({ id: productCategory.id })
    .from(productCategory)
    .where(
      and(
        eq(productCategory.businessId, businessId),
        sql`lower(btrim(${productCategory.name})) = ${name.trim().toLowerCase()}`,
      ),
    )
    .limit(1);
  if (existing) return existing.id;

  const [created] = await tx
    .insert(productCategory)
    .values({ businessId, name })
    .returning({ id: productCategory.id });
  return created.id;
};

const createItemIn = async (
  context: Context,
  input: CreateInventoryItemInput,
): Promise<InventoryItemView> => {
  await assertAdmin(context);
  if (input.code !== '' && (await isCodeTaken(context, input.code)))
    throw new InventoryItemError(409, CODE_TAKEN);
  const code =
    input.code !== '' ? input.code : await freeGeneratedCode(context);
  const categoryId = await resolveCategoryId(context, input.category);

  assertValuesFit(input.optionValues, input.optionNames);

  const [productRow] = await context.tx
    .insert(product)
    .values({
      businessId: context.businessId,
      name: input.name,
      categoryId,
      optionNames: input.optionNames,
      trackingMode: input.trackingMode,
    })
    .returning({ id: product.id });
  const [skuRow] = await context.tx
    .insert(sku)
    .values({
      businessId: context.businessId,
      productId: productRow.id,
      code,
      unit: input.unit,
      salePrice: input.sellingPrice,
      optionValues: input.optionValues,
      manualReorderLevel: input.reorderLevel,
      leadTimeDays: input.leadTimeDays,
      safetyStock: input.safetyStock,
      status: 'active',
    })
    .returning({ id: sku.id });
  if (input.purchaseUnit)
    await writePurchaseUnit(context, skuRow.id, input.purchaseUnit);

  await recordChange(context, {
    action: 'inventory_item.created',
    recordType: INVENTORY_ITEM_RECORD_TYPE,
    recordId: skuRow.id,
    after: {
      name: input.name,
      unit: input.unit,
      code,
      category: input.category || null,
      sellingPrice: input.sellingPrice,
      status: 'active',
      trackingMode: input.trackingMode,
      optionNames: input.optionNames,
      optionValues: input.optionValues,
      purchaseUnit: input.purchaseUnit,
      leadTimeDays: input.leadTimeDays,
      safetyStock: input.safetyStock,
      reorderLevel: input.reorderLevel,
    },
  });
  return findItem(context, skuRow.id);
};

// The fields the change log records for an item (the product name and category are
// shared by its product, so they are logged with it).
const loggedFields = (view: InventoryItemView) => ({
  name: view.name,
  unit: view.unit,
  code: view.code,
  category: view.categoryName,
  sellingPrice: view.sellingPrice,
  status: view.status,
  trackingMode: view.trackingMode,
  optionNames: view.optionNames,
  optionValues: view.optionValues,
  purchaseUnit: view.purchaseUnit,
  leadTimeDays: view.leadTimeDays,
  safetyStock: view.safetyStock,
  reorderLevel: view.reorderLevel,
});

type Fields = ReturnType<typeof loggedFields>;

// Only the fields that differ, before and after (Q-LOG-1: the change, not a copy).
const changedOf = (
  before: Fields,
  after: Fields,
  keys: readonly (keyof Fields)[],
) => {
  const changed = keys.filter(
    key => JSON.stringify(before[key]) !== JSON.stringify(after[key]),
  );
  const pick = (source: Fields) =>
    Object.fromEntries(changed.map(key => [key, source[key]]));
  return { changed, before: pick(before), after: pick(after) };
};

const OTHER_FIELDS = [
  'name',
  'unit',
  'code',
  'category',
  'sellingPrice',
  'trackingMode',
  'optionNames',
  'optionValues',
  'purchaseUnit',
  'leadTimeDays',
  'safetyStock',
  'reorderLevel',
] as const satisfies readonly (keyof Fields)[];

// Whether a platform link uses the item (T-65, Q9).
const isInLink = async ({ tx, businessId }: Context, skuId: string) => {
  const [row] = await tx
    .select({ id: listingComponent.id })
    .from(listingComponent)
    .where(
      and(
        eq(listingComponent.businessId, businessId),
        eq(listingComponent.skuId, skuId),
      ),
    )
    .limit(1);
  return row !== undefined;
};

export type UpdateItemOptions = { confirmLinkedDeactivation?: boolean };

const updateItemIn = async (
  context: Context,
  skuId: string,
  input: UpdateInventoryItemInput,
  options: UpdateItemOptions = {},
): Promise<InventoryItemView> => {
  await assertAdmin(context);
  const before = await findItem(context, skuId);
  // A changed tracking mode needs the stock on hand split into lots (T-67, P-STK-3).
  if (
    input.trackingMode !== undefined &&
    input.trackingMode !== before.trackingMode
  )
    await assertModeChangeIn(context, before.productId, input.trackingMode);
  // Deactivating an item that a platform link uses needs the Admin's confirmation (Q9).
  if (
    input.status === 'inactive' &&
    before.status !== 'inactive' &&
    !options.confirmLinkedDeactivation &&
    (await isInLink(context, skuId))
  )
    throw new InventoryItemError(
      409,
      'This item is in a platform link',
      'item-in-link',
    );
  if (
    input.code !== undefined &&
    (await isCodeTaken(context, input.code, skuId))
  )
    throw new InventoryItemError(409, CODE_TAKEN);

  // The variant names belong to the product. Their number may change only when this is
  // the product's only item, because the other items' values would no longer fit.
  const namesChange =
    input.optionNames !== undefined &&
    input.optionNames.length !== before.optionNames.length;
  if (namesChange) {
    const [other] = await context.tx
      .select({ id: sku.id })
      .from(sku)
      .where(
        and(
          eq(sku.businessId, context.businessId),
          eq(sku.productId, before.productId),
          ne(sku.id, skuId),
        ),
      )
      .limit(1);
    if (other)
      throw new InventoryItemError(
        409,
        OPTION_NAMES_IN_USE,
        OPTION_NAMES_IN_USE_REASON,
      );
  }
  const optionNames = input.optionNames ?? before.optionNames;
  // A change in the number of names clears this item's values unless new ones are sent.
  const optionValues =
    input.optionValues ?? (namesChange ? [] : before.optionValues);
  assertValuesFit(optionValues, optionNames);

  const productChanges: {
    name?: string;
    categoryId?: string | null;
    optionNames?: string[];
    trackingMode?: TrackingMode;
  } = {};
  if (input.name !== undefined) productChanges.name = input.name;
  if (input.optionNames !== undefined)
    productChanges.optionNames = input.optionNames;
  if (input.trackingMode !== undefined)
    productChanges.trackingMode = input.trackingMode;
  if (input.category !== undefined)
    productChanges.categoryId = await resolveCategoryId(
      context,
      input.category,
    );
  if (Object.keys(productChanges).length > 0)
    await context.tx
      .update(product)
      .set(productChanges)
      .where(
        and(
          eq(product.businessId, context.businessId),
          eq(product.id, before.productId),
        ),
      );

  const skuChanges: Partial<typeof sku.$inferInsert> = {};
  if (input.unit !== undefined) skuChanges.unit = input.unit;
  if (input.code !== undefined) skuChanges.code = input.code;
  if (input.sellingPrice !== undefined)
    skuChanges.salePrice = input.sellingPrice;
  if (input.status !== undefined) skuChanges.status = input.status;
  if (input.reorderLevel !== undefined)
    skuChanges.manualReorderLevel = input.reorderLevel;
  if (input.leadTimeDays !== undefined)
    skuChanges.leadTimeDays = input.leadTimeDays;
  if (input.safetyStock !== undefined)
    skuChanges.safetyStock = input.safetyStock;
  if (input.optionValues !== undefined || namesChange)
    skuChanges.optionValues = optionValues;
  if (Object.keys(skuChanges).length > 0)
    await context.tx
      .update(sku)
      .set(skuChanges)
      .where(and(eq(sku.businessId, context.businessId), eq(sku.id, skuId)));

  if (input.purchaseUnit !== undefined)
    await writePurchaseUnit(context, skuId, input.purchaseUnit);

  const after = await findItem(context, skuId);
  const oldFields = loggedFields(before);
  const newFields = loggedFields(after);

  if (oldFields.status !== newFields.status) {
    const action =
      newFields.status === 'inactive'
        ? 'inventory_item.deactivated'
        : oldFields.status === 'inactive'
          ? 'inventory_item.reactivated'
          : 'inventory_item.updated';
    await recordChange(context, {
      action,
      recordType: INVENTORY_ITEM_RECORD_TYPE,
      recordId: skuId,
      before: { status: oldFields.status },
      after: { status: newFields.status },
    });
  }

  const edit = changedOf(oldFields, newFields, OTHER_FIELDS);
  if (edit.changed.length > 0)
    await recordChange(context, {
      action: 'inventory_item.updated',
      recordType: INVENTORY_ITEM_RECORD_TYPE,
      recordId: skuId,
      before: edit.before,
      after: edit.after,
    });

  return after;
};

// A unique violation from a race between two saves becomes the same refusal as the
// check above (the transaction has already rolled back).
const refuseTakenCode = (error: unknown): never => {
  if (isUniqueViolation(error)) throw new InventoryItemError(409, CODE_TAKEN);
  throw error;
};

// Adds a product with one active item (Admin only). The code is generated when empty.
export const createInventoryItem = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: CreateInventoryItemInput,
): Promise<InventoryItemView> =>
  withBusiness(db, scope, context => createItemIn(context, input)).catch(
    refuseTakenCode,
  );

// Changes an item's fields or status (Admin only). Setting `inactive` deactivates it.
export const updateInventoryItem = (
  db: TenantDatabase,
  scope: BusinessScope,
  skuId: string,
  input: UpdateInventoryItemInput,
  options: UpdateItemOptions = {},
): Promise<InventoryItemView> =>
  withBusiness(db, scope, context =>
    updateItemIn(context, skuId, input, options),
  ).catch(refuseTakenCode);

// The Inventory list (T-64): the items of the caller's Business, with the search and
// the filters, and the categories for the filter. Needs the `inventory` permission.
export const listInventoryItems = (
  db: TenantDatabase,
  scope: BusinessScope,
  filter: InventoryListFilter = {},
): Promise<InventoryListPage> =>
  withBusiness(db, scope, async context => {
    if (!(await canOpenModule(context, 'inventory')))
      throw new InventoryItemError(403, NO_ACCESS);

    const conditions: (SQL | undefined)[] = [];
    if (filter.q) {
      const pattern = `%${escapeLikePattern(filter.q)}%`;
      conditions.push(
        or(ilike(product.name, pattern), ilike(sku.code, pattern)),
      );
    }
    if (filter.category === 'none') conditions.push(isNull(product.categoryId));
    else if (filter.category)
      conditions.push(eq(product.categoryId, filter.category));
    if (filter.status) conditions.push(eq(sku.status, filter.status));
    if (filter.pending) conditions.push(eq(sku.status, 'draft'));

    // The ledger figures and the lots that expired, as subqueries, so the filters and the paging run in SQL.
    const ledger = ledgerSubquery(context);
    const expired = expiredSubquery(context);
    if (filter.noStock)
      conditions.push(sql`not coalesce(${ledger.counted}, false)`);
    if (filter.beyond)
      conditions.push(
        sql`coalesce(${ledger.counted}, false) and coalesce(${ledger.total}, 0) - coalesce(${expired.expired}, 0) < 0`,
      );

    const pageSize = filter.pageSize ?? INVENTORY_PAGE_SIZE_DEFAULT;
    const requested = Math.max(1, filter.page ?? 1);
    const pageRows = (page: number) =>
      selectItems(context, conditions, ledger, expired)
        .limit(pageSize)
        .offset((page - 1) * pageSize);
    let current = requested;
    let rows = await pageRows(current);
    // A page past the last one shows the first page, as the paging footer then reads.
    if (rows.length === 0 && requested > 1) {
      current = 1;
      rows = await pageRows(current);
    }
    const total = rows[0]?.matchedCount ?? 0;
    const offset = (current - 1) * pageSize;

    const { warnDays } = await readIn(context);
    const expiring = await expiringSkuIdsIn(context, appToday(), warnDays);
    const items = rows.map(row =>
      toView(
        row,
        {
          total: row.ledgerTotal,
          counted: row.ledgerCounted,
          expired: row.expiredTotal,
        },
        expiring.has(row.id),
      ),
    );
    const paged = {
      items,
      total,
      page: current,
      pageCount: Math.max(1, Math.ceil(total / pageSize)),
      from: total === 0 ? 0 : offset + 1,
      to: Math.min(total, offset + rows.length),
    };

    const categories = await context.tx
      .select({ id: productCategory.id, name: productCategory.name })
      .from(productCategory)
      .where(eq(productCategory.businessId, context.businessId))
      .orderBy(asc(productCategory.name));
    const [categorised] = await context.tx
      .select({ id: product.id })
      .from(product)
      .where(
        and(
          eq(product.businessId, context.businessId),
          isNotNull(product.categoryId),
        ),
      )
      .limit(1);
    const hasCategories = Boolean(filter.category) || Boolean(categorised);
    const [withVariants] = await context.tx
      .select({ id: product.id })
      .from(product)
      .where(
        and(
          eq(product.businessId, context.businessId),
          sql`cardinality(${product.optionNames}) > 0`,
        ),
      )
      .limit(1);
    const hasVariants = Boolean(withVariants);

    const { page: pageNumber, pageCount, from, to } = paged;
    return {
      items,
      paging: {
        page: pageNumber,
        pageSize,
        pageCount,
        total,
        from,
        to,
      },
      categories,
      hasCategories,
      hasVariants,
    };
  });
