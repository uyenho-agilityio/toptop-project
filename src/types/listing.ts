// A platform product of the Business with the items it uses (T-65, Q7). Pending products
// show their draft item until the Admin confirms them.
import type { InventoryPaging } from './inventory';

// One page of the platform products of a status (list-pagination rule).
export type PlatformListingPage = {
  rows: PlatformListingRow[];
  paging: InventoryPaging;
};

export type PlatformListingRow = {
  id: string;
  platformSkuId: string;
  name: string;
  variation: string | null;
  status: string;
  items: { code: string; quantity: number }[];
  // Reference figures from the file and the app's stock (T-156, Q-MAP-5). Null means no figure.
  referenceStock: number | null;
  appStock: number | null;
  suggestedCombo: { code: string; quantity: number } | null;
};
