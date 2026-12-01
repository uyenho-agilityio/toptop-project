import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { CustomRangePicker } from '.';

const url = vi.hoisted(() => ({ search: '', replace: vi.fn() }));

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useSearchParams: () => new URLSearchParams(url.search),
  usePathname: () => '/sales',
  useRouter: () => ({ replace: url.replace, push: vi.fn(), prefetch: vi.fn() }),
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  // 10:00 on Nov 23, 2026 in Vietnam.
  vi.setSystemTime(new Date('2026-11-23T03:00:00Z'));
  url.search = '';
  url.replace.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const openPicker = async () => {
  renderWithIntl(<CustomRangePicker />);
  await userEvent.click(screen.getByRole('button', { name: 'Custom' }));
  return screen.getByRole('dialog', { name: 'Pick a date range' });
};

describe('CustomRangePicker', () => {
  it('should show a Custom button that is not pressed on a quick period', () => {
    renderWithIntl(<CustomRangePicker />);

    expect(screen.getByRole('button', { name: 'Custom' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(
      screen.queryByRole('dialog', { name: 'Pick a date range' }),
    ).not.toBeInTheDocument();
  });

  it('should press Custom when the URL has the custom period', () => {
    url.search = 'period=custom&from=2026-11-05&to=2026-11-10';
    renderWithIntl(<CustomRangePicker />);

    expect(screen.getByRole('button', { name: 'Custom' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('should open the calendar popup on the month of the current range', async () => {
    const dialog = await openPicker();

    expect(within(dialog).getByText('Nov 2026')).toBeInTheDocument();
  });

  it('should keep OK disabled until a start date is picked', async () => {
    const dialog = await openPicker();

    expect(within(dialog).getByRole('button', { name: 'OK' })).toBeDisabled();

    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Nov 5, 2026' }),
    );

    expect(within(dialog).getByRole('button', { name: 'OK' })).toBeEnabled();
  });

  it('should apply a start and an end date in the URL', async () => {
    const dialog = await openPicker();

    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Nov 5, 2026' }),
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Nov 10, 2026' }),
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'OK' }));

    expect(url.replace).toHaveBeenCalledTimes(1);
    expect(String(url.replace.mock.calls[0][0])).toBe(
      '/sales?period=custom&from=2026-11-05&to=2026-11-10',
    );
    expect(
      screen.queryByRole('dialog', { name: 'Pick a date range' }),
    ).not.toBeInTheDocument();
  });

  it('should swap the dates when the end is picked before the start', async () => {
    const dialog = await openPicker();

    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Nov 10, 2026' }),
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Nov 5, 2026' }),
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'OK' }));

    expect(String(url.replace.mock.calls[0][0])).toBe(
      '/sales?period=custom&from=2026-11-05&to=2026-11-10',
    );
  });

  it('should apply a one-day range when only the start is picked', async () => {
    const dialog = await openPicker();

    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Nov 5, 2026' }),
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'OK' }));

    expect(String(url.replace.mock.calls[0][0])).toBe(
      '/sales?period=custom&from=2026-11-05&to=2026-11-05',
    );
  });

  it('should show the custom range pre-selected when reopened', async () => {
    url.search = 'period=custom&from=2026-11-05&to=2026-11-10';

    const dialog = await openPicker();

    expect(
      within(dialog).getByRole('button', { name: 'Nov 5, 2026' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(within(dialog).getByRole('button', { name: 'OK' })).toBeEnabled();
  });

  it('should not allow a future day', async () => {
    const dialog = await openPicker();

    expect(
      within(dialog).getByRole('button', { name: 'Nov 24, 2026' }),
    ).toBeDisabled();
  });

  it('should close the popup on Escape without applying', async () => {
    await openPicker();

    await userEvent.keyboard('{Escape}');

    expect(
      screen.queryByRole('dialog', { name: 'Pick a date range' }),
    ).not.toBeInTheDocument();
    expect(url.replace).not.toHaveBeenCalled();
  });

  it('should show the Vietnamese labels', async () => {
    renderWithIntl(<CustomRangePicker />, 'vi');

    await userEvent.click(screen.getByRole('button', { name: 'Tùy chỉnh' }));

    expect(
      screen.getByRole('dialog', { name: 'Chọn khoảng ngày' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'OK' })).toBeDisabled();
  });
});
