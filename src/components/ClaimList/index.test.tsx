import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { claimListSearchSchema } from '@/schemas';
import type { ClaimListPage, ClaimRow } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { ClaimList } from '.';

// The claim list (T-143). Counts and countdowns, the tabs, the copy message with three checks
// (copy only, nothing sent), and the Admin's claimed mark. Fake data only.

const { markClaimMock } = vi.hoisted(() => ({ markClaimMock: vi.fn() }));

vi.mock('@/services', async importOriginal => ({
  ...(await importOriginal<typeof import('@/services')>()),
  markClaim: markClaimMock,
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(''),
}));

vi.mock('@/i18n', async () => {
  const React = await import('react');
  return {
    Link: ({
      href,
      children,
      ...rest
    }: {
      href: string;
      children: React.ReactNode;
    }) => React.createElement('a', { href, ...rest }, children),
    useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
    usePathname: () => '/sales/claims',
  };
});

afterEach(() => {
  cleanup();
  markClaimMock.mockReset();
});

const failedRow: ClaimRow = {
  orderId: 'order-1',
  platformOrderId: 'FAKE-CLM-1',
  platform: 'tiktok_shop',
  shopName: 'Shop mẫu',
  kind: 'failed_delivery',
  paymentMethod: 'cod',
  value: 350000,
  reason: 'package delivery failed',
  startAt: '2026-12-19T11:00:00.000Z',
  deadline: '2026-12-20T11:00:00.000Z',
  hoursLeft: 18,
  overdue: false,
  estimate: true,
  claimed: false,
  claimedAt: null,
  netShippingLoss: null,
  sku: 'FAKE-SKU-1',
  startFromOrderTime: false,
};

const overdueRow: ClaimRow = {
  ...failedRow,
  orderId: 'order-2',
  platformOrderId: 'FAKE-CLM-2',
  kind: 'return_refund',
  paymentMethod: 'prepaid',
  reason: null,
  hoursLeft: -24,
  overdue: true,
};

const pageOf = (rows: ClaimRow[]): ClaimListPage => ({
  rows,
  total: rows.length,
  page: 1,
  pageSize: 20,
  counts: { needs_action: 1, claimable: 2, claimed: 0 },
});

const query = claimListSearchSchema.parse({});

const renderList = (rows: ClaimRow[], canEdit = false) =>
  renderWithIntl(
    <ClaimList
      page={pageOf(rows)}
      query={query}
      windows={{ tiktok_shop: 24, shopee: 24 }}
      canEdit={canEdit}
    />,
  );

describe('ClaimList', () => {
  it('should show the three tabs with their counts', () => {
    renderList([failedRow, overdueRow]);

    expect(
      screen.getByRole('link', { name: /Needs your action/ }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: /Claimable/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Claimed/ })).toBeTruthy();
  });

  it('should show the time left, and an overdue order as overdue', () => {
    renderList([failedRow, overdueRow]);

    expect(screen.getByText('18 h left')).toBeTruthy();
    expect(screen.getByText('Overdue by 24 h')).toBeTruthy();
  });

  it('should show the net shipping loss of a failed COD delivery as not available yet', () => {
    renderList([failedRow]);

    expect(screen.getByText('Not available yet')).toBeTruthy();
  });

  it('should keep Copy message disabled until all three checks are ticked, then copy only', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderList([failedRow]);

    await user.click(screen.getByRole('button', { name: 'Copy message' }));
    const copy = screen.getByRole('button', {
      name: 'Copy',
    }) as HTMLButtonElement;
    expect(copy.disabled).toBe(true);

    for (const box of screen.getAllByRole('checkbox')) await user.click(box);
    expect(copy.disabled).toBe(false);

    await user.click(copy);
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining('FAKE-CLM-1'),
    );
    expect(writeText.mock.calls[0][0]).not.toMatch(/buyer|khách/i);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('should show the claimed mark to the Admin only', () => {
    renderList([failedRow], false);
    expect(screen.queryByRole('button', { name: 'Mark claimed' })).toBeNull();

    cleanup();
    renderList([failedRow], true);
    expect(screen.getByRole('button', { name: 'Mark claimed' })).toBeTruthy();
  });

  it('should write the claim message in Vietnamese whatever the screen language', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    renderList([failedRow]);

    await user.click(screen.getByRole('button', { name: 'Copy message' }));
    for (const box of screen.getAllByRole('checkbox')) await user.click(box);
    await user.click(screen.getByRole('button', { name: 'Copy' }));

    expect(writeText.mock.calls[0][0]).toContain('Mã đơn: FAKE-CLM-1');
    expect(writeText.mock.calls[0][0]).toContain(
      'Lý do: package delivery failed',
    );
  });

  it('should leave the date out of the message when the start is the order time', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    renderList([{ ...failedRow, startFromOrderTime: true }]);

    await user.click(screen.getByRole('button', { name: 'Copy message' }));
    for (const box of screen.getAllByRole('checkbox')) await user.click(box);
    await user.click(screen.getByRole('button', { name: 'Copy' }));

    expect(writeText.mock.calls[0][0]).not.toContain('Ngày:');
  });

  it('should show the SKU and the window start of each order', () => {
    renderList([failedRow]);

    expect(screen.getByText('FAKE-SKU-1')).toBeTruthy();
    expect(screen.getByText(/Start/)).toBeTruthy();
  });

  it('should offer the platform and period filters in the URL', () => {
    renderList([failedRow]);

    expect(screen.getByRole('link', { name: 'TikTok Shop' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Shopee' })).toBeTruthy();
    expect(document.querySelector('input[name="from"]')).not.toBeNull();
    expect(document.querySelector('input[name="to"]')).not.toBeNull();
  });

  it('should show the copy panel above the table, where the Admin can see it', async () => {
    const user = userEvent.setup();
    renderList([failedRow]);

    await user.click(screen.getByRole('button', { name: 'Copy message' }));

    const heading = screen.getByText('Claim message');
    const table = document.querySelector('table')!;
    expect(
      heading.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});
