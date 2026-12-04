import 'server-only';

import { and, asc, eq } from 'drizzle-orm';
import { invitation, member, shop } from './tables';
import type { BusinessContext } from './scope';

// Business-scoped reads. Each one runs inside `withBusiness` and filters by the
// context's Business, on top of RLS (Q-FND-2). `member` and `invitation` have no
// RLS (decision D-1), so this filter is their only guard outside Better Auth.

export const listShops = ({ tx, businessId }: BusinessContext) =>
  tx
    .select()
    .from(shop)
    .where(eq(shop.businessId, businessId))
    .orderBy(asc(shop.name));

// The active shops only (Q-SHOP-2): filters, imports and numbers read these, so
// an inactive shop leaves them while its row and data stay.
export const listActiveShops = ({ tx, businessId }: BusinessContext) =>
  tx
    .select()
    .from(shop)
    .where(and(eq(shop.businessId, businessId), eq(shop.status, 'active')))
    .orderBy(asc(shop.name));

export const listMembers = ({ tx, businessId }: BusinessContext) =>
  tx
    .select()
    .from(member)
    .where(eq(member.organizationId, businessId))
    .orderBy(asc(member.createdAt));

export const listInvitations = ({ tx, businessId }: BusinessContext) =>
  tx
    .select()
    .from(invitation)
    .where(eq(invitation.organizationId, businessId))
    .orderBy(asc(invitation.createdAt));
