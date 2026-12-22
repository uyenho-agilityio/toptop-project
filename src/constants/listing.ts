// Platform links (T-65, spec m3-catalog). A draft item has no unit until the Admin enters
// one on the confirmation screen (D1); this placeholder keeps the row valid until then.
// The unit of a draft item when no pack word in its platform names says otherwise: a can of milk.
export const LISTING_DRAFT_UNIT = 'lon';
// The pack words a platform name may carry, and the unit they name for the draft (Q-MAP-4).
export const LISTING_PACK_UNITS = [
  { word: 'thùng', unit: 'thùng' },
  { word: 'lốc', unit: 'lốc' },
] as const;

export const LISTING_STATUS_PENDING = 'pending';
export const LISTING_STATUS_LINKED = 'linked';

// The longest product name the app keeps (the product name check in tables.ts).
export const LISTING_NAME_MAX_LENGTH = 120;

// The largest combo quantity the app can store: the integer limit of the quantity column (Q-MAP-7).
// No business limit: a shop may pack any number of units into one combo.
export const COMBO_MAX_QUANTITY = 2_147_483_647;
