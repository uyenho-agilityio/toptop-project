import { cleanup, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ComponentProps, ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { MetricChange } from '@/types';
import en from '../../../i18n/messages/en.json';
import vi from '../../../i18n/messages/vi.json';
import { MetricCard } from '.';

const withIntl = (ui: ReactNode, locale: 'en' | 'vi' = 'en') =>
  render(
    <NextIntlClientProvider
      locale={locale}
      messages={locale === 'en' ? en : vi}
    >
      {ui}
    </NextIntlClientProvider>,
  );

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
  href: '/en/sales',
  isOpen: true,
};

const card = (props: Partial<Props> = {}, locale: 'en' | 'vi' = 'en') =>
  withIntl(<MetricCard {...base} {...props} />, locale);

afterEach(cleanup);

describe('MetricCard', () => {
  it('renders the label, value, sub line, change and explanation', () => {
    card();

    expect(screen.getByText('Net revenue')).toBeInTheDocument();
    expect(screen.getByText('12.3M ₫')).toBeInTheDocument();
    expect(screen.getByText('after cancellations')).toBeInTheDocument();
    expect(screen.getByText('▲ 12.5%')).toBeInTheDocument();
    expect(screen.getByText('vs previous period')).toBeInTheDocument();
    expect(screen.getByText('What the shop really sold.')).toBeInTheDocument();
  });

  it('shows "Not available yet" and no change when the value is missing', () => {
    card({ value: null });

    expect(screen.getByText('Not available yet')).toHaveAttribute(
      'title',
      'Not synced yet',
    );
    expect(screen.queryByText('▲ 12.5%')).not.toBeInTheDocument();
    expect(screen.queryByText('vs previous period')).not.toBeInTheDocument();
    expect(screen.getByText('What the shop really sold.')).toBeInTheDocument();
  });

  it('shows a real 0 as a value, with its change', () => {
    card({ value: 0, format: undefined });

    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.queryByText('Not available yet')).not.toBeInTheDocument();
    expect(screen.getByText('▲ 12.5%')).toBeInTheDocument();
  });

  it('shows no change line when no change is given', () => {
    card({ change: undefined });

    expect(screen.queryByText('vs previous period')).not.toBeInTheDocument();
  });

  it('shows a dash when the engine could not compute the change', () => {
    card({
      change: {
        kind: 'percent',
        value: null,
        direction: 'flat',
        tone: 'neutral',
      },
    });

    expect(screen.getByText('–')).toHaveClass('text-muted-foreground');
    expect(screen.getByText('vs previous period')).toBeInTheDocument();
  });

  it.each([
    ['percent', -0.034, 'down', 'bad', '▼ 3.4%', 'en'],
    ['percent', 0.0004, 'flat', 'neutral', '– 0.0%', 'en'],
    ['amount', -2_500_000, 'down', 'bad', '▼ 2.5M ₫', 'en'],
    ['amount', 2_500_000, 'up', 'good', '▲ 2,5 triệu', 'vi'],
    ['points', 1.25, 'up', 'good', '▲ 1.3 pp', 'en'],
    ['points', -0.8, 'down', 'bad', '▼ 0,8 điểm %', 'vi'],
  ] as const)(
    'writes a %s change of %s (%s, %s) as "%s" in %s',
    (kind, value, direction, tone, text, locale) => {
      card({ change: { kind, value, direction, tone } }, locale);

      expect(screen.getByText(text)).toBeInTheDocument();
    },
  );

  it.each([
    ['good', 'text-success'],
    ['bad', 'text-danger'],
    ['neutral', 'text-muted-foreground'],
  ] as const)('colors a %s change with %s', (tone, toneClass) => {
    card({ change: { ...rise, tone } });

    expect(screen.getByText('▲ 12.5%')).toHaveClass(toneClass);
  });

  it('takes the arrow from the direction and the color from the tone', () => {
    card({
      change: { kind: 'percent', value: -0.1, direction: 'down', tone: 'good' },
    });

    expect(screen.getByText('▼ 10.0%')).toHaveClass('text-success');
  });

  it('shows the warning style on the value only when isWarning is set', () => {
    card({ isWarning: true });
    expect(screen.getByText('12.3M ₫')).toHaveClass('text-danger');
    cleanup();

    card();
    expect(screen.getByText('12.3M ₫')).not.toHaveClass('text-danger');
  });

  it('links the whole card to its module', () => {
    card();

    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '/en/sales');
    expect(link).toHaveTextContent('Net revenue');
    expect(link).toHaveTextContent('What the shop really sold.');
  });

  it('renders nothing when the user cannot open the module', () => {
    const { container } = card({ isOpen: false });

    expect(container).toBeEmptyDOMElement();
  });

  it('merges a className from the caller', () => {
    card({ className: 'col-span-2' });

    expect(screen.getByRole('link')).toHaveClass('col-span-2');
  });

  it('follows the active language', () => {
    card({ value: null, change: undefined }, 'vi');
    expect(screen.getByText('Chưa có dữ liệu')).toBeInTheDocument();
    cleanup();

    card({}, 'vi');
    expect(screen.getByText('▲ 12,5%')).toBeInTheDocument();
    expect(screen.getByText('so với kỳ trước')).toBeInTheDocument();
  });
});
