import type { ORDER_STATUSES } from '@/constants';
import type { BusinessScope } from './business-scope';

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** One line of an order: value = quantity x price - discount (Q-ENG-4). Money is integer VND (Q-ENG-7). */
export type OrderLineRecord = {
  quantity: number;
  price: number;
  discount: number;
};

/** One order as the engine reads it (spec Q-ENG-2): its lines are summed into its value. */
export type OrderRecord = {
  id: string;
  businessId: string;
  shopId: string;
  /** The order day in Vietnam time, `yyyy-mm-dd`. */
  date: string;
  status: OrderStatus;
  lines: readonly OrderLineRecord[];
};

/** Inclusive range of Vietnam days, `yyyy-mm-dd`. */
export type DateRange = { from: string; to: string };

/** Why a value is missing, the same reasons as the shared `DataValue` component. */
export type MissingReason = 'notEntered' | 'notSynced' | 'noAccess' | 'noCost';

/** A value the engine cannot give yet: a null plus a reason (Q-ENG-6), never 0. */
export type Unavailable = { value: null; reason: MissingReason };

export type MetricValue = number | Unavailable;

export type MetricsInput = {
  scope: BusinessScope;
  range: DateRange;
  /** The selected shops. Omitted means every shop of the Business. */
  shopIds?: readonly string[];
  orders: readonly OrderRecord[];
};

export type Metrics = {
  /** Not entered when no shop is selected (Q-FLT-3). */
  orderCount: MetricValue;
  netRevenue: MetricValue;
  /** Cost and profit arrive in M4 (Q-ENG-1). */
  cost: MetricValue;
  profit: MetricValue;
};

export type MetricName = keyof Metrics;

/** Percent for counts and revenue, amount for a change in money (always for profit, T-29), points for rates. */
export type ChangeKind = 'percent' | 'amount' | 'points';

export type ChangeDirection = 'up' | 'down' | 'flat';

export type ChangeTone = 'good' | 'bad' | 'neutral';

export type MetricChange = {
  kind: ChangeKind;
  /** Percent as a ratio (0.12 is 12%), amount in VND, points in percentage points. Null when unavailable. */
  value: number | null;
  direction: ChangeDirection;
  tone: ChangeTone;
};

export type MetricComparison = {
  current: MetricValue;
  previous: MetricValue;
  change: MetricChange;
};

export type MetricsComparison = Record<MetricName, MetricComparison>;

/** How each metric is compared. Profit is always compared as an amount of money (T-29). */
export type MetricChangeRules = {
  [Name in MetricName]: {
    kind: Name extends 'profit' ? 'amount' : ChangeKind;
    /** A rise is bad for this metric. */
    isInverse: boolean;
  };
};
