import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { UnitCostEstimate } from '.';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ESTIMATE = {
  unitCost: 250_000,
  source: 'listing_price',
  comboDivisor: null,
  listingPrice: 250_000,
};

// Answers the estimate route with the given estimate, and a save with the figure it was sent.
const mockApi = (estimate: typeof ESTIMATE | null) => {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      return Response.json({
        ...ESTIMATE,
        unitCost: JSON.parse(String(init.body)).unitCost,
      });
    }
    return Response.json(estimate);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('UnitCostEstimate', () => {
  it('should show the estimate with the label that says where it comes from', async () => {
    mockApi(ESTIMATE);

    renderWithIntl(<UnitCostEstimate skuId="item-1" canChange={false} />);

    expect(await screen.findByText(/250,000/)).toBeInTheDocument();
    expect(screen.getByText('from listing price')).toBeInTheDocument();
  });

  it('should say the cost is not available yet when the item has no estimate', async () => {
    mockApi(null);

    renderWithIntl(<UnitCostEstimate skuId="item-1" canChange={false} />);

    expect(await screen.findByText('Not available yet')).toBeInTheDocument();
  });

  it('should let only an Admin change the estimate', async () => {
    mockApi(ESTIMATE);

    renderWithIntl(<UnitCostEstimate skuId="item-1" canChange={false} />);

    expect(
      await screen.findByLabelText('Estimated unit cost (VND)'),
    ).toBeDisabled();
  });

  it('should save the edited unit cost of the estimate', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi(ESTIMATE);

    renderWithIntl(<UnitCostEstimate skuId="item-1" canChange />);
    const field = await screen.findByLabelText('Estimated unit cost (VND)');
    await user.clear(field);
    await user.type(field, '240000');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const init = fetchMock.mock.calls[1][1] as RequestInit;
    expect(init.method).toBe('PUT');
    expect(JSON.parse(String(init.body))).toEqual({ unitCost: 240000 });
  });

  it('should create the first estimate by hand when the item has none', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return Response.json({
          unitCost: JSON.parse(String(init.body)).unitCost,
          source: 'manual',
          comboDivisor: null,
          listingPrice: null,
        });
      }
      return Response.json(null);
    });
    vi.stubGlobal('fetch', fetchMock);

    renderWithIntl(<UnitCostEstimate skuId="item-1" canChange />);
    const field = await screen.findByLabelText('Estimated unit cost (VND)');
    await user.type(field, '200000');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const init = fetchMock.mock.calls[1][1] as RequestInit;
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ unitCost: 200000 });
    expect(await screen.findByText('entered by hand')).toBeInTheDocument();
  });
});
