import type { MissingReason } from '@/types';

type Basis = 'actual' | 'estimated';

export type CostAmount = { value: number; basis: Basis };

/** A cost the engine cannot give yet: a null plus a reason, never 0 (Q-ENG-6). */
export type CostUnavailable = { value: null; reason: MissingReason };

export type CostValue = CostAmount | CostUnavailable;

export type SettlementFacts = {
  platformFee: number;
  transactionFee: number;
  shippingFee: number;
  withheldTax: number;
};

export type AffiliateFacts = { commissionActual: number | null };

export type CostSplit = {
  platformFeeRate: number;
  transactionFeeRate: number;
  transactionFeeFixed: number;
  otherFeeRate: number;
};

export type CostRates = {
  totalRate: number | null;
  split: CostSplit | null;
  shippingPerOrder: number | null;
  packagingPerOrder: number | null;
};

type OrderCostInput = {
  order: { value: number; lineValues: readonly number[]; manual: boolean };
  settlement: SettlementFacts | null;
  affiliate: AffiliateFacts | null;
  rates: CostRates | null;
  /** The order's cost of goods (lot costs of its units); "no cost" when not known. */
  costOfGoods?: CostValue;
};

const NO_COST: CostUnavailable = { value: null, reason: 'noCost' };

const NOT_ENTERED: CostUnavailable = { value: null, reason: 'notEntered' };
const NOT_SYNCED: CostUnavailable = { value: null, reason: 'notSynced' };

/** Settlement fees are signed as the platform reports them; a cost is the positive amount. */
const actualCost = (signedFee: number): CostAmount => ({
  value: -signedFee,
  basis: 'actual',
});

/** Money is whole VND; an estimate is rounded to the nearest dong. */
const estimatedCost = (value: number): CostAmount => ({
  value: Math.round(value),
  basis: 'estimated',
});

/** Platform fee rate: the split wins over the total rate when entered (Q-PRF-3). */
const platformFeeRate = (rates: CostRates | null) =>
  rates?.split
    ? rates.split.platformFeeRate + rates.split.otherFeeRate
    : (rates?.totalRate ?? null);

export const computeOrderCosts = (input: OrderCostInput) => {
  const { order, affiliate, rates, costOfGoods = NO_COST } = input;
  // A manual order has no actual fees: it always uses estimates (spec edge cases).
  const settlement = order.manual ? null : input.settlement;
  const split = rates?.split ?? null;
  const feeRate = platformFeeRate(rates);

  const platformFee: CostValue = settlement
    ? actualCost(settlement.platformFee)
    : feeRate === null
      ? NOT_ENTERED
      : estimatedCost(order.value * feeRate);

  const transactionFee: CostValue = settlement
    ? actualCost(settlement.transactionFee)
    : split
      ? estimatedCost(
          order.value * split.transactionFeeRate + split.transactionFeeFixed,
        )
      : NOT_ENTERED;

  const affiliateCost: CostAmount = {
    value: affiliate?.commissionActual ?? 0,
    basis: 'actual',
  };

  const shipping: CostValue = settlement
    ? actualCost(settlement.shippingFee)
    : rates?.shippingPerOrder == null
      ? NOT_ENTERED
      : estimatedCost(rates.shippingPerOrder);

  // The withheld tax comes only from the settlement file; the app never calculates it.
  const withheldTax: CostValue = settlement
    ? actualCost(settlement.withheldTax)
    : NOT_SYNCED;

  // Packaging is always estimated: the configured amount per order (Q-PRF-3).
  const packaging: CostValue =
    rates?.packagingPerOrder == null
      ? NOT_ENTERED
      : estimatedCost(rates.packagingPerOrder);

  return {
    packaging,
    platformFee,
    transactionFee,
    affiliate: affiliateCost,
    shipping,
    withheldTax,
    costOfGoods,
  };
};

/**
 * Split one order cost over its lines by line value (spec Chain, same rounding as M3).
 * Each line gets its floor share; the remainder goes to the last line so the total never drifts.
 */
export const splitByLine = (total: number, lineValues: readonly number[]) => {
  const orderValue = lineValues.reduce((sum, value) => sum + value, 0);
  const shares = lineValues.map(value =>
    Math.floor((total * value) / orderValue),
  );
  const remainder = total - shares.reduce((sum, share) => sum + share, 0);
  return shares.map((share, index) =>
    index === shares.length - 1 ? share + remainder : share,
  );
};
