// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createWithAccess } from '@/server/guard';

// The receive route (T-79) runs through the real access wrapper, with a fake session check
// and a fake permission check, so the permission it declares is tested: a User is refused
// before the service runs.

const mocks = vi.hoisted(() => ({
  receiveRecordRoute: vi.fn(),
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
    receiveRecordRoute: mocks.receiveRecordRoute,
  };
});

const { POST } = await import('../route');

const RECORD_ID = '7c1f5f0e-1d2a-4b8c-9e3f-000000000020';

const withRole = (role?: string) =>
  new Request(`http://localhost/api/purchase-records/${RECORD_ID}/receive`, {
    method: 'POST',
    headers: role ? { 'x-role': role, 'content-type': 'application/json' } : {},
    body: JSON.stringify({ lines: [] }),
  });

const recordContext = () => ({
  params: Promise.resolve({ id: RECORD_ID }),
});

beforeEach(() => {
  mocks.receiveRecordRoute.mockReset();
  mocks.receiveRecordRoute.mockResolvedValue(Response.json({ id: RECORD_ID }));
});

describe('POST /api/purchase-records/[id]/receive', () => {
  it('should refuse a User and not run the receive service', async () => {
    const response = await POST(withRole('user'), recordContext());

    expect(response.status).toBe(403);
    expect(mocks.receiveRecordRoute).not.toHaveBeenCalled();
  });

  it('should refuse a signed-out caller with 401 and not run the service', async () => {
    const response = await POST(withRole(), recordContext());

    expect(response.status).toBe(401);
    expect(mocks.receiveRecordRoute).not.toHaveBeenCalled();
  });

  it('should run the receive service for an Admin', async () => {
    const response = await POST(withRole('admin'), recordContext());

    expect(response.status).toBe(200);
    expect(mocks.receiveRecordRoute).toHaveBeenCalledWith(
      'user-admin',
      RECORD_ID,
      expect.any(Request),
    );
  });
});
