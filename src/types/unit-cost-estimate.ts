// The estimated unit cost of an item with no receipt yet (T-157, spec m3-suppliers P-VAL-5).
export type UnitCostEstimateView = {
  unitCost: number;
  source: 'listing_price' | 'listing_price_divided' | 'manual';
  comboDivisor: number | null;
  listingPrice: number | null;
};
