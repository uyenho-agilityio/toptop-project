// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createWithAccess } from '@/server/guard';

// The supplier analysis route (T-81, Q-PERM-2, Q-PERM-3) runs through the real access wrapper,
// with a fake session check and a fake permission check. A User without the Suppliers
// permission is refused before the service runs, so no money figure leaves the server.

const mocks = vi.hoisted(() => ({
  supplierAnalysisRoute: vi.fn(),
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
    supplierAnalysisRoute: mocks.supplierAnalysisRoute,
  };
});

const { GET } = await import('../route');

const request = (role?: string, search = '') =>
  new Request(`http://localhost/api/supplier-analysis${search}`, {
    headers: role ? { 'x-role': role } : {},
  });

const ANALYSIS = { range: { from: '2026-12-08', to: '2026-12-14' } };

beforeEach(() => {
  mocks.supplierAnalysisRoute.mockReset();
  mocks.supplierAnalysisRoute.mockResolvedValue(Response.json(ANALYSIS));
});

describe('GET /api/supplier-analysis', () => {
  it('should refuse a signed-out request with 401 and not run the service', async () => {
    const response = await GET(request(), {});

    expect(response.status).toBe(401);
    expect(mocks.supplierAnalysisRoute).not.toHaveBeenCalled();
  });

  it('should refuse a User without the Suppliers permission with 403 and not run the service', async () => {
    const response = await GET(request('user', '?period=weekly'), {});

    expect(response.status).toBe(403);
    expect(mocks.supplierAnalysisRoute).not.toHaveBeenCalled();
  });

  it('should return the analysis, passing the URL filters on, to a User with the Suppliers permission', async () => {
    const response = await GET(
      request('supplier', '?period=monthly&latestPage=2'),
      {},
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(ANALYSIS);
    expect(mocks.supplierAnalysisRoute).toHaveBeenCalledWith(
      'user-supplier',
      '?period=monthly&latestPage=2',
    );
  });
});
