// The claim list (T-143, spec m4-sales.md Q-CLM-1 to Q-CLM-9). The Response window is the
// per-platform claim deadline in hours (Q-CLM-2); 24 hours by default.
export const CLAIM_WINDOW_HOURS_DEFAULT = 24;
export const CLAIM_WINDOW_HOURS_MIN = 1;
export const CLAIM_WINDOW_HOURS_MAX = 720;

// An order is "due soon" (Needs your action) when less than this many hours are left (Q-SAL-11).
export const CLAIM_DUE_SOON_HOURS = 48;

// The tabs follow Seller Center (Q-CLM-8).
export const CLAIM_TABS = ['needs_action', 'claimable', 'claimed'] as const;
export type ClaimTab = (typeof CLAIM_TABS)[number];
export const CLAIM_TAB_DEFAULT: ClaimTab = 'needs_action';

// The filter chips (Q-CLM-8): one outcome, or both.
export const CLAIM_KINDS = ['all', 'return_refund', 'failed_delivery'] as const;
export type ClaimKind = (typeof CLAIM_KINDS)[number];

// The payment filter (Q-OUT-6).
export const CLAIM_PAYMENTS = ['all', 'cod', 'prepaid'] as const;
export type ClaimPayment = (typeof CLAIM_PAYMENTS)[number];

export const CLAIM_PAGE_SIZES = [20, 50, 100] as const;
export const CLAIM_PAGE_SIZE_DEFAULT = 20;

export const CLAIM_NOTE_MAX = 500;
