// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createWithAccess } from '@/server/guard';

// The payables route (T-80, Q-PERM-2, Q-PERM-3) runs through the real access wrapper, with a
// fake session check and a fake permission check. A User without the Suppliers permission is
// refused before the service runs, so no money figure leaves the server.

const mocks = vi.hoisted(() => ({
  payablesRoute: vi.fn(),
}));

vi.mock('@/server', async () => {
  const check = async (headers: Headers) => {
    const role = headers.get('x-role');
    if (!role) return { status: 'signed_out' as const, session: null };
    return {
      status: 'allowed' as const,
      isSystemAdmin: false,
      session: { user: { id: `user-${role}` } },
      role,
    };
  };
  const authorize = async (access: { role?: string }, permission: unknown) =>
    typeof permission === 'object' &&
    permission !== null &&
    (permission as { module?: string }).module === 'supplier'
      ? access.role === 'supplier'
      : false;
  return {
    withAccess: createWithAccess(check as never, authorize as never),
    payablesRoute: mocks.payablesRoute,
  };
});

const { GET } = await import('../route');

const request = (role?: string) =>
  new Request('http://localhost/api/payables', {
    headers: role ? { 'x-role': role } : {},
  });

const FIGURES = {
  owed: { amount: 500000, count: 1 },
  dueSoon: { amount: 0, count: 0 },
  overdue: { amount: 0, count: 0 },
};

beforeEach(() => {
  mocks.payablesRoute.mockReset();
  mocks.payablesRoute.mockResolvedValue(Response.json(FIGURES));
});

describe('GET /api/payables', () => {
  it('should refuse a signed-out request with 401 and not run the service', async () => {
    const response = await GET(request(), {});

    expect(response.status).toBe(401);
    expect(mocks.payablesRoute).not.toHaveBeenCalled();
  });

  it('should refuse a User without the Suppliers permission with 403 and not run the service', async () => {
    const response = await GET(request('user'), {});

    expect(response.status).toBe(403);
    expect(mocks.payablesRoute).not.toHaveBeenCalled();
  });

  it('should return the figures to a User with the Suppliers permission', async () => {
    const response = await GET(request('supplier'), {});

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(FIGURES);
    expect(mocks.payablesRoute).toHaveBeenCalledWith('user-supplier');
  });
});
