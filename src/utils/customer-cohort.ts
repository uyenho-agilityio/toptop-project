import { COHORT_WINDOW_DAYS, MIN_COHORT_BUYERS } from '@/constants';
import type { CohortWindowDays } from '@/constants';

// Repeat rate by customer cohort (T-150, spec m4-customers Q-CUS-4). Pure: the server reads
// the valid keyed orders and passes one row per order, with the SKU of its first line.

const DAY_MS = 24 * 60 * 60 * 1000;
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const UNKNOWN_PRODUCT = 'unknown';

export type CohortOrder = {
  buyerKey: string;
  platform: string;
  orderTime: Date;
  sku: string | null;
};

export type CohortWindow = {
  eligible: number;
  repeated: number;
  rate: number | null;
};

export type CohortRow = {
  month: string;
  buyers: number;
  littleData: boolean;
  windows: Record<CohortWindowDays, CohortWindow>;
};

export type CohortSummary = {
  byPlatform: Record<string, CohortRow[]>;
  /** Per platform, then per first product bought: products are never combined across platforms. */
  byProduct: Record<string, Record<string, CohortRow[]>>;
};

type Buyer = {
  platform: string;
  firstAt: number;
  firstSku: string | null;
  times: number[];
};

const groupBy = <T>(items: T[], keyOf: (item: T) => string) => {
  const groups = new Map<string, T[]>();
  items.forEach(item => {
    const key = keyOf(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  });
  return Object.fromEntries(groups);
};

const buildBuyers = (orders: CohortOrder[]): Buyer[] =>
  Object.values(
    groupBy(orders, order => `${order.platform}\u0000${order.buyerKey}`),
  ).map(buyerOrders => {
    const sorted = [...buyerOrders].sort(
      (a, b) => a.orderTime.getTime() - b.orderTime.getTime(),
    );
    const [first] = sorted;
    return {
      platform: first.platform,
      firstAt: first.orderTime.getTime(),
      firstSku: first.sku,
      times: sorted.map(order => order.orderTime.getTime()),
    };
  });

const vietnamMonth = (instant: number) =>
  new Date(instant + VIETNAM_OFFSET_MS).toISOString().slice(0, 7);

const windowOf = (
  buyers: Buyer[],
  days: CohortWindowDays,
  dataEnd: number,
): CohortWindow => {
  const closed = buyers.filter(
    buyer => buyer.firstAt + days * DAY_MS <= dataEnd,
  );
  const repeated = closed.filter(buyer =>
    buyer.times.some(
      time => time > buyer.firstAt && time - buyer.firstAt <= days * DAY_MS,
    ),
  );
  return {
    eligible: closed.length,
    repeated: repeated.length,
    rate: closed.length === 0 ? null : repeated.length / closed.length,
  };
};

const cohortRows = (buyers: Buyer[], dataEnd: number): CohortRow[] =>
  Object.entries(groupBy(buyers, buyer => vietnamMonth(buyer.firstAt)))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, members]) => ({
      month,
      buyers: members.length,
      littleData: members.length < MIN_COHORT_BUYERS,
      windows: COHORT_WINDOW_DAYS.reduce(
        (windows, days) => ({
          ...windows,
          [days]: windowOf(members, days, dataEnd),
        }),
        {} as Record<CohortWindowDays, CohortWindow>,
      ),
    }));

const splitRows = (
  buyers: Buyer[],
  keyOf: (buyer: Buyer) => string,
  dataEnd: number,
): Record<string, CohortRow[]> =>
  Object.fromEntries(
    Object.entries(groupBy(buyers, keyOf)).map(([key, members]) => [
      key,
      cohortRows(members, dataEnd),
    ]),
  );

export const summarizeCohorts = (
  orders: CohortOrder[],
  dataEnd: Date,
): CohortSummary => {
  const buyers = buildBuyers(orders);
  const end = dataEnd.getTime();
  return {
    byPlatform: splitRows(buyers, buyer => buyer.platform, end),
    byProduct: Object.fromEntries(
      Object.entries(groupBy(buyers, buyer => buyer.platform)).map(
        ([platform, members]) => [
          platform,
          splitRows(members, buyer => buyer.firstSku ?? UNKNOWN_PRODUCT, end),
        ],
      ),
    ),
  };
};
