// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createWithAccess } from '@/server/guard';

// The payment routes (T-78) run through the real access wrapper, with a fake session check
// and a fake permission check, so the permission each route declares is tested: a User is
// refused on every write before the service runs.

const mocks = vi.hoisted(() => ({
  recordPaymentRoute: vi.fn(),
  cancelPaymentRoute: vi.fn(),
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
    recordPaymentRoute: mocks.recordPaymentRoute,
    cancelPaymentRoute: mocks.cancelPaymentRoute,
  };
});

const { POST } = await import('../route');
const { POST: CANCEL } = await import('../[paymentId]/cancel/route');

const RECORD_ID = '7c1f5f0e-1d2a-4b8c-9e3f-000000000002';
const PAYMENT_ID = '7c1f5f0e-1d2a-4b8c-9e3f-000000000003';

const withRole = (url: string, method: string, role?: string, body?: unknown) =>
  new Request(url, {
    method,
    headers: role ? { 'x-role': role, 'content-type': 'application/json' } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const recordContext = () => ({
  params: Promise.resolve({ id: RECORD_ID }),
});

const paymentContext = () => ({
  params: Promise.resolve({ id: RECORD_ID, paymentId: PAYMENT_ID }),
});

beforeEach(() => {
  mocks.recordPaymentRoute.mockReset();
  mocks.cancelPaymentRoute.mockReset();
  mocks.recordPaymentRoute.mockResolvedValue(
    Response.json({ id: RECORD_ID }, { status: 201 }),
  );
  mocks.cancelPaymentRoute.mockResolvedValue(Response.json({ id: RECORD_ID }));
});

describe('POST /api/purchase-records/[id]/payments', () => {
  it('should record a payment for an Admin', async () => {
    const response = await POST(
      withRole(
        `https://x/api/purchase-records/${RECORD_ID}/payments`,
        'POST',
        'admin',
        {
          amount: 300000,
          paidOn: '2026-12-05',
          source: 'cash',
          note: null,
        },
      ),
      recordContext(),
    );

    expect(response.status).toBe(201);
    expect(mocks.recordPaymentRoute).toHaveBeenCalledWith(
      'user-admin',
      RECORD_ID,
      expect.any(Request),
    );
  });

  it('should refuse a payment from a User before the service runs', async () => {
    const response = await POST(
      withRole(
        `https://x/api/purchase-records/${RECORD_ID}/payments`,
        'POST',
        'user',
        {
          amount: 300000,
          paidOn: '2026-12-05',
          source: 'cash',
        },
      ),
      recordContext(),
    );

    expect(response.status).toBe(403);
    expect(mocks.recordPaymentRoute).not.toHaveBeenCalled();
  });

  it('should refuse a signed-out caller', async () => {
    const response = await POST(
      withRole(`https://x/api/purchase-records/${RECORD_ID}/payments`, 'POST'),
      recordContext(),
    );

    expect(response.status).toBe(401);
    expect(mocks.recordPaymentRoute).not.toHaveBeenCalled();
  });
});

describe('POST /api/purchase-records/[id]/payments/[paymentId]/cancel', () => {
  it('should cancel a payment for an Admin', async () => {
    const response = await CANCEL(
      withRole(
        `https://x/api/purchase-records/${RECORD_ID}/payments/${PAYMENT_ID}/cancel`,
        'POST',
        'admin',
        { reason: 'Wrong amount' },
      ),
      paymentContext(),
    );

    expect(response.status).toBe(200);
    expect(mocks.cancelPaymentRoute).toHaveBeenCalledWith(
      'user-admin',
      RECORD_ID,
      PAYMENT_ID,
      expect.any(Request),
    );
  });

  it('should refuse a cancel from a User before the service runs', async () => {
    const response = await CANCEL(
      withRole(
        `https://x/api/purchase-records/${RECORD_ID}/payments/${PAYMENT_ID}/cancel`,
        'POST',
        'user',
        { reason: 'Wrong amount' },
      ),
      paymentContext(),
    );

    expect(response.status).toBe(403);
    expect(mocks.cancelPaymentRoute).not.toHaveBeenCalled();
  });
});
