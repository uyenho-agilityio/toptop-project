import 'server-only';

import { eq } from 'drizzle-orm';

import { costSettingSchema, type CostSetting } from '@/schemas';
import type { BusinessScope } from '@/types';
import { recordChange } from './change-log';
import {
  withBusiness,
  type BusinessContext,
  type TenantDatabase,
} from './database';
import { costSetting } from './database/tables';
import { isAdmin } from './module-access';

// The estimate rates per platform (T-26, spec m4-profit-engine Q-PRF-3). The Admin enters
// them in Finance > Cost settings; every member who reads the profit reads them. Nothing is
// pre-filled: a platform with no row has no rate yet.

export class CostSettingError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'CostSettingError';
  }
}

type CostSettingRow = typeof costSetting.$inferSelect;

const toSetting = (row: CostSettingRow): CostSetting => ({
  platform: row.platform as CostSetting['platform'],
  totalRate: row.totalRate,
  split:
    row.splitPlatformFeeRate === null
      ? null
      : {
          platformFeeRate: row.splitPlatformFeeRate,
          transactionFeeRate: row.splitTransactionFeeRate ?? 0,
          transactionFeeFixed: row.splitTransactionFeeFixed ?? 0,
          otherFeeRate: row.splitOtherFeeRate ?? 0,
        },
  shippingPerOrder: row.shippingPerOrder,
  packagingPerOrder: row.packagingPerOrder,
});

export const getCostSettings = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<CostSetting[]> =>
  withBusiness(db, scope, async context => {
    const rows = await context.tx
      .select()
      .from(costSetting)
      .where(eq(costSetting.businessId, context.businessId));
    return rows.map(toSetting);
  });

export const setCostSetting = (
  db: TenantDatabase,
  scope: BusinessScope,
  input: unknown,
): Promise<CostSetting> =>
  withBusiness(db, scope, async (context: BusinessContext) => {
    if (!(await isAdmin(context)))
      throw new CostSettingError(403, 'Only an Admin can change cost settings');

    const parsed = costSettingSchema.safeParse(input);
    if (!parsed.success)
      throw new CostSettingError(
        400,
        parsed.error.issues[0]?.message ?? 'Invalid cost setting',
      );
    const value = parsed.data;
    const split = value.split;

    const values = {
      businessId: context.businessId,
      platform: value.platform,
      totalRate: value.totalRate,
      splitPlatformFeeRate: split?.platformFeeRate ?? null,
      splitTransactionFeeRate: split?.transactionFeeRate ?? null,
      splitTransactionFeeFixed: split?.transactionFeeFixed ?? null,
      splitOtherFeeRate: split?.otherFeeRate ?? null,
      shippingPerOrder: value.shippingPerOrder,
      packagingPerOrder: value.packagingPerOrder,
    };

    await context.tx
      .insert(costSetting)
      .values(values)
      .onConflictDoUpdate({
        target: [costSetting.businessId, costSetting.platform],
        set: { ...values, updatedAt: new Date() },
      });

    await recordChange(context, {
      action: 'cost_setting.save',
      recordType: 'cost_setting',
      recordId: value.platform,
      after: values,
    });

    return toSetting({
      ...values,
      createdAt: new Date(),
      updatedAt: new Date(),
    } as CostSettingRow);
  });
