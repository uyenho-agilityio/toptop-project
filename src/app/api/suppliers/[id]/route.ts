import { updateSupplierRoute, withAccess } from '@/server';

type SupplierContext = { params: Promise<{ id: string }> };

// Changes, deactivates or reactivates one supplier (T-76): Admin only.
export const PATCH = withAccess<SupplierContext>(
  'admin',
  async (request, context, access) => {
    const { id } = await context.params;
    return updateSupplierRoute(access.session.user.id, id, request);
  },
);
