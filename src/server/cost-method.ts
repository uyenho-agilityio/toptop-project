import 'server-only';

import { eq } from 'drizzle-orm';

import { DEFAULT_COST_METHOD, type CostMethod } from '@/constants';
import { costMethodSchema } from '@/schemas';
import type { BusinessScope } from '@/types';
import { recordChange } from './change-log';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { costMethodSetting } from './database/tables';
import { isAdmin } from './module-access';

// The Business cost method (T-27, spec m4-profit-engine Q-PRF-4). Every member reads it; only an
// Admin changes it. A Business with no row uses the default.

export class CostMethodError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'CostMethodError';
  }
}

export const getCostMethod = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<CostMethod> =>
  withBusiness(db, scope, async context => {
    const [row] = await context.tx
      .select({ method: costMethodSetting.method })
      .from(costMethodSetting)
      .where(eq(costMethodSetting.businessId, context.businessId));
    return (row?.method as CostMethod | undefined) ?? DEFAULT_COST_METHOD;
  });

export const setCostMethod = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: unknown,
): Promise<CostMethod> =>
  withBusiness(db, scope, async (context: BusinessContext) => {
    if (!(await isAdmin(context)))
      throw new CostMethodError(
        403,
        'Only an Admin can change the cost method',
      );

    const parsed = costMethodSchema.safeParse(input);
    if (!parsed.success)
      throw new CostMethodError(
        400,
        parsed.error.issues[0]?.message ?? 'Invalid cost method',
      );

    await context.tx
      .insert(costMethodSetting)
      .values({ businessId: context.businessId, method: parsed.data.method })
      .onConflictDoUpdate({
        target: [costMethodSetting.businessId],
        set: { method: parsed.data.method, updatedAt: new Date() },
      });

    await recordChange(context, {
      action: 'cost_method.save',
      recordType: 'cost_setting',
      recordId: 'cost_method',
      after: { method: parsed.data.method },
    });
    return parsed.data.method;
  });
