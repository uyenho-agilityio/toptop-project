import { revokeInvitationRoute, withAccess } from '@/server';

type RevokeContext = { params: Promise<{ id: string }> };

// Revokes a pending invitation of the caller's Business (T-11).
export const POST = withAccess<RevokeContext>(
  'admin',
  async (_request, context, access) => {
    const { id } = await context.params;
    return revokeInvitationRoute(access.session.user.id, id);
  },
);
