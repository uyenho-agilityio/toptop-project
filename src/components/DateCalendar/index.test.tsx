import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { DateCalendar } from '.';

type CalendarProps = Partial<Parameters<typeof DateCalendar>[0]>;

const renderCalendar = (props: CalendarProps = {}, locale?: 'en' | 'vi') => {
  const handlers = { onMonthChange: vi.fn(), onPick: vi.fn() };
  renderWithIntl(
    <DateCalendar
      month="2026-11"
      today="2026-11-23"
      from={null}
      to={null}
      {...handlers}
      {...props}
    />,
    locale,
  );
  return handlers;
};

afterEach(cleanup);

describe('DateCalendar', () => {
  it('should show the month and its days', () => {
    renderCalendar();

    expect(screen.getByText('Nov 2026')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Nov 1, 2026' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Nov 30, 2026' }),
    ).toBeInTheDocument();
  });

  it('should disable the days after today', () => {
    renderCalendar();

    expect(screen.getByRole('button', { name: 'Nov 23, 2026' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Nov 24, 2026' })).toBeDisabled();
  });

  it('should pick the day that is clicked', async () => {
    const { onPick } = renderCalendar();

    await userEvent.click(screen.getByRole('button', { name: 'Nov 5, 2026' }));

    expect(onPick).toHaveBeenCalledWith('2026-11-05');
  });

  it('should press the start and end days of the range', () => {
    renderCalendar({ from: '2026-11-05', to: '2026-11-10' });

    expect(screen.getByRole('button', { name: 'Nov 5, 2026' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      screen.getByRole('button', { name: 'Nov 10, 2026' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Nov 7, 2026' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('should fill the range ends with primary and tint the days between', () => {
    renderCalendar({ from: '2026-11-05', to: '2026-11-10' });

    expect(screen.getByRole('button', { name: 'Nov 5, 2026' })).toHaveClass(
      'bg-primary',
      'text-primary-foreground',
    );
    expect(screen.getByRole('button', { name: 'Nov 7, 2026' })).toHaveClass(
      'bg-primary-soft',
      'text-primary-text',
    );
    expect(
      screen.getByRole('button', { name: 'Nov 12, 2026' }),
    ).not.toHaveClass('bg-primary-soft');
  });

  it('should go to the previous month', async () => {
    const { onMonthChange } = renderCalendar();

    await userEvent.click(
      screen.getByRole('button', { name: 'Previous month' }),
    );

    expect(onMonthChange).toHaveBeenCalledWith('2026-10');
  });

  it('should not go past the month of today', () => {
    renderCalendar();

    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
  });

  it('should go to the next month when it is before today', async () => {
    const { onMonthChange } = renderCalendar({ month: '2026-10' });

    await userEvent.click(screen.getByRole('button', { name: 'Next month' }));

    expect(onMonthChange).toHaveBeenCalledWith('2026-11');
  });

  it('should show Vietnamese weekday names and month', () => {
    renderCalendar({}, 'vi');

    expect(screen.getByText('11/2026')).toBeInTheDocument();
    expect(screen.getByText('T2')).toBeInTheDocument();
    expect(screen.getByText('CN')).toBeInTheDocument();
  });
});
