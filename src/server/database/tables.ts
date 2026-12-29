import 'server-only';

import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { businessIsolation, businessInsert, businessRead } from './policies';

// Drizzle tables (design docs/design/m1-data-model.md). Columns are snake_case
// in the database through Drizzle `casing`.

// ---- Lookup lists ----

// Lookup lists. Rows are filled by migrations and read-only for the app role.
// Labels are i18n keys in `src/i18n/messages`, not columns.

export const sellerType = pgTable('seller_type', {
  code: text().primaryKey(),
  sortOrder: integer().notNull(),
  isActive: boolean().notNull().default(true),
});

export const platform = pgTable('platform', {
  code: text().primaryKey(),
  sortOrder: integer().notNull(),
});

export const recordSource = pgTable('record_source', {
  code: text().primaryKey(),
});

// `module` is reserved in Next.js lint, so the export is `appModule`.
export const appModule = pgTable('module', {
  code: text().primaryKey(),
  sortOrder: integer().notNull(),
  grantableToUser: boolean().notNull().default(true),
});

export const permissionLevel = pgTable('permission_level', {
  code: text().primaryKey(),
  rank: integer().notNull(),
});

// ---- Better Auth ----

// Better Auth tables (core and Organization plugin). The keys keep Better Auth's
// field names; columns are snake_case through Drizzle `casing`. They have no
// tenant RLS (decision D-1): code outside the auth layer reads `member` and
// `invitation` only through the Business-scoped helper.

const createdAt = () =>
  timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const user = pgTable(
  'user',
  {
    id: text().primaryKey(),
    name: text().notNull(),
    email: text().notNull().unique(),
    emailVerified: boolean().notNull().default(false),
    image: text(),
    // Added by TopTop (T-125).
    status: text().notNull().default('active'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    check('user_status_check', sql`${table.status} in ('active', 'suspended')`),
  ],
);

export const session = pgTable(
  'session',
  {
    id: text().primaryKey(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    token: text().notNull().unique(),
    ipAddress: text(),
    userAgent: text(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    // The request's Business, set by the Organization plugin.
    activeOrganizationId: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [index('session_user_id_idx').on(table.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text().primaryKey(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    password: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [index('account_user_id_idx').on(table.userId)],
);

export const verification = pgTable(
  'verification',
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [index('verification_identifier_idx').on(table.identifier)],
);

// One Business.
export const organization = pgTable(
  'organization',
  {
    id: text().primaryKey(),
    name: text().notNull().unique(),
    slug: text().notNull().unique(),
    logo: text(),
    metadata: text(),
    // Added by TopTop. Nullable until Business creation (T-122) sets it.
    sellerTypeCode: text().references(() => sellerType.code, {
      onDelete: 'restrict',
    }),
    status: text().notNull().default('active'),
    createdAt: createdAt(),
  },
  table => [
    check(
      'organization_status_check',
      sql`${table.status} in ('active', 'suspended')`,
    ),
  ],
);

export const member = pgTable(
  'member',
  {
    id: text().primaryKey(),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: text().notNull(),
    createdAt: createdAt(),
  },
  table => [
    index('member_organization_id_idx').on(table.organizationId),
    index('member_user_id_idx').on(table.userId),
    // Target of composite foreign keys from tenant tables (member_permission, T-13).
    uniqueIndex('member_organization_id_id_key').on(
      table.organizationId,
      table.id,
    ),
    // One Admin per Business (Q-AUTH-10).
    uniqueIndex('member_one_admin_per_business')
      .on(table.organizationId)
      .where(sql`${table.role} = 'admin'`),
    check('member_role_check', sql`${table.role} in ('admin', 'user')`),
  ],
);

export const invitation = pgTable(
  'invitation',
  {
    id: text().primaryKey(),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    email: text().notNull(),
    role: text(),
    status: text().notNull().default('pending'),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    inviterId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    // SHA-256 (hex) of the random invitation token (T-11). The token itself is
    // shown once, in the link, and never stored. Nullable only for rows made
    // before T-11.
    tokenHash: text().unique(),
    createdAt: createdAt(),
  },
  table => [
    index('invitation_organization_id_idx').on(table.organizationId),
    index('invitation_email_idx').on(table.email),
  ],
);

// Per-module access of a User in one Business (T-13, design m1-data-model). One
// row per (member, module) at View; no row means No Access. An Admin's access
// comes from the role, so an Admin has no rows. Tenant table: RLS by Business.
export const memberPermission = pgTable(
  'member_permission',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    memberId: text().notNull(),
    moduleCode: text()
      .notNull()
      .references(() => appModule.code, { onDelete: 'restrict' }),
    levelCode: text()
      .notNull()
      .references(() => permissionLevel.code, { onDelete: 'restrict' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    // The grant must point at a member of the same Business.
    foreignKey({
      columns: [table.businessId, table.memberId],
      foreignColumns: [member.organizationId, member.id],
    }).onDelete('cascade'),
    unique('member_permission_member_id_module_code_key').on(
      table.memberId,
      table.moduleCode,
    ),
    // Tax is never granted to a User (T-16).
    check('member_permission_not_tax_check', sql`${table.moduleCode} <> 'tax'`),
    businessIsolation('member_permission_business_isolation'),
  ],
);

// Better Auth rate limit counters (spec Q-SEC-4): one row per client IP and
// path, shared by every Worker instance. No Business data, so no tenant RLS.
export const rateLimit = pgTable('rate_limit', {
  id: text().primaryKey(),
  key: text().notNull().unique(),
  count: integer().notNull(),
  lastRequest: bigint({ mode: 'number' }).notNull(),
});

// What the System Admin did and when (T-125, Q-SYS-6): one row per status change.
// Not a tenant table: it belongs to the System Console, so no RLS. Written and
// read only by System Admin code (log viewer in M7).
export const systemAuditLog = pgTable(
  'system_audit_log',
  {
    id: uuid().primaryKey().defaultRandom(),
    actorUserId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    action: text().notNull(),
    targetType: text().notNull(),
    targetId: text().notNull(),
    // The Business concerned, when the action is about one; reference only.
    businessId: text(),
    details: jsonb(),
    createdAt: createdAt(),
  },
  table => [
    check(
      'system_audit_log_target_type_check',
      sql`${table.targetType} in ('user', 'business', 'invitation')`,
    ),
  ],
);

// ---- Tenant tables ----

// Who changed what and when, per Business (T-08, Q-LOG-1). Append-only for the
// app role (Q-LOG-2): it has INSERT and SELECT only. Written in the same
// transaction as the change it records. Tokens and secrets are never written.
export const dataChangeLog = pgTable(
  'data_change_log',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    actorUserId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    action: text().notNull(),
    recordType: text().notNull(),
    recordId: text().notNull(),
    before: jsonb(),
    after: jsonb(),
    createdAt: createdAt(),
  },
  table => [
    index('data_change_log_business_created_idx').on(
      table.businessId,
      table.createdAt,
    ),
    check(
      'data_change_log_record_type_check',
      sql`${table.recordType} in ('shop', 'connection', 'import', 'manual_entry', 'member', 'invitation', 'inventory_item', 'supplier', 'purchase_record', 'cost_setting', 'unit_cost_estimate', 'claim')`,
    ),
    businessRead('data_change_log_business_read'),
    businessInsert('data_change_log_business_insert'),
  ],
);

// Tenant table: RLS by Business (Q-FND-2).
export const shop = pgTable(
  'shop',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    name: text().notNull(),
    platformCode: text()
      .notNull()
      .references(() => platform.code, { onDelete: 'restrict' }),
    status: text().notNull().default('active'),
    sourceCode: text()
      .notNull()
      .references(() => recordSource.code, { onDelete: 'restrict' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  table => [
    index('shop_business_id_idx').on(table.businessId),
    unique('shop_business_id_name_key').on(table.businessId, table.name),
    // Names are unique per Business without regard to case or surrounding spaces
    // (Q-SHOP-3); the service checks it too, this index is the last guard.
    uniqueIndex('shop_business_id_normalized_name_key').on(
      table.businessId,
      sql`lower(btrim(${table.name}))`,
    ),
    check('shop_name_check', sql`char_length(${table.name}) between 1 and 80`),
    // Targets of composite foreign keys from platform_connection (M2) and orders (M4).
    unique('shop_business_id_id_key').on(table.businessId, table.id),
    unique('shop_business_id_id_platform_code_key').on(
      table.businessId,
      table.id,
      table.platformCode,
    ),
    check('shop_status_check', sql`${table.status} in ('active', 'inactive')`),
    businessIsolation('shop_business_isolation'),
  ],
);

// One connection per shop (T-31A, design m1-data-model "Platform connections",
// decision D-3). The row stays after a disconnect (status `disconnected`, tokens
// cleared). Tokens are AES-GCM ciphertext (Q-CON-3). Tenant table: RLS by Business.
export const platformConnection = pgTable(
  'platform_connection',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    shopId: uuid().notNull(),
    platformCode: text()
      .notNull()
      .references(() => platform.code, { onDelete: 'restrict' }),
    status: text().notNull().default('connected'),
    externalShopId: text(),
    externalShopName: text(),
    accessTokenEncrypted: text(),
    refreshTokenEncrypted: text(),
    tokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scopes: text().array(),
    connectedAt: timestamp({ withTimezone: true }),
    disconnectedAt: timestamp({ withTimezone: true }),
    lastSyncAt: timestamp({ withTimezone: true }),
    lastSyncStatus: text(),
    lastError: text(),
    lastErrorAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  table => [
    // The connection stays in the shop's Business and on the shop's platform.
    foreignKey({
      columns: [table.businessId, table.shopId, table.platformCode],
      foreignColumns: [shop.businessId, shop.id, shop.platformCode],
    }).onDelete('restrict'),
    unique('platform_connection_shop_id_key').on(table.shopId),
    // One platform shop is connected to one TopTop shop in the whole app (Q-CON-4).
    // A disconnected row keeps its platform shop id for the history, but releases
    // it: after a disconnect any platform shop can be connected (Q-CON-7).
    uniqueIndex('platform_connection_platform_external_shop_key')
      .on(table.platformCode, table.externalShopId)
      .where(
        sql`${table.externalShopId} is not null and ${table.status} <> 'disconnected'`,
      ),
    index('platform_connection_business_id_idx').on(table.businessId),
    index('platform_connection_status_idx').on(table.status),
    check(
      'platform_connection_status_check',
      sql`${table.status} in ('connected', 'expired', 'error', 'disconnected')`,
    ),
    check(
      'platform_connection_last_sync_status_check',
      sql`${table.lastSyncStatus} in ('running', 'succeeded', 'failed')`,
    ),
    businessIsolation('platform_connection_business_isolation'),
  ],
);

// A one-time authorization `state` (T-31A, OAuth rules). Only its SHA-256 is kept,
// with the shop and the Admin it was issued to, and the expiry. After the callback
// it holds the platform shops to pick from when there are several (Q-CON-5), with
// their encrypted tokens until the Admin picks one. Tenant table: RLS by Business.
export const platformAuthState = pgTable(
  'platform_auth_state',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    shopId: uuid().notNull(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    stateHash: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    usedAt: timestamp({ withTimezone: true }),
    pendingShops:
      jsonb().$type<{ externalShopId: string; externalShopName: string }[]>(),
    pendingTokensEncrypted: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.shopId],
      foreignColumns: [shop.businessId, shop.id],
    }).onDelete('restrict'),
    unique('platform_auth_state_state_hash_key').on(table.stateHash),
    index('platform_auth_state_business_id_idx').on(table.businessId),
    businessIsolation('platform_auth_state_business_isolation'),
  ],
);

// A supplier of the Business (T-76, spec m3-suppliers, Q-SUP-1). Deactivated, never
// deleted. Lead time and credit days are whole days. Tenant table: RLS by Business.
export const supplier = pgTable(
  'supplier',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    name: text().notNull(),
    contactPerson: text(),
    phone: text(),
    email: text(),
    address: text(),
    notes: text(),
    leadTimeDays: integer(),
    creditDays: integer(),
    status: text().notNull().default('active'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    // Target of the composite foreign keys from purchase records (M3).
    unique('supplier_business_id_id_key').on(table.businessId, table.id),
    // Names are unique per Business without regard to case or surrounding spaces; the
    // service checks it too, this index is the last guard.
    uniqueIndex('supplier_business_id_normalized_name_key').on(
      table.businessId,
      sql`lower(btrim(${table.name}))`,
    ),
    check(
      'supplier_name_check',
      sql`char_length(${table.name}) between 1 and 120`,
    ),
    check(
      'supplier_lead_time_days_check',
      sql`${table.leadTimeDays} is null or ${table.leadTimeDays} between 0 and 365`,
    ),
    check(
      'supplier_credit_days_check',
      sql`${table.creditDays} is null or ${table.creditDays} between 0 and 365`,
    ),
    check(
      'supplier_status_check',
      sql`${table.status} in ('active', 'inactive')`,
    ),
    businessIsolation('supplier_business_isolation'),
  ],
);

// ---- Manual entry and import records (M2, spec m2-import-entry "Records added in M2") ----
// First columns, as the spec states them. T-37 reviews them against the real
// platform files and adds `import_batch` and `import_id` in its own migration.
// Every table: `source_code` (`record_source`), `raw` (the original row, null for a
// manual entry), money as whole VND in bigint (Q-ENG-7), tenant RLS (Q-FND-2).

// One completed import of a platform file (spec m2-import-entry.md, T-37). It is
// written in the same transaction as the rows it created or changed. A refused file
// writes no batch, and no row, at all (Q-IMP-3).
export const importBatch = pgTable(
  'import_batch',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    shopId: uuid().notNull(),
    fileKind: text().notNull(),
    formatVersion: integer().notNull().default(1),
    fileName: text().notNull(),
    fileSize: integer().notNull(),
    sheet: text(),
    totalRows: integer().notNull(),
    newRows: integer().notNull(),
    updatedRows: integer().notNull(),
    unchangedRows: integer().notNull(),
    // The first and last day the file covers (T-148, spec Q-IMP-12); null for products and older batches.
    periodStart: date({ mode: 'string' }),
    periodEnd: date({ mode: 'string' }),
    status: text().notNull(),
    importedBy: text()
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.shopId],
      foreignColumns: [shop.businessId, shop.id],
    }).onDelete('restrict'),
    // Target of the composite foreign keys from the rows an import writes.
    unique('import_batch_business_id_id_key').on(table.businessId, table.id),
    check('import_batch_status_check', sql`${table.status} in ('completed')`),
    check(
      'import_batch_file_kind_check',
      sql`${table.fileKind} in ('tiktok_shop_orders', 'tiktok_shop_income', 'tiktok_shop_unsettled', 'tiktok_shop_affiliate', 'tiktok_shop_products')`,
    ),
    businessIsolation('import_batch_business_isolation'),
  ],
);

// An order, keyed by shop and platform order id (Q-DUP-1). Its lines are below.
export const salesOrder = pgTable(
  'sales_order',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    shopId: uuid().notNull(),
    platformOrderId: text().notNull(),
    orderTime: timestamp({ withTimezone: true }).notNull(),
    status: text().notNull(),
    buyerNote: text(),
    sourceCode: text()
      .notNull()
      .references(() => recordSource.code, { onDelete: 'restrict' }),
    importId: uuid(),
    raw: jsonb(),
    // Outcome of a cancelled or returned order (spec m4-sales.md, Q-OUT-1, Q-OUT-6).
    substatus: text(),
    cancelReturnType: text(),
    cancelledBy: text(),
    cancelReason: text(),
    recipientProvince: text(),
    creatorHandle: text(),
    // The file's Order Channel as written (T-55); normalized when shown.
    orderChannel: text(),
    // Repeat-buyer key: HMAC of the buyer username, never the username itself (T-149, spec Q-CUS-1).
    buyerKey: text(),
    paymentMethod: text(),
    outcome: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.importId],
      foreignColumns: [importBatch.businessId, importBatch.id],
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.businessId, table.shopId],
      foreignColumns: [shop.businessId, shop.id],
    }).onDelete('restrict'),
    // Target of the composite foreign key from order_line.
    unique('sales_order_business_id_id_key').on(table.businessId, table.id),
    uniqueIndex('sales_order_shop_platform_order_id_key').on(
      table.businessId,
      table.shopId,
      table.platformOrderId,
    ),
    check(
      'sales_order_status_check',
      sql`${table.status} in ('to_ship', 'shipping', 'completed', 'cancelled', 'returned')`,
    ),
    check(
      'sales_order_outcome_check',
      sql`${table.outcome} in ('buyer_cancel', 'seller_cancel', 'failed_delivery', 'return_refund', 'valid', 'unclassified')`,
    ),
    check(
      'sales_order_payment_method_check',
      sql`${table.paymentMethod} is null or ${table.paymentMethod} in ('cod', 'prepaid', 'unknown')`,
    ),
    businessIsolation('sales_order_business_isolation'),
  ],
);

// One line of an order. Its order is the key with the line number (Q-DUP-2).
export const orderLine = pgTable(
  'order_line',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    salesOrderId: uuid().notNull(),
    lineNo: integer().notNull(),
    sku: text().notNull(),
    productName: text(),
    // The variation of the SKU; with the SKU it is the line key of an import (Q-DUP-2).
    variation: text(),
    quantity: integer().notNull(),
    unitPrice: bigint({ mode: 'number' }).notNull(),
    discount: bigint({ mode: 'number' }).notNull().default(0),
    sourceCode: text()
      .notNull()
      .references(() => recordSource.code, { onDelete: 'restrict' }),
    importId: uuid(),
    raw: jsonb(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.importId],
      foreignColumns: [importBatch.businessId, importBatch.id],
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.businessId, table.salesOrderId],
      foreignColumns: [salesOrder.businessId, salesOrder.id],
    }).onDelete('restrict'),
    unique('order_line_sales_order_line_no_key').on(
      table.businessId,
      table.salesOrderId,
      table.lineNo,
    ),
    // Target of the composite foreign keys from stock_movement and stock_return (T-73).
    unique('order_line_business_id_id_key').on(table.businessId, table.id),
    check('order_line_quantity_check', sql`${table.quantity} > 0`),
    check(
      'order_line_amounts_check',
      sql`${table.unitPrice} >= 0 and ${table.discount} >= 0`,
    ),
    businessIsolation('order_line_business_isolation'),
  ],
);

// Ad spend of one campaign on one day (Q-DUP-1: shop, date, campaign id or name).
export const adSpend = pgTable(
  'ad_spend',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    shopId: uuid().notNull(),
    spendDate: date({ mode: 'string' }).notNull(),
    campaignId: text(),
    campaignName: text().notNull(),
    spend: bigint({ mode: 'number' }).notNull(),
    impressions: bigint({ mode: 'number' }),
    clicks: bigint({ mode: 'number' }),
    attributedRevenue: bigint({ mode: 'number' }),
    sourceCode: text()
      .notNull()
      .references(() => recordSource.code, { onDelete: 'restrict' }),
    importId: uuid(),
    raw: jsonb(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.importId],
      foreignColumns: [importBatch.businessId, importBatch.id],
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.businessId, table.shopId],
      foreignColumns: [shop.businessId, shop.id],
    }).onDelete('restrict'),
    uniqueIndex('ad_spend_shop_date_campaign_key').on(
      table.businessId,
      table.shopId,
      table.spendDate,
      sql`coalesce(${table.campaignId}, ${table.campaignName})`,
    ),
    check('ad_spend_spend_check', sql`${table.spend} >= 0`),
    businessIsolation('ad_spend_business_isolation'),
  ],
);

// One line of a platform settlement (Q-DUP-1: shop, settlement id, order id or
// line reference). Fees are signed, as the platform reports them. A line of the
// income file has no settlement id; a line of the unsettled-orders file has no
// settled date yet and is `unsettled` until a settlement line replaces it.
export const settlementLine = pgTable(
  'settlement_line',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    shopId: uuid().notNull(),
    settlementId: text(),
    settledDate: date({ mode: 'string' }),
    settlementStatus: text().notNull().default('settled'),
    expectedSettleDate: date({ mode: 'string' }),
    platformOrderId: text(),
    lineReference: text(),
    grossAmount: bigint({ mode: 'number' }),
    platformFee: bigint({ mode: 'number' }),
    transactionFee: bigint({ mode: 'number' }),
    shippingFee: bigint({ mode: 'number' }),
    adjustments: bigint({ mode: 'number' }),
    withheldTax: bigint({ mode: 'number' }),
    netAmount: bigint({ mode: 'number' }).notNull(),
    sourceCode: text()
      .notNull()
      .references(() => recordSource.code, { onDelete: 'restrict' }),
    importId: uuid(),
    raw: jsonb(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.importId],
      foreignColumns: [importBatch.businessId, importBatch.id],
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.businessId, table.shopId],
      foreignColumns: [shop.businessId, shop.id],
    }).onDelete('restrict'),
    uniqueIndex('settlement_line_shop_settlement_key').on(
      table.businessId,
      table.shopId,
      table.settlementId,
      sql`coalesce(${table.platformOrderId}, ${table.lineReference})`,
    ),
    // Lines of the income file (no settlement id): one per order and settled amount.
    uniqueIndex('settlement_line_settled_file_key')
      .on(
        table.businessId,
        table.shopId,
        sql`coalesce(${table.platformOrderId}, ${table.lineReference})`,
        table.settledDate,
        table.netAmount,
      )
      .where(
        sql`${table.settlementId} is null and ${table.settlementStatus} = 'settled'`,
      ),
    // Lines of the unsettled-orders file: one per order line, replaced when settled.
    uniqueIndex('settlement_line_unsettled_key')
      .on(
        table.businessId,
        table.shopId,
        table.platformOrderId,
        table.lineReference,
      )
      .where(sql`${table.settlementStatus} = 'unsettled'`),
    check(
      'settlement_line_reference_check',
      sql`${table.platformOrderId} is not null or ${table.lineReference} is not null`,
    ),
    check(
      'settlement_line_status_check',
      sql`${table.settlementStatus} in ('settled', 'unsettled', 'replaced')`,
    ),
    check(
      'settlement_line_settled_date_check',
      sql`${table.settlementStatus} <> 'settled' or ${table.settledDate} is not null`,
    ),
    businessIsolation('settlement_line_business_isolation'),
  ],
);

// One SKU of an order paid to a creator (affiliate), from the affiliate orders file
// (spec m2-import-entry, Q-DUP-1: shop, order id, SKU id). Commissions are whole VND and
// null when the file leaves them blank. The commission is not a settlement line.
export const affiliateLine = pgTable(
  'affiliate_line',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    shopId: uuid().notNull(),
    platformOrderId: text().notNull(),
    skuId: text().notNull(),
    productName: text(),
    skuName: text(),
    orderStatus: text().notNull(),
    creatorName: text(),
    paidAmount: bigint({ mode: 'number' }),
    commissionEstimate: bigint({ mode: 'number' }),
    commissionActual: bigint({ mode: 'number' }),
    shopAdCommissionEstimate: bigint({ mode: 'number' }),
    shopAdCommissionActual: bigint({ mode: 'number' }),
    paidDate: date({ mode: 'string' }),
    sourceCode: text()
      .notNull()
      .references(() => recordSource.code, { onDelete: 'restrict' }),
    importId: uuid(),
    raw: jsonb(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.importId],
      foreignColumns: [importBatch.businessId, importBatch.id],
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.businessId, table.shopId],
      foreignColumns: [shop.businessId, shop.id],
    }).onDelete('restrict'),
    uniqueIndex('affiliate_line_key').on(
      table.businessId,
      table.shopId,
      table.platformOrderId,
      table.skuId,
    ),
    businessIsolation('affiliate_line_business_isolation'),
  ],
);

// ---- Products and inventory items (M3, T-64, spec m3-catalog, design m3-data-model) ----
// A product groups its inventory items; each item (`sku`) is one sellable variant
// with its own code, unit and selling price (Q-CAT-2). Tenant tables: RLS by Business.

// Categories are one level in M3 (Q-CAT-5); `parent_id` stays empty until multi-level
// categories are added, with no rebuild.
export const productCategory = pgTable(
  'product_category',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    name: text().notNull(),
    parentId: uuid(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.parentId],
      foreignColumns: [table.businessId, table.id],
    }).onDelete('restrict'),
    // Target of the composite foreign keys from product.
    unique('product_category_business_id_id_key').on(
      table.businessId,
      table.id,
    ),
    // Category names are unique per Business, without regard to case or spaces.
    uniqueIndex('product_category_business_id_normalized_name_key').on(
      table.businessId,
      sql`lower(btrim(${table.name}))`,
    ),
    check(
      'product_category_name_check',
      sql`char_length(${table.name}) between 1 and 60`,
    ),
    businessIsolation('product_category_business_isolation'),
  ],
);

export const product = pgTable(
  'product',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    name: text().notNull(),
    categoryId: uuid(),
    // Up to 3 variant dimension names, chosen by the Admin (Q-CAT-3).
    optionNames: text()
      .array()
      .notNull()
      .default(sql`'{}'`),
    // Tracking mode (Q-TRK-1): quantity only, lot and expiry, or serial number.
    trackingMode: text().notNull().default('quantity'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.categoryId],
      foreignColumns: [productCategory.businessId, productCategory.id],
    }).onDelete('restrict'),
    // Target of the composite foreign key from sku.
    unique('product_business_id_id_key').on(table.businessId, table.id),
    check(
      'product_name_check',
      sql`char_length(${table.name}) between 1 and 120`,
    ),
    check(
      'product_option_names_check',
      sql`cardinality(${table.optionNames}) <= 3`,
    ),
    check(
      'product_tracking_mode_check',
      sql`${table.trackingMode} in ('quantity', 'lot', 'serial')`,
    ),
    businessIsolation('product_business_isolation'),
  ],
);

// An inventory item. `code` is unique within the Business, without regard to case or
// spaces (Q-CAT-4). A `draft` item is "Pending confirmation" (Q-MAP-4). Items are never
// deleted; an item with history is deactivated (Q-CAT-6).
export const sku = pgTable(
  'sku',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    productId: uuid().notNull(),
    code: text().notNull(),
    // Up to 3 variant values, in the order of the product's variant names (Q-CAT-3).
    optionValues: text()
      .array()
      .notNull()
      .default(sql`'{}'`),
    unit: text().notNull(),
    // Selling price in whole VND (Q-ENG-7); null until the Admin enters one.
    salePrice: bigint({ mode: 'number' }),
    manualReorderLevel: integer(),
    // Own lead time in days (Q-ROP-1); null means the main supplier's lead time applies.
    leadTimeDays: integer(),
    // Safety stock in whole units; 0 by default (Q-ROP-1).
    safetyStock: integer().notNull().default(0),
    // Value of the priced stock in whole VND (T-79, R4). The average is this value over the
    // priced quantity; no unit price is stored.
    stockValue: bigint({ mode: 'number' }).notNull().default(0),
    // Units on hand that have no cost yet (opening stock, P-VAL-3). The first receipt gives
    // them a cost.
    unpricedQuantity: integer().notNull().default(0),
    status: text().notNull().default('active'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.productId],
      foreignColumns: [product.businessId, product.id],
    }).onDelete('restrict'),
    unique('sku_business_id_id_key').on(table.businessId, table.id),
    uniqueIndex('sku_business_id_normalized_code_key').on(
      table.businessId,
      sql`lower(btrim(${table.code}))`,
    ),
    index('sku_business_id_product_id_idx').on(
      table.businessId,
      table.productId,
    ),
    check('sku_code_check', sql`char_length(${table.code}) between 1 and 40`),
    check('sku_unit_check', sql`char_length(${table.unit}) between 1 and 20`),
    check(
      'sku_option_values_check',
      sql`cardinality(${table.optionValues}) <= 3`,
    ),
    check(
      'sku_sale_price_check',
      sql`${table.salePrice} is null or ${table.salePrice} >= 0`,
    ),
    check(
      'sku_manual_reorder_level_check',
      sql`${table.manualReorderLevel} is null or ${table.manualReorderLevel} >= 0`,
    ),
    check(
      'sku_lead_time_days_check',
      sql`${table.leadTimeDays} is null or ${table.leadTimeDays} >= 0`,
    ),
    check('sku_safety_stock_check', sql`${table.safetyStock} >= 0`),
    check(
      'sku_status_check',
      sql`${table.status} in ('draft', 'active', 'inactive')`,
    ),
    businessIsolation('sku_business_isolation'),
  ],
);

// The purchase unit of an item and its conversion factor to the stock unit (Q-CAT-8).
// One per item. Tenant table: RLS by Business.
export const skuPurchaseUnit = pgTable(
  'sku_purchase_unit',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    skuId: uuid().notNull(),
    name: text().notNull(),
    factor: integer().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.skuId],
      foreignColumns: [sku.businessId, sku.id],
    }).onDelete('restrict'),
    unique('sku_purchase_unit_business_id_sku_id_key').on(
      table.businessId,
      table.skuId,
    ),
    check(
      'sku_purchase_unit_name_check',
      sql`char_length(${table.name}) between 1 and 20`,
    ),
    check(
      'sku_purchase_unit_factor_check',
      sql`${table.factor} between 1 and 1000000`,
    ),
    businessIsolation('sku_purchase_unit_business_isolation'),
  ],
);

// A platform product of one shop, keyed by the platform's SKU ID (Q-MAP-1). `pending` is
// "Pending confirmation" (Q-MAP-4); `linked` has its recipe in `listing_component`.
export const listing = pgTable(
  'listing',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    shopId: uuid().notNull(),
    platformSkuId: text().notNull(),
    // The seller's own SKU code from the file; empty means none (never a key, Q-MAP-1).
    sellerSku: text(),
    name: text().notNull(),
    variation: text(),
    status: text().notNull().default('pending'),
    // The product file's whole row (T-135): price and platform status are read from it; never stock or cost.
    raw: jsonb(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.shopId],
      foreignColumns: [shop.businessId, shop.id],
    }).onDelete('restrict'),
    // Target of the composite foreign key from listing_component.
    unique('listing_business_id_id_key').on(table.businessId, table.id),
    uniqueIndex('listing_business_shop_platform_sku_key').on(
      table.businessId,
      table.shopId,
      table.platformSkuId,
    ),
    check(
      'listing_status_check',
      sql`${table.status} in ('pending', 'linked')`,
    ),
    businessIsolation('listing_business_isolation'),
  ],
);

// One line of a platform link: an inventory item × a whole number of units (Q-MAP-2).
export const listingComponent = pgTable(
  'listing_component',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    listingId: uuid().notNull(),
    skuId: uuid().notNull(),
    quantity: integer().notNull(),
    createdAt: createdAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.listingId],
      foreignColumns: [listing.businessId, listing.id],
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.businessId, table.skuId],
      foreignColumns: [sku.businessId, sku.id],
    }).onDelete('restrict'),
    unique('listing_component_listing_sku_key').on(
      table.businessId,
      table.listingId,
      table.skuId,
    ),
    check('listing_component_quantity_check', sql`${table.quantity} > 0`),
    businessIsolation('listing_component_business_isolation'),
  ],
);

// The reorder point window the Admin picks for the whole Business (T-69, spec
// m3-inventory Q-ROP-1). One row per Business; the app reads the default 30 when it has none.
export const reorderSetting = pgTable(
  'reorder_setting',
  {
    businessId: text()
      .primaryKey()
      .references(() => organization.id, { onDelete: 'restrict' }),
    windowDays: integer().notNull().default(30),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    check(
      'reorder_setting_window_days_check',
      sql`${table.windowDays} in (7, 14, 30, 60, 90)`,
    ),
    businessIsolation('reorder_setting_business_isolation'),
  ],
);

// The expiry warning window of a Business, in days (T-68, spec Q-TRK-3). One row per Business.
export const expirySetting = pgTable(
  'expiry_setting',
  {
    businessId: text()
      .primaryKey()
      .references(() => organization.id, { onDelete: 'restrict' }),
    warnDays: integer().notNull().default(30),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    check(
      'expiry_setting_warn_days_check',
      sql`${table.warnDays} between 1 and 365`,
    ),
    businessIsolation('expiry_setting_business_isolation'),
  ],
);

// Estimate rates per platform for the cost of an order (T-26, spec m4-profit-engine
// Q-PRF-3). One row per Business and platform; nothing is pre-filled. A rate is a
// fraction of the order value. The split and the total rate are kept separately.
export const costSetting = pgTable(
  'cost_setting',
  {
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    platform: text()
      .notNull()
      .references(() => platform.code, { onDelete: 'restrict' }),
    totalRate: doublePrecision(),
    splitPlatformFeeRate: doublePrecision(),
    splitTransactionFeeRate: doublePrecision(),
    splitTransactionFeeFixed: bigint({ mode: 'number' }),
    splitOtherFeeRate: doublePrecision(),
    shippingPerOrder: bigint({ mode: 'number' }),
    packagingPerOrder: bigint({ mode: 'number' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    primaryKey({ columns: [table.businessId, table.platform] }),
    check(
      'cost_setting_total_rate_check',
      sql`${table.totalRate} is null or (${table.totalRate} between 0 and 1)`,
    ),
    check(
      'cost_setting_split_check',
      sql`(${table.splitPlatformFeeRate} is null and ${table.splitTransactionFeeRate} is null and ${table.splitTransactionFeeFixed} is null and ${table.splitOtherFeeRate} is null) or (${table.splitPlatformFeeRate} between 0 and 1 and ${table.splitTransactionFeeRate} between 0 and 1 and ${table.splitOtherFeeRate} between 0 and 1 and ${table.splitTransactionFeeFixed} >= 0)`,
    ),
    check(
      'cost_setting_per_order_check',
      sql`(${table.shippingPerOrder} is null or ${table.shippingPerOrder} >= 0) and (${table.packagingPerOrder} is null or ${table.packagingPerOrder} >= 0)`,
    ),
    businessIsolation('cost_setting_business_isolation'),
  ],
);

// The Business thresholds (T-52, spec m4-profit-engine Q-THR-1). One row per Business; a Business
// with no row reads the defaults. The Admin changes them in M5 (setthr).
export const threshold = pgTable(
  'threshold',
  {
    businessId: text()
      .primaryKey()
      .references(() => organization.id, { onDelete: 'restrict' }),
    slowMinOrders: integer().notNull().default(3),
    slowDropRate: doublePrecision().notNull().default(0.3),
    slowCoverDays: integer().notNull().default(90),
    problemMinOrders: integer().notNull().default(10),
    problemDropRate: doublePrecision().notNull().default(0.3),
    problemReturnRate: doublePrecision().notNull().default(0.1),
    problemCoverDays: integer().notNull().default(7),
    abcAShare: doublePrecision().notNull().default(0.8),
    abcBShare: doublePrecision().notNull().default(0.15),
    marginTarget: doublePrecision().notNull().default(0.1),
    feeTolerancePoints: doublePrecision().notNull().default(0.02),
    feeToleranceVnd: integer().notNull().default(5000),
    rfmChampionRecency: integer().notNull().default(4),
    rfmChampionFrequency: integer().notNull().default(4),
    rfmLoyalFrequency: integer().notNull().default(4),
    rfmAtRiskRecency: integer().notNull().default(2),
    rfmAtRiskFrequency: integer().notNull().default(3),
    rfmLostRecency: integer().notNull().default(1),
    rfmLostFrequency: integer().notNull().default(2),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    check(
      'threshold_slow_check',
      sql`${table.slowMinOrders} >= 0 and (${table.slowDropRate} between 0 and 1) and ${table.slowCoverDays} >= 0`,
    ),
    check(
      'threshold_problem_check',
      sql`${table.problemMinOrders} >= 0 and (${table.problemDropRate} between 0 and 1) and (${table.problemReturnRate} between 0 and 1) and ${table.problemCoverDays} >= 0`,
    ),
    check(
      'threshold_abc_check',
      sql`(${table.abcAShare} between 0 and 1) and (${table.abcBShare} between 0 and 1) and ${table.abcAShare} + ${table.abcBShare} <= 1`,
    ),
    check('threshold_margin_check', sql`${table.marginTarget} between 0 and 1`),
    check(
      'threshold_rfm_check',
      sql`${table.rfmChampionRecency} between 1 and 5 and ${table.rfmChampionFrequency} between 1 and 5 and ${table.rfmLoyalFrequency} between 1 and 5 and ${table.rfmAtRiskRecency} between 1 and 5 and ${table.rfmAtRiskFrequency} between 1 and 5 and ${table.rfmLostRecency} between 1 and 5 and ${table.rfmLostFrequency} between 1 and 5`,
    ),
    check(
      'threshold_fee_check',
      sql`(${table.feeTolerancePoints} between 0 and 1) and ${table.feeToleranceVnd} >= 0`,
    ),
    businessIsolation('threshold_business_isolation'),
  ],
);

// The Business cost-method setting (T-27, spec m4-profit-engine Q-PRF-4). One row per Business.
// Lot cost is the first option; the check keeps the stored value inside the known list.
export const costMethodSetting = pgTable(
  'cost_method_setting',
  {
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    method: text().notNull().default('lot_cost'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    primaryKey({ columns: [table.businessId] }),
    check(
      'cost_method_setting_method_check',
      sql`${table.method} in ('lot_cost')`,
    ),
    businessIsolation('cost_method_setting_business_isolation'),
  ],
);

// The stock location (T-72, spec m3-inventory Q-STK-1). Each Business has one default
// location, hidden from the UI; every stock movement points at it.
export const stockLocation = pgTable(
  'stock_location',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    name: text().notNull(),
    isDefault: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    unique('stock_location_business_id_id_key').on(table.businessId, table.id),
    uniqueIndex('stock_location_one_default_key')
      .on(table.businessId)
      .where(sql`${table.isDefault}`),
    businessIsolation('stock_location_business_isolation'),
  ],
);

// A lot of a lot-tracked item (T-67, spec m3-inventory Q-TRK-2). The lot's quantity is the
// sum of the ledger lines that point at it (`lot_id`); the lot row only holds its details.
export const stockLot = pgTable(
  'stock_lot',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    skuId: uuid().notNull(),
    lotCode: text().notNull(),
    expiresOn: date({ mode: 'string' }).notNull(),
    manufacturedOn: date({ mode: 'string' }),
    // Whole VND per unit, from the receipt that created the lot (T-27, spec Q-PRF-4). Null
    // for lots created before the cost was stored: their cost is "not available yet".
    unitCost: bigint({ mode: 'number' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.skuId],
      foreignColumns: [sku.businessId, sku.id],
    }).onDelete('restrict'),
    unique('stock_lot_business_id_id_key').on(table.businessId, table.id),
    uniqueIndex('stock_lot_business_sku_code_key').on(
      table.businessId,
      table.skuId,
      sql`lower(${table.lotCode})`,
    ),
    check(
      'stock_lot_code_check',
      sql`char_length(${table.lotCode}) between 1 and 40`,
    ),
    businessIsolation('stock_lot_business_isolation'),
  ],
);

// The stock ledger (T-72, spec m3-inventory Q-STK-2, Q-STK-4). An append-only list of
// signed lines: the stock figure is their sum. The app role may only read and insert
// (no update, no delete), so a posted line is never changed; a mistake is fixed by an
// opposite line that points at the original (`reverses_movement_id`).
export const stockMovement = pgTable(
  'stock_movement',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    skuId: uuid().notNull(),
    locationId: uuid().notNull(),
    // The platform order line a sale, cancellation or return came from (T-73); null for a hand-entered line.
    orderLineId: uuid(),
    movementType: text().notNull(),
    // Signed, in stock units. A count line holds the difference to the counted figure.
    quantity: integer().notNull(),
    reasonCode: text(),
    note: text(),
    // The day the movement takes effect (Q-STK-4 compares orders with it); defaults to today.
    effectiveDate: date({ mode: 'string' }).notNull(),
    reversesMovementId: uuid(),
    // The lot a receipt or a split line belongs to (T-67); null for quantity-only stock.
    lotId: uuid(),
    // Signed value in whole VND of the stock that moves (T-79, D1). Null when the cost is not
    // known yet (opening stock with no cost).
    value: bigint({ mode: 'number' }),
    createdBy: text().notNull(),
    createdAt: createdAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.skuId],
      foreignColumns: [sku.businessId, sku.id],
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.businessId, table.lotId],
      foreignColumns: [stockLot.businessId, stockLot.id],
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.businessId, table.locationId],
      foreignColumns: [stockLocation.businessId, stockLocation.id],
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.businessId, table.reversesMovementId],
      foreignColumns: [table.businessId, table.id],
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.businessId, table.orderLineId],
      foreignColumns: [orderLine.businessId, orderLine.id],
    }).onDelete('restrict'),
    unique('stock_movement_business_id_id_key').on(table.businessId, table.id),
    check(
      'stock_movement_type_check',
      sql`${table.movementType} in ('count', 'receipt', 'sale', 'cancel_restock', 'return_restock', 'damage', 'other_issue', 'adjustment', 'lot_split', 'revaluation')`,
    ),
    businessIsolation('stock_movement_business_isolation'),
  ],
);

// The estimated unit cost of an item with no receipt yet (T-157, spec m3-suppliers P-VAL-5).
// The first receipt sets superseded_at and the row is kept; one open estimate per item.
export const unitCostEstimate = pgTable(
  'unit_cost_estimate',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    skuId: uuid().notNull(),
    // Whole VND, per unit.
    unitCost: integer().notNull(),
    // "from listing price" or "listing price divided by N" (P-VAL-6).
    source: text().notNull(),
    // N for a combo base item; null for a single listing.
    comboDivisor: integer(),
    // The listing price the estimate came from, kept as evidence; null for a manual estimate.
    listingPrice: integer(),
    createdBy: text().notNull(),
    supersededAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.skuId],
      foreignColumns: [sku.businessId, sku.id],
    }).onDelete('restrict'),
    check(
      'unit_cost_estimate_source_check',
      sql`${table.source} in ('listing_price', 'listing_price_divided', 'manual')`,
    ),
    check('unit_cost_estimate_cost_check', sql`${table.unitCost} >= 0`),
    uniqueIndex('unit_cost_estimate_open_key')
      .on(table.businessId, table.skuId)
      .where(sql`${table.supersededAt} is null`),
    businessIsolation('unit_cost_estimate_business_isolation'),
  ],
);

// A return waiting for receipt (T-73, spec m3-inventory Q-STK-5, P-STK-2). The deduction
// stays until the Admin chooses Sellable, which posts a return line. One open row per order
// line and SKU; the state moves once, from awaiting to a choice.
export const stockReturn = pgTable(
  'stock_return',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    orderLineId: uuid().notNull(),
    skuId: uuid().notNull(),
    quantity: integer().notNull(),
    state: text().notNull().default('awaiting'),
    reasonCode: text(),
    note: text(),
    resolvedBy: text(),
    resolvedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.orderLineId],
      foreignColumns: [orderLine.businessId, orderLine.id],
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.businessId, table.skuId],
      foreignColumns: [sku.businessId, sku.id],
    }).onDelete('restrict'),
    unique('stock_return_business_id_id_key').on(table.businessId, table.id),
    uniqueIndex('stock_return_open_key')
      .on(table.businessId, table.orderLineId, table.skuId)
      .where(sql`${table.state} = 'awaiting'`),
    check(
      'stock_return_state_check',
      sql`${table.state} in ('awaiting', 'sellable', 'damaged', 'not_received')`,
    ),
    check('stock_return_quantity_check', sql`${table.quantity} > 0`),
    businessIsolation('stock_return_business_isolation'),
  ],
);

// One unit of a serial-tracked item (T-136, spec m3-inventory Q-TRK-5). The serial (or IMEI)
// is unique across the Business. Stock figures stay on the ledger; this row only records
// where the unit is: received on a receipt line, sold on an order line, or returned.
// The app role may read, insert, and update only the status and order-link columns.
export const stockSerial = pgTable(
  'stock_serial',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    skuId: uuid().notNull(),
    serial: text().notNull(),
    status: text().notNull().default('in_stock'),
    receivedMovementId: uuid().notNull(),
    receivedOn: date({ mode: 'string' }).notNull(),
    orderLineId: uuid(),
    soldOn: date({ mode: 'string' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.skuId],
      foreignColumns: [sku.businessId, sku.id],
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.businessId, table.receivedMovementId],
      foreignColumns: [stockMovement.businessId, stockMovement.id],
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.businessId, table.orderLineId],
      foreignColumns: [orderLine.businessId, orderLine.id],
    }).onDelete('restrict'),
    unique('stock_serial_business_id_id_key').on(table.businessId, table.id),
    unique('stock_serial_business_serial_key').on(
      table.businessId,
      table.serial,
    ),
    check(
      'stock_serial_status_check',
      sql`${table.status} in ('in_stock', 'sold', 'returned_sellable', 'returned_damaged')`,
    ),
    check(
      'stock_serial_serial_check',
      sql`char_length(${table.serial}) between 1 and 40`,
    ),
    businessIsolation('stock_serial_business_isolation'),
  ],
);

// The order lines a serial was linked to before it was assigned again (T-136, spec m3-inventory
// Q-TRK-5). A returned unit keeps its last order; assigning it to another order adds one row here,
// so the earlier order keeps its history. Append-only (no update or delete policy). Tenant table: RLS by Business.
export const stockSerialHistory = pgTable(
  'stock_serial_history',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    stockSerialId: uuid().notNull(),
    fromOrderLineId: uuid().notNull(),
    toOrderLineId: uuid().notNull(),
    movedAt: createdAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.stockSerialId],
      foreignColumns: [stockSerial.businessId, stockSerial.id],
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.businessId, table.fromOrderLineId],
      foreignColumns: [orderLine.businessId, orderLine.id],
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.businessId, table.toOrderLineId],
      foreignColumns: [orderLine.businessId, orderLine.id],
    }).onDelete('restrict'),
    businessRead('stock_serial_history_business_read'),
    businessInsert('stock_serial_history_business_insert'),
  ],
);

// A purchase record of the Business (T-77, spec m3-suppliers, Q-PUR-1, Q-PAY-4). Waiting
// records add no stock; a cancelled one is kept. Money is whole VND. Tenant table: RLS by
// Business.
export const purchaseRecord = pgTable(
  'purchase_record',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    number: text().notNull(),
    supplierId: uuid().notNull(),
    status: text().notNull().default('waiting'),
    orderDate: date({ mode: 'string' }).notNull(),
    dueDate: date({ mode: 'string' }),
    depositAmount: bigint({ mode: 'number' }).notNull().default(0),
    total: bigint({ mode: 'number' }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.supplierId],
      foreignColumns: [supplier.businessId, supplier.id],
    }).onDelete('restrict'),
    unique('purchase_record_business_id_id_key').on(table.businessId, table.id),
    unique('purchase_record_business_id_number_key').on(
      table.businessId,
      table.number,
    ),
    index('purchase_record_business_id_supplier_id_idx').on(
      table.businessId,
      table.supplierId,
    ),
    check(
      'purchase_record_status_check',
      sql`${table.status} in ('waiting', 'received', 'cancelled')`,
    ),
    check(
      'purchase_record_deposit_check',
      sql`${table.depositAmount} between 0 and ${table.total}`,
    ),
    check(
      'purchase_record_due_date_check',
      sql`${table.dueDate} is null or ${table.dueDate} >= ${table.orderDate}`,
    ),
    businessIsolation('purchase_record_business_isolation'),
  ],
);

// The lines of a purchase record (T-77, Q-PUR-3). The factor and the purchase unit name
// are kept as they were when the record was saved. Tenant table: RLS by Business.
export const purchaseRecordLine = pgTable(
  'purchase_record_line',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    recordId: uuid().notNull(),
    lineNo: integer().notNull(),
    skuId: uuid().notNull(),
    unitKind: text().notNull(),
    purchaseUnitName: text(),
    conversionFactor: integer().notNull().default(1),
    quantity: integer().notNull(),
    stockQuantity: integer().notNull(),
    unitPrice: bigint({ mode: 'number' }).notNull(),
    // The quantity that arrived, in purchase units; set when the record is received (T-79).
    receivedQuantity: integer(),
    lineTotal: bigint({ mode: 'number' }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.recordId],
      foreignColumns: [purchaseRecord.businessId, purchaseRecord.id],
    }).onDelete('cascade'),
    foreignKey({
      columns: [table.businessId, table.skuId],
      foreignColumns: [sku.businessId, sku.id],
    }).onDelete('restrict'),
    unique('purchase_record_line_record_line_key').on(
      table.businessId,
      table.recordId,
      table.lineNo,
    ),
    index('purchase_record_line_business_id_sku_id_idx').on(
      table.businessId,
      table.skuId,
    ),
    check(
      'purchase_record_line_unit_kind_check',
      sql`${table.unitKind} in ('stock', 'purchase')`,
    ),
    check('purchase_record_line_quantity_check', sql`${table.quantity} >= 1`),
    check(
      'purchase_record_line_factor_check',
      sql`${table.conversionFactor} >= 1`,
    ),
    check(
      'purchase_record_line_stock_quantity_check',
      sql`${table.stockQuantity} = ${table.quantity} * ${table.conversionFactor}`,
    ),
    check(
      'purchase_record_line_total_check',
      sql`${table.lineTotal} = ${table.quantity} * ${table.unitPrice} and ${table.unitPrice} >= 0`,
    ),
    businessIsolation('purchase_record_line_business_isolation'),
  ],
);

// The item-supplier link (Q-SUP-1): which supplier is the main one for an item. Written
// when the first record of the item is saved; changes to a waiting record do not move it.
export const skuSupplier = pgTable(
  'sku_supplier',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    skuId: uuid().notNull(),
    supplierId: uuid().notNull(),
    isMain: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.skuId],
      foreignColumns: [sku.businessId, sku.id],
    }).onDelete('restrict'),
    foreignKey({
      columns: [table.businessId, table.supplierId],
      foreignColumns: [supplier.businessId, supplier.id],
    }).onDelete('restrict'),
    unique('sku_supplier_business_sku_supplier_key').on(
      table.businessId,
      table.skuId,
      table.supplierId,
    ),
    uniqueIndex('sku_supplier_one_main_key')
      .on(table.businessId, table.skuId)
      .where(sql`${table.isMain}`),
    businessIsolation('sku_supplier_business_isolation'),
  ],
);

// The next number of purchase records per Business (PO-0001, PO-0002...). Bumped in the
// same transaction as the record, so a failed save leaves no gap.
export const purchaseRecordCounter = pgTable(
  'purchase_record_counter',
  {
    businessId: text()
      .primaryKey()
      .references(() => organization.id, { onDelete: 'restrict' }),
    lastNumber: integer().notNull().default(0),
  },
  () => [businessIsolation('purchase_record_counter_business_isolation')],
);

// A payment against a purchase record (T-78, Q-PAY-2). A payment is never deleted: a wrong
// one is cancelled with a reason. The app role has no DELETE on this table. Tenant table:
// RLS by Business.
export const purchasePayment = pgTable(
  'purchase_payment',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    recordId: uuid().notNull(),
    amount: bigint({ mode: 'number' }).notNull(),
    paidOn: date({ mode: 'string' }).notNull(),
    source: text().notNull(),
    note: text(),
    cancelledAt: timestamp({ withTimezone: true }),
    cancelReason: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.recordId],
      foreignColumns: [purchaseRecord.businessId, purchaseRecord.id],
    }).onDelete('restrict'),
    index('purchase_payment_business_id_record_id_idx').on(
      table.businessId,
      table.recordId,
    ),
    check('purchase_payment_amount_check', sql`${table.amount} > 0`),
    check(
      'purchase_payment_source_check',
      sql`${table.source} in ('cash', 'bank_transfer', 'e_wallet', 'other')`,
    ),
    check(
      'purchase_payment_cancel_check',
      sql`(${table.cancelledAt} is null) = (${table.cancelReason} is null)`,
    ),
    businessIsolation('purchase_payment_business_isolation'),
  ],
);

// The Response window of each platform, in hours (T-143, spec Q-CLM-2). One row per Business and
// platform; a missing row means the default (24 hours).
export const claimWindow = pgTable(
  'claim_window',
  {
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    platformCode: text().notNull(),
    hours: integer().notNull().default(24),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    primaryKey({ columns: [table.businessId, table.platformCode] }),
    check(
      'claim_window_platform_check',
      sql`${table.platformCode} in ('tiktok_shop', 'shopee')`,
    ),
    check('claim_window_hours_check', sql`${table.hours} between 1 and 720`),
    businessIsolation('claim_window_business_isolation'),
  ],
);

// The claimed mark of a return or failed-delivery order (T-143, spec Q-CLM-3). One row per order
// while it is claimed; unmarking deletes the row and the change log keeps the history.
export const claim = pgTable(
  'claim',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'restrict' }),
    salesOrderId: uuid().notNull(),
    claimedAt: timestamp({ withTimezone: true }).notNull(),
    claimedBy: text()
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    note: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    foreignKey({
      columns: [table.businessId, table.salesOrderId],
      foreignColumns: [salesOrder.businessId, salesOrder.id],
    }).onDelete('restrict'),
    uniqueIndex('claim_business_order_key').on(
      table.businessId,
      table.salesOrderId,
    ),
    check(
      'claim_note_check',
      sql`${table.note} is null or length(${table.note}) <= 500`,
    ),
    businessIsolation('claim_business_isolation'),
  ],
);
