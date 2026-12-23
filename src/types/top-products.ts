// The top-selling products view (T-51): one row per shop and platform SKU, in two rankings.
// Figures come from valid orders only (Q-ENG-4): cancelled and returned orders are left out.

export type TopProductRow = {
  key: string;
  shopId: string;
  shopName: string;
  sku: string;
  productName: string;
  revenue: number;
  quantity: number;
};

export type TopProductsPage = {
  byRevenue: TopProductRow[];
  byQuantity: TopProductRow[];
};

export type TopProductsMetric = 'revenue' | 'quantity';
