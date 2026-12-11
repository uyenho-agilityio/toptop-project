// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createWithAccess } from '@/server/guard';

// The purchase record routes (T-77) run through the real access wrapper, with a fake
// session check and a fake permission check, so the permission each route declares is
// tested: a User is refused on every write before the service runs.

const mocks = vi.hoisted(() => ({
  createPurchaseRecordRoute: vi.fn(),
  updatePurchaseRecordRoute: vi.fn(),
  cancelPurchaseRecordRoute: vi.fn(),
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
    permission === 'admin' && access.role === 'admin';
  return {
    withAccess: createWithAccess(check as never, authorize as never),
    createPurchaseRecordRoute: mocks.createPurchaseRecordRoute,
    updatePurchaseRecordRoute: mocks.updatePurchaseRecordRoute,
    cancelPurchaseRecordRoute: mocks.cancelPurchaseRecordRoute,
  };
});

const { POST } = await import('../route');
const { PATCH } = await import('../[id]/route');
const { POST: CANCEL } = await import('../[id]/cancel/route');

const RECORD_ID = '7c1f5f0e-1d2a-4b8c-9e3f-000000000002';

const withRole = (url: string, method: string, role?: string) =>
  new Request(url, {
    method,
    headers: role ? { 'x-role': role } : {},
  });

const recordContext = () => ({
  params: Promise.resolve({ id: RECORD_ID }),
});

beforeEach(() => {
  mocks.createPurchaseRecordRoute.mockReset();
  mocks.updatePurchaseRecordRoute.mockReset();
  mocks.cancelPurchaseRecordRoute.mockReset();
  mocks.createPurchaseRecordRoute.mockResolvedValue(
    Response.json({ id: RECORD_ID }, { status: 201 }),
  );
  mocks.updatePurchaseRecordRoute.mockResolvedValue(
    Response.json({ id: RECORD_ID }),
  );
  mocks.cancelPurchaseRecordRoute.mockResolvedValue(
    Response.json({ id: RECORD_ID, status: 'cancelled' }),
  );
});

describe('POST /api/purchase-records', () => {
  const url = 'http://localhost/api/purchase-records';

  it('should refuse a signed-out request with 401 and not run the service', async () => {
    const response = await POST(withRole(url, 'POST'), {});

    expect(response.status).toBe(401);
    expect(mocks.createPurchaseRecordRoute).not.toHaveBeenCalled();
  });

  it('should refuse a User with 403 and not run the service', async () => {
    const response = await POST(withRole(url, 'POST', 'user'), {});

    expect(response.status).toBe(403);
    expect(mocks.createPurchaseRecordRoute).not.toHaveBeenCalled();
  });

  it('should run the service for the Admin and answer 201', async () => {
    const response = await POST(withRole(url, 'POST', 'admin'), {});

    expect(response.status).toBe(201);
    expect(mocks.createPurchaseRecordRoute).toHaveBeenCalledWith(
      'user-admin',
      expect.any(Request),
    );
  });
});

describe('PATCH /api/purchase-records/[id]', () => {
  const url = `http://localhost/api/purchase-records/${RECORD_ID}`;

  it('should refuse a User with 403 and not run the service', async () => {
    const response = await PATCH(
      withRole(url, 'PATCH', 'user'),
      recordContext(),
    );

    expect(response.status).toBe(403);
    expect(mocks.updatePurchaseRecordRoute).not.toHaveBeenCalled();
  });

  it('should refuse a signed-out request with 401', async () => {
    const response = await PATCH(withRole(url, 'PATCH'), recordContext());

    expect(response.status).toBe(401);
    expect(mocks.updatePurchaseRecordRoute).not.toHaveBeenCalled();
  });

  it('should run the service for the Admin with the record id', async () => {
    const response = await PATCH(
      withRole(url, 'PATCH', 'admin'),
      recordContext(),
    );

    expect(response.status).toBe(200);
    expect(mocks.updatePurchaseRecordRoute).toHaveBeenCalledWith(
      'user-admin',
      RECORD_ID,
      expect.any(Request),
    );
  });
});

describe('POST /api/purchase-records/[id]/cancel', () => {
  const url = `http://localhost/api/purchase-records/${RECORD_ID}/cancel`;

  it('should refuse a User with 403 and not run the service', async () => {
    const response = await CANCEL(
      withRole(url, 'POST', 'user'),
      recordContext(),
    );

    expect(response.status).toBe(403);
    expect(mocks.cancelPurchaseRecordRoute).not.toHaveBeenCalled();
  });

  it('should run the service for the Admin with the record id', async () => {
    const response = await CANCEL(
      withRole(url, 'POST', 'admin'),
      recordContext(),
    );

    expect(response.status).toBe(200);
    expect(mocks.cancelPurchaseRecordRoute).toHaveBeenCalledWith(
      'user-admin',
      RECORD_ID,
    );
  });
});
