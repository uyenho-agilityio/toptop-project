import { updateManualOrderRoute, withAccess } from '@/server';

type ManualOrderContext = { params: Promise<{ id: string }> };

// Edits the status and outcome of a hand-entered order (T-139): Admin only.
export const PATCH = withAccess<ManualOrderContext>(
  'admin',
  async (request, context, access) => {
    const { id } = await context.params;
    return updateManualOrderRoute(access.session.user.id, id, request);
  },
);
