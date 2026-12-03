import 'server-only';

import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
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
      sql`${table.recordType} in ('shop', 'connection', 'import', 'manual_entry', 'member', 'invitation')`,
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
