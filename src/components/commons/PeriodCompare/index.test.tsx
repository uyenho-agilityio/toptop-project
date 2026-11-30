import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { PeriodCompare } from '.';

const url = vi.hoisted(() => ({ search: '' }));

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useSearchParams: () => new URLSearchParams(url.search),
  usePathname: () => '/en/sales',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  // 10:00 on Nov 23, 2026 in Vietnam.
  vi.setSystemTime(new Date('2026-11-23T03:00:00Z'));
  url.search = '';
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('PeriodCompare', () => {
  it('should name the current week and the week it is compared with', () => {
    renderWithIntl(<PeriodCompare />);

    expect(
      screen.getByText(
        'Nov 17, 2026 – Nov 23, 2026 vs Nov 10, 2026 – Nov 16, 2026',
      ),
    ).toBeInTheDocument();
  });

  it('should write one date per side for Daily in Vietnamese', () => {
    url.search = 'period=daily';
    renderWithIntl(<PeriodCompare />, 'vi');

    expect(
      screen.getByText('23/11/2026 so với 22/11/2026'),
    ).toBeInTheDocument();
  });
});
