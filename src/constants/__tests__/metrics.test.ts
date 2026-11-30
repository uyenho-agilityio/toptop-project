import { describe, expect, expectTypeOf, it } from 'vitest';
import type { ChangeKind, MetricChangeRules } from '@/types';
import { METRIC_CHANGE_RULES } from '../metrics';

describe('METRIC_CHANGE_RULES (T-29)', () => {
  it('should compare profit as an amount of money, never a percentage', () => {
    expect(METRIC_CHANGE_RULES.profit.kind).toBe('amount');
    expectTypeOf<
      MetricChangeRules['profit']['kind']
    >().toEqualTypeOf<'amount'>();
  });

  it('should reject a profit rule that is not an amount at compile time', () => {
    const percentProfit: MetricChangeRules = {
      ...METRIC_CHANGE_RULES,
      // @ts-expect-error A percentage of a loss misleads, so profit must be an amount.
      profit: { kind: 'percent', isInverse: false },
    };

    expect(percentProfit.profit.kind).toBe('percent');
  });

  it('should let every other metric choose its kind per card', () => {
    expectTypeOf<
      MetricChangeRules['netRevenue']['kind']
    >().toEqualTypeOf<ChangeKind>();
    const amountRevenue: MetricChangeRules = {
      ...METRIC_CHANGE_RULES,
      netRevenue: { kind: 'amount', isInverse: false },
    };

    expect(amountRevenue.netRevenue.kind).toBe('amount');
    expect(METRIC_CHANGE_RULES.netRevenue.kind).toBe('percent');
  });
});
