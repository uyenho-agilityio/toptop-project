import { removeMemberRoute, withAccess } from '@/server';

type MemberContext = { params: Promise<{ id: string }> };

// Removes a User from the caller's Business (T-18): Admin only.
export const DELETE = withAccess<MemberContext>(
  'admin',
  async (_request, context, access) => {
    const { id } = await context.params;
    return removeMemberRoute(access.session.user.id, id);
  },
);
