import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { tables } from '@/server/database';

// Database models, inferred from the tables. Type-only: nothing from the server
// code reaches the bundle, so these types are safe to use anywhere.

export type User = InferSelectModel<typeof tables.user>;
// A Business is one Better Auth organization.
export type Business = InferSelectModel<typeof tables.organization>;
export type Member = InferSelectModel<typeof tables.member>;
export type Invitation = InferSelectModel<typeof tables.invitation>;
export type Shop = InferSelectModel<typeof tables.shop>;
export type NewShop = InferInsertModel<typeof tables.shop>;

export type SellerType = InferSelectModel<typeof tables.sellerType>;
export type Platform = InferSelectModel<typeof tables.platform>;
export type RecordSource = InferSelectModel<typeof tables.recordSource>;
export type AppModule = InferSelectModel<typeof tables.appModule>;
export type PermissionLevel = InferSelectModel<typeof tables.permissionLevel>;
