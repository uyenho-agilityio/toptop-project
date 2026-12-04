import {
  authorizationCallbackRoute,
  callbackLimitRoute,
  withAccess,
} from '@/server';

// The callback of a platform authorization (T-31A): Admin only, one-time state.
// The per-IP limit runs first, before sign-in, so unauthenticated callbacks count too.
const guardedCallback = withAccess('admin', async (request, _context, access) =>
  authorizationCallbackRoute(access.session.user.id, request),
);

export const GET = async (
  request: Request,
  context: Parameters<typeof guardedCallback>[1],
) => {
  const refused = await callbackLimitRoute(request);
  if (refused) return refused;
  return guardedCallback(request, context);
};
