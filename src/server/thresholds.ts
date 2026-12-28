import 'server-only';

import { eq } from 'drizzle-orm';
import {
  RFM_CHAMP_F_DEFAULT,
  RFM_CHAMP_R_DEFAULT,
  RFM_LOST_F_DEFAULT,
  RFM_LOST_R_DEFAULT,
  RFM_LOYAL_F_DEFAULT,
  RFM_RISK_F_DEFAULT,
  RFM_RISK_R_DEFAULT,
  FEE_TOLERANCE_POINTS_DEFAULT,
  FEE_TOLERANCE_VND_DEFAULT,
  MATRIX_MARGIN_TARGET_DEFAULT,
  ABC_A_SHARE_DEFAULT,
  ABC_B_SHARE_DEFAULT,
  PROBLEM_COVER_DAYS_DEFAULT,
  PROBLEM_DROP_RATE_DEFAULT,
  PROBLEM_MIN_ORDERS_DEFAULT,
  PROBLEM_RETURN_RATE_DEFAULT,
  SLOW_COVER_DAYS_DEFAULT,
  SLOW_DROP_RATE_DEFAULT,
  SLOW_MIN_ORDERS_DEFAULT,
} from '@/constants';
import type {
  AbcThresholds,
  BusinessScope,
  FeeThresholds,
  MatrixThresholds,
  ProblemThresholds,
  RfmThresholds,
  SlowThresholds,
} from '@/types';
import { withBusiness, type TenantDatabase } from './database';
import { threshold } from './database/tables';

// The Business thresholds (T-52, Q-THR-1). The row is read through the Business-scoped helper;
// a Business with no row gets the defaults.
export const loadSlowThresholds = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<SlowThresholds> =>
  withBusiness(db, scope, async context => {
    const [row] = await context.tx
      .select()
      .from(threshold)
      .where(eq(threshold.businessId, context.businessId));
    return {
      minOrders: row?.slowMinOrders ?? SLOW_MIN_ORDERS_DEFAULT,
      dropRate: row?.slowDropRate ?? SLOW_DROP_RATE_DEFAULT,
      coverDays: row?.slowCoverDays ?? SLOW_COVER_DAYS_DEFAULT,
    };
  });

// The ABC thresholds (T-141, spec Q-SAL-7): the shares of A and B; C is the rest.
export const loadAbcThresholds = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<AbcThresholds> =>
  withBusiness(db, scope, async context => {
    const [row] = await context.tx
      .select()
      .from(threshold)
      .where(eq(threshold.businessId, context.businessId));
    return {
      aShare: row?.abcAShare ?? ABC_A_SHARE_DEFAULT,
      bShare: row?.abcBShare ?? ABC_B_SHARE_DEFAULT,
    };
  });

// The products-with-problems thresholds (T-53, design-t53.md choice 6). Same rule as above: a
// Business with no row gets the defaults.
export const loadProblemThresholds = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<ProblemThresholds> =>
  withBusiness(db, scope, async context => {
    const [row] = await context.tx
      .select()
      .from(threshold)
      .where(eq(threshold.businessId, context.businessId));
    return {
      minOrders: row?.problemMinOrders ?? PROBLEM_MIN_ORDERS_DEFAULT,
      dropRate: row?.problemDropRate ?? PROBLEM_DROP_RATE_DEFAULT,
      returnRate: row?.problemReturnRate ?? PROBLEM_RETURN_RATE_DEFAULT,
      coverDays: row?.problemCoverDays ?? PROBLEM_COVER_DAYS_DEFAULT,
    };
  });

// The growth and margin matrix target (T-142, spec Q-SAL-8). A Business with no row gets 10%.
export const loadMatrixThresholds = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<MatrixThresholds> =>
  withBusiness(db, scope, async context => {
    const [row] = await context.tx
      .select()
      .from(threshold)
      .where(eq(threshold.businessId, context.businessId));
    return {
      marginTarget: row?.marginTarget ?? MATRIX_MARGIN_TARGET_DEFAULT,
    };
  });

// The fee check tolerances (T-144, spec m4-finance Q-FEE-2). A Business with no row gets the defaults.
export const feeThresholdsOf = (
  row: { feeTolerancePoints: number; feeToleranceVnd: number } | undefined,
): FeeThresholds => ({
  tolerancePoints: row?.feeTolerancePoints ?? FEE_TOLERANCE_POINTS_DEFAULT,
  toleranceVnd: row?.feeToleranceVnd ?? FEE_TOLERANCE_VND_DEFAULT,
});

export const loadFeeThresholds = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<FeeThresholds> =>
  withBusiness(db, scope, async context => {
    const [row] = await context.tx
      .select()
      .from(threshold)
      .where(eq(threshold.businessId, context.businessId));
    return feeThresholdsOf(row);
  });

// The RFM segment cut-offs (T-151, spec m4-customers Q-CUS-5). A Business with no row gets the defaults.
export const loadRfmThresholds = (
  db: TenantDatabase,
  scope: BusinessScope,
): Promise<RfmThresholds> =>
  withBusiness(db, scope, async context => {
    const [row] = await context.tx
      .select()
      .from(threshold)
      .where(eq(threshold.businessId, context.businessId));
    return {
      championRecency: row?.rfmChampionRecency ?? RFM_CHAMP_R_DEFAULT,
      championFrequency: row?.rfmChampionFrequency ?? RFM_CHAMP_F_DEFAULT,
      loyalFrequency: row?.rfmLoyalFrequency ?? RFM_LOYAL_F_DEFAULT,
      atRiskRecency: row?.rfmAtRiskRecency ?? RFM_RISK_R_DEFAULT,
      atRiskFrequency: row?.rfmAtRiskFrequency ?? RFM_RISK_F_DEFAULT,
      lostRecency: row?.rfmLostRecency ?? RFM_LOST_R_DEFAULT,
      lostFrequency: row?.rfmLostFrequency ?? RFM_LOST_F_DEFAULT,
    };
  });
