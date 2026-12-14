import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { ExpiryNotice } from '.';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const mockSummary = (expiringItems: number) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ expiringItems, warnDays: 30 })),
  );

describe('ExpiryNotice', () => {
  it('should say how many items have lots expiring within the window', async () => {
    mockSummary(2);

    renderWithIntl(<ExpiryNotice />);

    expect(
      await screen.findByText('2 items have lots expiring within 30 days'),
    ).toBeInTheDocument();
  });

  it('should show nothing when no item has a lot expiring soon', async () => {
    mockSummary(0);

    renderWithIntl(<ExpiryNotice />);

    await new Promise(resolve => setTimeout(resolve, 0));
    expect(screen.queryByText(/expiring within/)).toBeNull();
  });
});
