import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { CostSettings } from '.';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// Answers the cost settings route with nothing saved, and a save with the setting it was sent.
const mockApi = () => {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PUT')
      return Response.json(JSON.parse(String(init.body)));
    return Response.json([]);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('CostSettings', () => {
  it('should show every rate empty, because nothing is pre-filled', async () => {
    mockApi();

    renderWithIntl(<CostSettings platform="tiktok_shop" canChange />);

    expect(await screen.findByLabelText('Total fee rate (%)')).toHaveValue(
      null,
    );
    expect(screen.getByLabelText('Shipping per order (VND)')).toHaveValue(null);
    expect(screen.getByLabelText('Packaging per order (VND)')).toHaveValue(
      null,
    );
  });

  it('should save a total fee rate typed as a percentage, as a fraction', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi();

    renderWithIntl(<CostSettings platform="tiktok_shop" canChange />);
    await user.type(await screen.findByLabelText('Total fee rate (%)'), '21');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const init = fetchMock.mock.calls[1][1] as RequestInit;
    expect(JSON.parse(String(init.body))).toMatchObject({
      platform: 'tiktok_shop',
      totalRate: 0.21,
    });
  });

  it('should say which figures are actual and which are estimates', async () => {
    mockApi();

    renderWithIntl(<CostSettings platform="shopee" canChange />);

    expect(
      await screen.findByText(/estimates until the order is settled/i),
    ).toBeInTheDocument();
  });
});
