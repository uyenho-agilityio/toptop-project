// The Platforms tab view (T-50): sales grouped by inventory item, and the platform comparison.
// A null figure means the value is not known yet (never 0).

export type SalesByItemRow = {
  itemId: string | null;
  itemName: string;
  units: number;
  revenue: number;
  platformFees: number | null;
  costOfGoods: number | null;
  returnCost: number | null;
  profit: number | null;
  margin: number | null;
  beforeAds: true;
};

export type PlatformComparisonRow = {
  platform: string;
  revenue: number;
  orders: number;
  averageOrderValue: number | null;
  cancelRate: number | null;
  returnRate: number | null;
  failedDeliveryRate: number | null;
  feeRate: number | null;
  costOfGoodsRate: number | null;
  contributionProfit: number | null;
  contributionMargin: number | null;
};

export type SalesByItemPage = {
  items: SalesByItemRow[];
  platforms: PlatformComparisonRow[];
};
