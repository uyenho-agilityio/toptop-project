import type { InvitationView } from '@/types';
import { httpClient } from './httpClient';

type CreatedInvitation = { invitation: InvitationView; link: string };
type InvitationsResponse = { invitations: InvitationView[] };
type RevokedInvitation = { invitation: InvitationView };

// Client calls to the invitation API (T-11). The app sends no email: the
// link returned by `createInvitation` is the Admin's to copy and send.
export const createInvitation = (email: string) =>
  httpClient.post<CreatedInvitation>('/api/invitations', { email });

export const listInvitations = async () =>
  (await httpClient.get<InvitationsResponse>('/api/invitations')).invitations;

export const revokeInvitation = async (id: string) =>
  (await httpClient.post<RevokedInvitation>(`/api/invitations/${id}/revoke`))
    .invitation;
