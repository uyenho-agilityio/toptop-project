import 'server-only';

import { and, eq } from 'drizzle-orm';
import {
  CLAIM_WINDOW_HOURS_DEFAULT,
  SHOP_PLATFORMS,
  type ShopPlatformCode,
} from '@/constants';
import { claimWindowInputSchema } from '@/schemas';
import type { BusinessScope } from '@/types';
import { withBusiness, type TenantDatabase } from './database';
import { claimWindow } from './database/tables';
import { recordChange } from './change-log';
import { assertAdmin } from './module-access';

// The Response window per platform, in hours (T-143, spec Q-CLM-2). A platform with no row
// reads the default. Only an Admin saves, and each save is logged (Q-CLM-3 style change log).

export type ClaimWindows = Record<ShopPlatformCode, number>;

type WindowRow = { platformCode: string; hours: number };

const windowsOf = (rows: WindowRow[]): ClaimWindows => {
  const windows = Object.fromEntries(
    SHOP_PLATFORMS.map(platform => [platform, CLAIM_WINDOW_HOURS_DEFAULT]),
  ) as ClaimWindows;
  for (const row of rows) {
    windows[row.platformCode as ShopPlatformCode] = row.hours;
  }
  return windows;
};

/** The Response window of each platform for the Business. */
export const loadClaimWindows = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<ClaimWindows> =>
  withBusiness(db, scope, async ({ tx, businessId }) =>
    windowsOf(
      await tx
        .select()
        .from(claimWindow)
        .where(eq(claimWindow.businessId, businessId)),
    ),
  );

/** Saves the window of one platform (Admin only) and logs the change. */
export const saveClaimWindow = (
  db: TenantDatabase,
  scope: BusinessScope,
  platform: string,
  hours: number,
): Promise<ClaimWindows> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const input = claimWindowInputSchema.parse({ platform, hours });
    const { tx, businessId } = context;

    const [before] = await tx
      .select()
      .from(claimWindow)
      .where(
        and(
          eq(claimWindow.businessId, businessId),
          eq(claimWindow.platformCode, input.platform),
        ),
      );
    await tx
      .insert(claimWindow)
      .values({
        businessId,
        platformCode: input.platform,
        hours: input.hours,
      })
      .onConflictDoUpdate({
        target: [claimWindow.businessId, claimWindow.platformCode],
        set: { hours: input.hours, updatedAt: new Date() },
      });
    await recordChange(context, {
      action: 'claim_window.update',
      recordType: 'claim',
      recordId: input.platform,
      before: { hours: before?.hours ?? CLAIM_WINDOW_HOURS_DEFAULT },
      after: { hours: input.hours },
    });

    return windowsOf(
      await tx
        .select()
        .from(claimWindow)
        .where(eq(claimWindow.businessId, businessId)),
    );
  });
