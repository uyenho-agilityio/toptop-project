import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { PeriodCompare } from '.';

const url = vi.hoisted(() => ({ search: '' }));

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useSearchParams: () => new URLSearchParams(url.search),
  usePathname: () => '/sales',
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

  it('should name the dates of a custom range and the range before it', () => {
    url.search = 'period=custom&from=2026-11-05&to=2026-11-10';
    renderWithIntl(<PeriodCompare />);

    expect(
      screen.getByText(
        'Nov 5, 2026 – Nov 10, 2026 vs Oct 30, 2026 – Nov 4, 2026',
      ),
    ).toBeInTheDocument();
  });

  it('should name the months for Monthly', () => {
    url.search = 'period=monthly';
    renderWithIntl(<PeriodCompare />);

    expect(screen.getByText('Nov 2026 vs Oct 2026')).toBeInTheDocument();
  });

  it('should name the months for Monthly in Vietnamese on the 1st', () => {
    vi.setSystemTime(new Date('2026-12-01T03:00:00Z'));
    url.search = 'period=monthly';
    renderWithIntl(<PeriodCompare />, 'vi');

    expect(screen.getByText('12/2026 so với 11/2026')).toBeInTheDocument();
  });

  it('should name the month before at the end of a long month', () => {
    // Mar 1 to 31, 2027 compares with Feb 1 to 28.
    vi.setSystemTime(new Date('2027-03-31T03:00:00Z'));
    url.search = 'period=monthly';
    renderWithIntl(<PeriodCompare />);

    expect(screen.getByText('Mar 2027 vs Feb 2027')).toBeInTheDocument();
  });
});
