import { resolveStockReturnRoute, withAccess } from '@/server';

type ReturnContext = { params: Promise<{ id: string }> };

// The Admin's choice for one return awaiting receipt (T-73): Admin only.
export const POST = withAccess<ReturnContext>(
  'admin',
  async (request, context, access) => {
    const { id } = await context.params;
    return resolveStockReturnRoute(access.session.user.id, id, request);
  },
);
