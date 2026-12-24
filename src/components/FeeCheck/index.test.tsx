import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup } from '@testing-library/react';
import type { FeeCheckPage } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { FeeCheck } from '.';

// The fee check list (T-144). Flagged orders with the check, and an empty state. Fake data only.

afterEach(() => {
  cleanup();
});

const emptyPage: FeeCheckPage = {
  from: '2026-11-10',
  to: '2026-11-16',
  rows: [],
  total: 0,
};

describe('FeeCheck', () => {
  it('should show the empty state when no order is flagged in the period', () => {
    renderWithIntl(<FeeCheck page={emptyPage} />);

    expect(
      screen.getByText('No flagged orders in this period.'),
    ).toBeInTheDocument();
  });

  it('should list a flagged shipping order with its order ID and check', () => {
    renderWithIntl(
      <FeeCheck
        page={{
          ...emptyPage,
          total: 1,
          rows: [
            {
              platformOrderId: 'ORD-SHIP-1',
              platform: 'tiktok_shop',
              check: 'shipping',
              expected: 20000,
              actual: 32000,
              difference: 12000,
              topLine: 'shipping',
            },
          ],
        }}
      />,
    );

    const row = screen.getByRole('row', { name: /ORD-SHIP-1/ });
    expect(
      within(row).getByText('Shipping', { selector: 'td:nth-child(2)' }),
    ).toBeInTheDocument();
  });
});
