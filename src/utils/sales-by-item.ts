// Sales grouped by inventory item (T-50, design-t50.md round 5). An order line counts
// units of each component item of its listing: line quantity × component quantity.

export type SalesLine = {
  lineId: string;
  platformSku: string;
  quantity: number;
};

export type ListingComponent = {
  itemId: string;
  itemName: string;
  quantity: number;
};

export type ListingLink = {
  platformSku: string;
  linked: boolean;
  components: readonly ListingComponent[];
};

export const UNLINKED_ITEM_NAME = 'Chưa liên kết';

export type ItemRow = {
  itemId: string | null;
  itemName: string;
  units: number;
  lineIds: string[];
};

// Groups the lines by item. A line whose platform SKU has no linked listing goes to one
// unlinked row (itemId null), shown as "Chưa liên kết".
export const groupLinesByItem = (
  lines: readonly SalesLine[],
  listings: readonly ListingLink[],
): ItemRow[] => {
  const rows = new Map<string | null, ItemRow>();

  const addUnits = (
    itemId: string | null,
    itemName: string,
    line: SalesLine,
    units: number,
  ) => {
    const row = rows.get(itemId) ?? {
      itemId,
      itemName,
      units: 0,
      lineIds: [],
    };
    row.units += units;
    row.lineIds.push(line.lineId);
    rows.set(itemId, row);
  };

  for (const line of lines) {
    const listing = listings.find(
      candidate =>
        candidate.platformSku === line.platformSku && candidate.linked,
    );

    if (!listing) {
      addUnits(null, UNLINKED_ITEM_NAME, line, line.quantity);
      continue;
    }

    for (const component of listing.components) {
      addUnits(
        component.itemId,
        component.itemName,
        line,
        line.quantity * component.quantity,
      );
    }
  }

  return [...rows.values()];
};

export type ItemCostInput = {
  revenue: number;
  platformFee: number;
  transactionFee: number;
  shipping: number;
  packaging: number;
  affiliate: number;
  costOfGoods: number | null;
  returnCost: number;
};

// Net profit of one item before ads (Q-SAL-4, Q-PRF-11). Every cost is a positive amount.
export const itemProfit = (input: ItemCostInput) => {
  if (input.costOfGoods === null) {
    return {
      profit: null,
      margin: null,
      beforeAds: true,
      reason: 'noCost' as const,
    };
  }

  const costs =
    input.platformFee +
    input.transactionFee +
    input.shipping +
    input.packaging +
    input.affiliate +
    input.costOfGoods +
    input.returnCost;
  const profit = input.revenue - costs;

  return {
    profit,
    margin: input.revenue === 0 ? null : profit / input.revenue,
    beforeAds: true,
  };
};

export type PlatformFigures = {
  platform: string;
  revenue: number;
  orders: number;
  cancelled: number;
  returned: number;
  failedDelivery: number;
  platformFees: number;
  costOfGoods: number;
  returnCost: number;
};

const ratio = (part: number, whole: number) =>
  whole === 0 ? null : part / whole;

// Platform comparison (Q-SAL-5). Shown only with two or more platforms.
export const platformComparison = (rows: readonly PlatformFigures[]) => {
  if (rows.length < 2) return [];

  return rows.map(row => {
    const contributionProfit =
      row.revenue - row.platformFees - row.costOfGoods - row.returnCost;

    return {
      platform: row.platform,
      revenue: row.revenue,
      orders: row.orders,
      averageOrderValue: ratio(row.revenue, row.orders),
      cancelRate: ratio(row.cancelled, row.orders),
      returnRate: ratio(row.returned, row.orders),
      failedDeliveryRate: ratio(row.failedDelivery, row.orders),
      feeRate: ratio(row.platformFees, row.revenue),
      costOfGoodsRate: ratio(row.costOfGoods, row.revenue),
      contributionProfit,
      contributionMargin: ratio(contributionProfit, row.revenue),
    };
  });
};
