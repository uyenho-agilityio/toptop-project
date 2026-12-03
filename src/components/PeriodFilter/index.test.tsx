import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { PeriodFilter } from '.';

const url = vi.hoisted(() => ({ search: '', replace: vi.fn() }));

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useSearchParams: () => new URLSearchParams(url.search),
  usePathname: () => '/sales',
  useRouter: () => ({ replace: url.replace, push: vi.fn(), prefetch: vi.fn() }),
}));

beforeEach(() => {
  url.search = '';
  url.replace.mockClear();
});
afterEach(cleanup);

describe('PeriodFilter', () => {
  it('should show the three quick periods and the Custom button', () => {
    renderWithIntl(<PeriodFilter />);

    const group = screen.getByRole('group', { name: 'Period' });
    expect(
      within(group)
        .getAllByRole('button')
        .map(button => button.textContent),
    ).toEqual(['Daily', 'Weekly', 'Monthly', 'Custom']);
  });

  it('should look like a pill with pill segments', () => {
    renderWithIntl(<PeriodFilter />);

    const group = screen.getByRole('group', { name: 'Period' });
    expect(group).toHaveClass('rounded-full');
    for (const button of within(group).getAllByRole('button')) {
      expect(button).toHaveClass('rounded-full');
    }
  });

  it('should press Custom and no quick period while the custom range is in the URL', () => {
    url.search = 'period=custom&from=2026-11-05&to=2026-11-10';
    renderWithIntl(<PeriodFilter />);

    expect(screen.getByRole('button', { name: 'Custom' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Weekly' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('should return to a quick period when a quick period is pressed in Custom', async () => {
    url.search = 'period=custom&from=2026-11-05&to=2026-11-10';
    renderWithIntl(<PeriodFilter />);

    await userEvent.click(screen.getByRole('button', { name: 'Monthly' }));

    expect(String(url.replace.mock.calls[0][0])).toBe('/sales?period=monthly');
  });

  it('should press Weekly when the URL has no period', () => {
    renderWithIntl(<PeriodFilter />);

    expect(screen.getByRole('button', { name: 'Weekly' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Daily' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('should press the period in the URL', () => {
    url.search = 'period=daily';
    renderWithIntl(<PeriodFilter />);

    expect(screen.getByRole('button', { name: 'Daily' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Weekly' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('should put the clicked period in the URL', async () => {
    renderWithIntl(<PeriodFilter />);

    await userEvent.click(screen.getByRole('button', { name: 'Monthly' }));

    expect(url.replace).toHaveBeenCalledTimes(1);
    expect(String(url.replace.mock.calls[0][0])).toBe('/sales?period=monthly');
  });

  it('should show the Vietnamese labels', () => {
    renderWithIntl(<PeriodFilter />, 'vi');

    const group = screen.getByRole('group', { name: 'Kỳ' });
    expect(
      within(group)
        .getAllByRole('button')
        .map(button => button.textContent),
    ).toEqual(['Ngày', 'Tuần', 'Tháng', 'Tùy chỉnh']);
  });
});
