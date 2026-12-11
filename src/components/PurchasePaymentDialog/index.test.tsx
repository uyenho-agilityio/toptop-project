import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { PurchasePaymentForm } from '.';

// The payment form of a purchase record (T-78). The Admin records a payment within the
// amount still owed, or cancels a wrong one with a reason. Nothing is sent before the Admin
// confirms.

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const RECORD_ID = '30000000-0000-4000-8000-000000000001';
const PAYMENT_ID = '30000000-0000-4000-8000-000000000009';

describe('PurchasePaymentForm, record a payment', () => {
  it('should show the amount still owed and the payment source list', () => {
    renderWithIntl(
      <PurchasePaymentForm
        mode="record"
        recordId={RECORD_ID}
        amountOwed={800000}
        onCancel={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    expect(screen.getByText('Still owed: 800,000 ₫')).toBeInTheDocument();
    expect(screen.getByLabelText('Amount')).toBeInTheDocument();
    expect(screen.getByLabelText('Payment date')).toBeInTheDocument();
    expect(screen.getByLabelText('Payment source')).toBeInTheDocument();
    expect(screen.getByLabelText('Note')).toBeInTheDocument();
  });

  it('should group the amount with thousand separators as it is typed', async () => {
    renderWithIntl(
      <PurchasePaymentForm
        mode="record"
        recordId={RECORD_ID}
        amountOwed={800000}
        onCancel={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    await userEvent.type(screen.getByLabelText('Amount'), '440000');

    expect(screen.getByLabelText('Amount')).toHaveValue('440,000');
  });

  it('should refuse an amount above the amount still owed and send nothing', async () => {
    const fetchMock = mockFetch(Response.json({}, { status: 201 }));
    renderWithIntl(
      <PurchasePaymentForm
        mode="record"
        recordId={RECORD_ID}
        amountOwed={800000}
        onCancel={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    await userEvent.type(screen.getByLabelText('Amount'), '800001');
    await userEvent.click(screen.getByRole('button', { name: 'Save payment' }));

    expect(
      screen.getByText('The amount is more than the amount still owed.'),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should save a payment within the amount owed and report it saved', async () => {
    const onSaved = vi.fn();
    const fetchMock = mockFetch(
      Response.json({ id: RECORD_ID }, { status: 201 }),
    );
    renderWithIntl(
      <PurchasePaymentForm
        mode="record"
        recordId={RECORD_ID}
        amountOwed={800000}
        onCancel={vi.fn()}
        onSaved={onSaved}
      />,
    );

    await userEvent.type(screen.getByLabelText('Amount'), '300000');
    await userEvent.click(screen.getByRole('button', { name: 'Save payment' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`/api/purchase-records/${RECORD_ID}/payments`);
    expect(JSON.parse(init.body)).toMatchObject({
      amount: 300000,
      source: 'cash',
    });
  });
});

describe('PurchasePaymentForm, cancel a payment', () => {
  it('should require a reason before the cancel is sent', async () => {
    const fetchMock = mockFetch(Response.json({}));
    renderWithIntl(
      <PurchasePaymentForm
        mode="cancel"
        recordId={RECORD_ID}
        paymentId={PAYMENT_ID}
        amount={300000}
        paidOn="2026-12-05"
        onCancel={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    await userEvent.click(
      screen.getByRole('button', { name: 'Cancel this payment' }),
    );

    expect(screen.getByText('Enter a reason.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should cancel with the reason and report it saved', async () => {
    const onSaved = vi.fn();
    const fetchMock = mockFetch(Response.json({ id: RECORD_ID }));
    renderWithIntl(
      <PurchasePaymentForm
        mode="cancel"
        recordId={RECORD_ID}
        paymentId={PAYMENT_ID}
        amount={300000}
        paidOn="2026-12-05"
        onCancel={vi.fn()}
        onSaved={onSaved}
      />,
    );

    await userEvent.type(
      screen.getByLabelText('Reason for cancelling'),
      'Wrong amount',
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Cancel this payment' }),
    );

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      `/api/purchase-records/${RECORD_ID}/payments/${PAYMENT_ID}/cancel`,
    );
    expect(JSON.parse(init.body)).toEqual({ reason: 'Wrong amount' });
  });
});
