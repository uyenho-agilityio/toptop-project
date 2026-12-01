// What an Admin sees about an invitation (T-11). `expired` is derived from the
// expiry date, not stored.
export type InvitationStatus = 'invited' | 'accepted' | 'revoked' | 'expired';

export type InvitationView = {
  id: string;
  email: string;
  status: InvitationStatus;
  /** ISO 8601 date-time. */
  expiresAt: string;
};
