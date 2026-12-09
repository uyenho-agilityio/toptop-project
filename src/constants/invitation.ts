// Invitation rules (spec Q-AUTH-4, Q-AUTH-5, T-11).

// An invitation link expires this many days after it is created.
export const INVITATION_TTL_DAYS = 7;

// Random token size before encoding: at least 32 bytes (T-11).
export const INVITATION_TOKEN_BYTES = 32;

// Invitations one Admin may create per window, in seconds (T-11: 20 per hour).
export const INVITATION_RATE_LIMIT = { window: 60 * 60, max: 20 } as const;

// Values stored in `invitation.status`. They keep Better Auth's organization
// vocabulary; the UI shows them as Invited, Accepted, Revoked and Expired.
export const INVITATION_STORED_STATUS = {
  invited: 'pending',
  accepted: 'accepted',
  revoked: 'canceled',
} as const;

// The role an invited person gets (Q-AUTH-2): a User with no modules.
export const INVITATION_ROLE = 'user';

// The module an accepted User gets as View, so the first page is not blank (Admin choice).
export const INVITATION_DEFAULT_MODULE = 'overview';

// Accept attempts per client IP: 10 per minute (T-12). Counted for every attempt.
export const INVITATION_ACCEPT_RATE_LIMIT = { window: 60, max: 10 } as const;
