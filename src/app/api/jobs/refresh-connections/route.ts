import { refreshConnectionsJobRoute } from '@/server';

// The token refresh job (T-31A, Q-CON-2). It is not a user route: the caller
// proves itself with the job secret.
export const POST = async (request: Request) =>
  refreshConnectionsJobRoute(request);
