import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ShoppingCart } from 'lucide-react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { MetricChange } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { MetricCard } from '.';

type Props = ComponentProps<typeof MetricCard<number>>;

const rise: MetricChange = {
  kind: 'percent',
  value: 0.125,
  direction: 'up',
  tone: 'good',
};

const base: Props = {
  label: 'Net revenue',
  value: 12_300_000,
  missingReason: 'notSynced',
  format: (value: number) => `${value / 1e6}M ₫`,
  sub: 'after cancellations',
  change: rise,
  explanation: 'What the shop really sold.',
  href: '/sales',
  isOpen: true,
};

const card = (props: Partial<Props> = {}, locale: 'en' | 'vi' = 'en') =>
  renderWithIntl(<MetricCard {...base} {...props} />, locale);

afterEach(cleanup);

describe('MetricCard', () => {
  it('should render the label, value, sub line, change and explanation', () => {
    card();

    expect(screen.getByText('Net revenue')).toBeInTheDocument();
    expect(screen.getByText('12.3M ₫')).toBeInTheDocument();
    expect(screen.getByText('after cancellations')).toBeInTheDocument();
    expect(screen.getByText('▲ 12.5%')).toBeInTheDocument();
    expect(screen.getByText('vs previous period')).toBeInTheDocument();
    expect(screen.getByText('What the shop really sold.')).toBeInTheDocument();
  });

  it('should show "Not available yet" and no change when the value is missing', () => {
    card({ value: null });

    expect(screen.getByText('Not available yet')).toHaveAttribute(
      'title',
      'Not synced yet',
    );
    expect(screen.queryByText('▲ 12.5%')).not.toBeInTheDocument();
    expect(screen.queryByText('vs previous period')).not.toBeInTheDocument();
    expect(screen.getByText('What the shop really sold.')).toBeInTheDocument();
  });

  it('should hide the details until the About button is pressed, then show them', async () => {
    const user = userEvent.setup();
    card({ details: 'Platform fee = total fee minus the withheld taxes.' });

    expect(
      screen.queryByText('Platform fee = total fee minus the withheld taxes.'),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'About Net revenue' }));

    expect(
      screen.getByText('Platform fee = total fee minus the withheld taxes.'),
    ).toBeInTheDocument();
  });

  it('should show no About button when the card has no details', () => {
    card();

    expect(
      screen.queryByRole('button', { name: 'About Net revenue' }),
    ).not.toBeInTheDocument();
  });

  it('should show a real 0 as a value, with its change', () => {
    card({ value: 0, format: undefined });

    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.queryByText('Not available yet')).not.toBeInTheDocument();
    expect(screen.getByText('▲ 12.5%')).toBeInTheDocument();
  });

  it('should show no change line when no change is given', () => {
    card({ change: undefined });

    expect(screen.queryByText('vs previous period')).not.toBeInTheDocument();
  });

  it('should show a dash when the engine could not compute the change', () => {
    card({
      change: {
        kind: 'percent',
        value: null,
        direction: 'flat',
        tone: 'neutral',
      },
    });

    expect(screen.getByText('–')).toHaveClass('text-secondary-text');
    expect(screen.getByText('vs previous period')).toBeInTheDocument();
  });

  it.each([
    ['percent', -0.034, 'down', 'bad', '▼ 3.4%', 'en'],
    ['percent', 0.0004, 'flat', 'neutral', '0.0%', 'en'],
    ['points', 0, 'flat', 'neutral', '0,0 %', 'vi'],
    ['amount', -2_500_000, 'down', 'bad', '▼ 2.5M ₫', 'en'],
    ['amount', 2_500_000, 'up', 'good', '▲ 2,5 triệu', 'vi'],
    ['points', 1.25, 'up', 'good', '▲ 1.3%', 'en'],
    ['points', -0.8, 'down', 'bad', '▼ 0,8 %', 'vi'],
  ] as const)(
    'should write a %s change of %s (%s, %s) as "%s" in %s',
    (kind, value, direction, tone, text, locale) => {
      card({ change: { kind, value, direction, tone } }, locale);

      expect(screen.getByText(text)).toBeInTheDocument();
    },
  );

  it('should render a plain card with no link when it has no href', () => {
    card({ href: undefined });

    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('Net revenue')).toBeInTheDocument();
  });

  it.each([
    ['good', 'text-success-text'],
    ['bad', 'text-error-text'],
    ['neutral', 'text-secondary-text'],
  ] as const)('should color a %s change with %s', (tone, toneClass) => {
    card({ change: { ...rise, tone } });

    expect(screen.getByText('▲ 12.5%')).toHaveClass(toneClass);
  });

  it('should show the change as a pill', () => {
    card();

    expect(screen.getByText('▲ 12.5%')).toHaveClass('rounded-full');
  });

  it('should show the icon in a tinted chip when one is given', () => {
    const { container } = card({ icon: ShoppingCart });

    const chip = container.querySelector('svg')?.parentElement;
    expect(chip).toHaveClass('bg-primary-soft', 'text-primary-text');
    expect(chip).toHaveAttribute('aria-hidden', 'true');
  });

  it('should show no icon chip when no icon is given', () => {
    const { container } = card();

    expect(container.querySelector('svg')).toBeNull();
  });

  it('should take the arrow from the direction and the color from the tone', () => {
    card({
      change: { kind: 'percent', value: -0.1, direction: 'down', tone: 'good' },
    });

    expect(screen.getByText('▼ 10.0%')).toHaveClass('text-success-text');
  });

  it('should show the warning style on the value only when isWarning is set', () => {
    card({ isWarning: true });
    expect(screen.getByText('12.3M ₫')).toHaveClass('text-error-text');
    cleanup();

    card();
    expect(screen.getByText('12.3M ₫')).not.toHaveClass('text-error-text');
  });

  it('should link the whole card to its module page', () => {
    card();

    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '/sales');
    expect(link).toHaveTextContent('Net revenue');
    expect(link).toHaveTextContent('What the shop really sold.');
  });

  it('should write a loss on profit as an amount of money, not a percentage (T-29)', () => {
    card({
      label: 'Profit',
      value: -2_000_000,
      isWarning: true,
      change: {
        kind: 'amount',
        value: -1_000_000,
        direction: 'down',
        tone: 'bad',
      },
    });

    expect(screen.getByText('▼ 1.0M ₫')).toHaveClass('text-error-text');
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
  });

  it('should show a no-access note and no link when the user cannot open the module', () => {
    card({
      isOpen: false,
      value: null,
      missingReason: 'noAccess',
      change: undefined,
    });

    expect(screen.getByText('Net revenue')).toBeInTheDocument();
    expect(screen.getByText('No access to this module')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('should keep the card a link when the user can open the module', () => {
    card();

    expect(screen.getByRole('link')).toHaveAttribute('href', '/sales');
  });

  it('should merge a className from the caller', () => {
    card({ className: 'col-span-2' });

    expect(screen.getByRole('link')).toHaveClass('col-span-2');
  });

  it('should follow the active language', () => {
    card({ value: null, change: undefined }, 'vi');
    expect(screen.getByText('Chưa có dữ liệu')).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/sales');
    cleanup();

    card({}, 'vi');
    expect(screen.getByText('▲ 12,5%')).toBeInTheDocument();
    expect(screen.getByText('so với kỳ trước')).toBeInTheDocument();
  });
});
