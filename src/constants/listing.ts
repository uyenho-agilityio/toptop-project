// Platform links (T-65, spec m3-catalog). A draft item has no unit until the Admin enters
// one on the confirmation screen (D1); this placeholder keeps the row valid until then.
export const LISTING_DRAFT_UNIT = '-';

export const LISTING_STATUS_PENDING = 'pending';
export const LISTING_STATUS_LINKED = 'linked';

// The longest product name the app keeps (the product name check in tables.ts).
export const LISTING_NAME_MAX_LENGTH = 120;

// The most units a combo may take (Q-MAP-7). A larger N is not suggested, so the row stays for the Admin.
export const COMBO_MAX_QUANTITY = 999;
