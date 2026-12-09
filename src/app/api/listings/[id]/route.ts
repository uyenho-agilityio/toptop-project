import { changeListingLinkRoute, withAccess } from '@/server';

type ListingContext = { params: Promise<{ id: string }> };

// Changes the items of a linked platform product (T-65): Admin only.
export const PATCH = withAccess<ListingContext>(
  'admin',
  async (request, context, access) => {
    const { id } = await context.params;
    return changeListingLinkRoute(access.session.user.id, id, request);
  },
);
