import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import en from '../../i18n/messages/en.json';
import type { AttentionCounts, SalesOverviewSummary } from '@/types';
import { renderWithIntl } from '../__tests__/intl';
import { SalesOverview } from '.';

const summary: SalesOverviewSummary = {
  totalOrders: 3,
  completedOrders: 1,
  cancelledOrders: 1,
  returnedOrders: 1,
  grossSales: 440_000,
  cancelledValue: 200_000,
  returnedValue: 50_000,
  netRevenue: 190_000,
  averageOrderValue: 146_667,
  completionRate: 1 / 3,
  cancellationRate: 1 / 3,
  returnRate: 1 / 3,
  outcomes: {
    buyerCancel: 1,
    sellerCancel: 0,
    failedDelivery: 0,
    returnRefund: 1,
    unclassified: 0,
    buyerCancelRate: 1 / 3,
    sellerCancelRate: 0,
    failedDeliveryRate: 0,
    returnRefundRate: 1 / 3,
  },
};

const noAttention: AttentionCounts = {
  systemCancelled: 0,
  claimable: null,
  dueSoon: null,
  reconciliation: null,
};

const t = en.SalesOverview;

afterEach(cleanup);

describe('SalesOverview', () => {
  it('should show the labels of the metric cards', () => {
    renderWithIntl(<SalesOverview summary={summary} attention={noAttention} />);

    expect(screen.getByText(t.cards.grossSales)).toBeInTheDocument();
    expect(screen.getByText(t.cards.netRevenue)).toBeInTheDocument();
    expect(screen.getByText(t.cards.averageOrderValue)).toBeInTheDocument();
    expect(screen.getByText(t.cards.returnRate)).toBeInTheDocument();
  });

  it('should not make any metric card a link, so a click keeps the period', () => {
    renderWithIntl(<SalesOverview summary={summary} attention={noAttention} />);

    expect(screen.queryByRole('link')).toBeNull();
  });

  it('should hide the attention strip when every count is 0 and no card is unavailable', () => {
    renderWithIntl(
      <SalesOverview
        summary={summary}
        attention={{
          systemCancelled: 0,
          claimable: 0,
          dueSoon: 0,
          reconciliation: 0,
        }}
      />,
    );

    expect(screen.queryByText(t.attention.title)).not.toBeInTheDocument();
  });

  it('should show the attention strip with a count when a card has a count above 0', () => {
    renderWithIntl(
      <SalesOverview
        summary={summary}
        attention={{ ...noAttention, systemCancelled: 2 }}
      />,
    );

    expect(screen.getByText(t.attention.title)).toBeInTheDocument();
    expect(screen.getByText(t.attention.systemCancelled)).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('should show the change line only on cards that have a change', () => {
    renderWithIntl(
      <SalesOverview
        summary={summary}
        attention={noAttention}
        changes={{
          grossSales: {
            kind: 'percent',
            value: 3.4,
            direction: 'up',
            tone: 'good',
          },
          returnRate: {
            kind: 'points',
            value: 5,
            direction: 'up',
            tone: 'bad',
          },
        }}
      />,
    );

    expect(screen.getAllByText(en.MetricCard.vsPrevious)).toHaveLength(2);
  });

  it('should link the system cancelled card to the order list', () => {
    renderWithIntl(
      <SalesOverview
        summary={summary}
        attention={{ ...noAttention, systemCancelled: 2 }}
      />,
    );

    const link = screen.getByRole('link', {
      name: new RegExp(t.attention.systemCancelled),
    });
    expect(link).toHaveAttribute(
      'href',
      expect.stringContaining('status=cancelled'),
    );
  });

  it('should keep the period in the system cancelled link and filter to System cancels', () => {
    renderWithIntl(
      <SalesOverview
        summary={summary}
        attention={{ ...noAttention, systemCancelled: 4 }}
        periodQuery="period=custom&from=2026-11-01&to=2026-11-30"
      />,
    );

    const link = screen.getByRole('link', {
      name: new RegExp(t.attention.systemCancelled),
    });
    expect(link.getAttribute('href')).toContain('from=2026-11-01');
    expect(link.getAttribute('href')).toContain('to=2026-11-30');
    expect(link.getAttribute('href')).toContain('cancelledBy=System');
    expect(link.getAttribute('href')).toContain('status=cancelled');
    expect(link.getAttribute('href')).toContain('view=orders');
  });

  it('should explain the system cancelled card with an info hint', () => {
    renderWithIntl(
      <SalesOverview
        summary={summary}
        attention={{ ...noAttention, systemCancelled: 4 }}
      />,
    );

    expect(
      screen.getByLabelText(t.attention.systemCancelledHint),
    ).toBeInTheDocument();
  });

  it('should not make the system cancelled card a link when its count is 0', () => {
    renderWithIntl(
      <SalesOverview
        summary={summary}
        attention={{ ...noAttention, systemCancelled: 0 }}
      />,
    );

    expect(
      screen.queryByRole('link', {
        name: new RegExp(t.attention.systemCancelled),
      }),
    ).toBeNull();
  });

  it('should colour a card red when its count is above 0', () => {
    renderWithIntl(
      <SalesOverview
        summary={summary}
        attention={{ ...noAttention, systemCancelled: 4 }}
      />,
    );

    const link = screen.getByRole('link', {
      name: new RegExp(t.attention.systemCancelled),
    });
    expect(link.closest('li')).toHaveClass('bg-error-soft');
  });

  it('should show not available yet for a card that needs a later ticket, not 0', () => {
    renderWithIntl(<SalesOverview summary={summary} attention={noAttention} />);

    expect(screen.getByText(t.attention.title)).toBeInTheDocument();
    expect(screen.getAllByText(t.attention.notAvailable)).toHaveLength(3);
  });
});
