// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createWithAccess } from '@/server/guard';

// The supplier routes (T-76) run through the real access wrapper, with a fake session
// check and a fake permission check, so the permission each route declares is tested:
// a User is refused on POST and PATCH before the service runs.

const mocks = vi.hoisted(() => ({
  createSupplierRoute: vi.fn(),
  updateSupplierRoute: vi.fn(),
}));

vi.mock('@/server', async () => {
  const guard =
    await vi.importActual<typeof import('@/server/guard')>('@/server/guard');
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
    permission === 'admin' && access.role === 'admin';
  return {
    withAccess: createWithAccess(check as never, authorize as never),
    createSupplierRoute: mocks.createSupplierRoute,
    updateSupplierRoute: mocks.updateSupplierRoute,
  };
});

const { POST } = await import('../route');
const { PATCH } = await import('../[id]/route');

const SUPPLIER_ID = '7c1f5f0e-1d2a-4b8c-9e3f-000000000001';

const request = (role?: string) =>
  new Request('http://localhost/api/suppliers', {
    method: 'POST',
    headers: role ? { 'x-role': role } : {},
  });

const patchContext = () => ({
  params: Promise.resolve({ id: SUPPLIER_ID }),
});

beforeEach(() => {
  mocks.createSupplierRoute.mockReset();
  mocks.updateSupplierRoute.mockReset();
  mocks.createSupplierRoute.mockResolvedValue(
    Response.json({ id: SUPPLIER_ID }, { status: 201 }),
  );
  mocks.updateSupplierRoute.mockResolvedValue(
    Response.json({ id: SUPPLIER_ID }),
  );
});

describe('POST /api/suppliers', () => {
  it('should refuse a signed-out request with 401 and not run the service', async () => {
    const response = await POST(request(), {});

    expect(response.status).toBe(401);
    expect(mocks.createSupplierRoute).not.toHaveBeenCalled();
  });

  it('should refuse a User with 403 and not run the service', async () => {
    const response = await POST(request('user'), {});

    expect(response.status).toBe(403);
    expect(mocks.createSupplierRoute).not.toHaveBeenCalled();
  });

  it('should run the service for the Admin', async () => {
    const response = await POST(request('admin'), {});

    expect(response.status).toBe(201);
    expect(mocks.createSupplierRoute).toHaveBeenCalledWith(
      'user-admin',
      expect.any(Request),
    );
  });
});

describe('PATCH /api/suppliers/[id]', () => {
  const patch = (role?: string) =>
    new Request(`http://localhost/api/suppliers/${SUPPLIER_ID}`, {
      method: 'PATCH',
      headers: role ? { 'x-role': role } : {},
    });

  it('should refuse a User with 403 and not run the service', async () => {
    const response = await PATCH(patch('user'), patchContext());

    expect(response.status).toBe(403);
    expect(mocks.updateSupplierRoute).not.toHaveBeenCalled();
  });

  it('should refuse a signed-out request with 401', async () => {
    const response = await PATCH(patch(), patchContext());

    expect(response.status).toBe(401);
    expect(mocks.updateSupplierRoute).not.toHaveBeenCalled();
  });

  it('should run the service for the Admin with the supplier id', async () => {
    const response = await PATCH(patch('admin'), patchContext());

    expect(response.status).toBe(200);
    expect(mocks.updateSupplierRoute).toHaveBeenCalledWith(
      'user-admin',
      SUPPLIER_ID,
      expect.any(Request),
    );
  });
});
