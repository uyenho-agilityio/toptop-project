import 'server-only';

import { eq } from 'drizzle-orm';

import { DEFAULT_WARN_DAYS } from '@/constants';
import { expirySettingSchema, type ExpirySetting } from '@/schemas';
import type { BusinessScope } from '@/types';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { expirySetting } from './database/tables';
import { isAdmin } from './module-access';

// The expiry warning window of a Business (T-68, spec m3-inventory Q-TRK-3). The Admin sets it;
// every member who can read the inventory reads it. 30 days until the Admin changes it.

export class ExpirySettingError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ExpirySettingError';
  }
}

export const readIn = async (
  context: BusinessContext,
): Promise<ExpirySetting> => {
  const [row] = await context.tx
    .select({ warnDays: expirySetting.warnDays })
    .from(expirySetting)
    .where(eq(expirySetting.businessId, context.businessId))
    .limit(1);
  return { warnDays: row?.warnDays ?? DEFAULT_WARN_DAYS };
};

export const getExpirySetting = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<ExpirySetting> =>
  withBusiness(db, scope, context => readIn(context));

export const setExpirySetting = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: unknown,
): Promise<ExpirySetting> =>
  withBusiness(db, scope, async context => {
    if (!(await isAdmin(context)))
      throw new ExpirySettingError(
        403,
        'Only an Admin can change the expiry window',
      );
    const parsed = expirySettingSchema.safeParse(input);
    if (!parsed.success)
      throw new ExpirySettingError(
        400,
        parsed.error.issues[0]?.message ?? 'Invalid window',
      );

    await context.tx
      .insert(expirySetting)
      .values({
        businessId: context.businessId,
        warnDays: parsed.data.warnDays,
      })
      .onConflictDoUpdate({
        target: expirySetting.businessId,
        set: { warnDays: parsed.data.warnDays, updatedAt: new Date() },
      });
    return readIn(context);
  });
