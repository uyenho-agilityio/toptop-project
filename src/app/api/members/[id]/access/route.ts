import {
  getMemberAccessRoute,
  setMemberAccessRoute,
  withAccess,
} from '@/server';

type MemberContext = { params: Promise<{ id: string }> };

// The modules of one member of the caller's Business (T-13): Admin only.
export const GET = withAccess<MemberContext>(
  'admin',
  async (_request, context, access) => {
    const { id } = await context.params;
    return getMemberAccessRoute(access.session.user.id, id);
  },
);

// Sets View or No Access on one module for a User (T-13): Admin only.
export const PUT = withAccess<MemberContext>(
  'admin',
  async (request, context, access) => {
    const { id } = await context.params;
    return setMemberAccessRoute(access.session.user.id, id, request);
  },
);
