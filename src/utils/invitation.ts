import { INVITATION_STORED_STATUS } from '@/constants';
import type { InvitationStatus } from '@/types';

type StoredInvitation = {
  status: string;
  expiresAt: Date;
};

// The status an Admin sees. An accepted or revoked invitation keeps that
// status even after its expiry; a pending one past its expiry is Expired.
export const invitationStatus = (
  { status, expiresAt }: StoredInvitation,
  now: Date,
): InvitationStatus => {
  if (status === INVITATION_STORED_STATUS.accepted) return 'accepted';
  if (status === INVITATION_STORED_STATUS.revoked) return 'revoked';
  return expiresAt.getTime() <= now.getTime() ? 'expired' : 'invited';
};

// The link the Admin copies and sends (the app sends no email, Q-AUTH-3).
export const invitationLink = (appUrl: string, token: string) =>
  `${appUrl.replace(/\/+$/, '')}/invite/${token}`;
