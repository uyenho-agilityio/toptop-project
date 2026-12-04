import 'server-only';

import { and, desc, eq, isNotNull } from 'drizzle-orm';
import type { ShopPlatformCode, ShopStatus } from '@/constants';
import type {
  PlatformShopChoice,
  Shop,
  ShopConnectionView,
  ShopView,
} from '@/types';
import type { BusinessContext } from './database';
import { platformAuthState, platformConnection } from './database/tables';
import { isAuthorizationExpired } from '@/utils';

// The shape of a shop as the Shops page and the API show it: the shop row, its
// connection (its own record) and the platform shops waiting for a pick (Q-CON-5).
// Tokens are never part of a view.

type ConnectionRow = typeof platformConnection.$inferSelect;

const iso = (date: Date | null): string | null => date?.toISOString() ?? null;

const connectionView = (row: ConnectionRow): ShopConnectionView => ({
  status: row.status as ShopConnectionView['status'],
  externalShopId: row.externalShopId,
  externalShopName: row.externalShopName,
  connectedAt: iso(row.connectedAt),
  lastError: row.lastError as ShopConnectionView['lastError'],
  lastErrorAt: iso(row.lastErrorAt),
});

// The views of some shops of the caller's Business, with their connections and
// their open choices. An expired choice is not shown.
export const shopViewsFor = async (
  { tx, businessId }: BusinessContext,
  rows: readonly Shop[],
  now: Date = new Date(),
): Promise<ShopView[]> => {
  if (rows.length === 0) return [];
  const connections = await tx
    .select()
    .from(platformConnection)
    .where(eq(platformConnection.businessId, businessId));
  const choices = await tx
    .select()
    .from(platformAuthState)
    .where(
      and(
        eq(platformAuthState.businessId, businessId),
        isNotNull(platformAuthState.pendingTokensEncrypted),
      ),
    )
    .orderBy(desc(platformAuthState.createdAt));

  return rows.map(row => {
    const connection = connections.find(item => item.shopId === row.id);
    const choice = choices.find(
      item =>
        item.shopId === row.id && !isAuthorizationExpired(item.expiresAt, now),
    );
    return {
      id: row.id,
      name: row.name,
      platform: row.platformCode as ShopPlatformCode,
      status: row.status as ShopStatus,
      createdAt: row.createdAt.toISOString(),
      connection: connection ? connectionView(connection) : null,
      choices: (choice?.pendingShops ?? []) as PlatformShopChoice[],
    };
  });
};

// The view of one shop row, read in the same transaction.
export const shopViewFor = async (
  context: BusinessContext,
  row: Shop,
): Promise<ShopView> => (await shopViewsFor(context, [row]))[0];
