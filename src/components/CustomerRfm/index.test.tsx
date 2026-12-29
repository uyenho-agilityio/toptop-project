import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import en from '../../i18n/messages/en.json';
import type { ClvEstimate, RfmPlatformSummary } from '@/utils';
import { renderWithIntl } from '../__tests__/intl';
import { CustomerRfm } from '.';

// Expected values are the hand-worked TikTok Shop sample of T-151 (5 buyers, net revenue 1,500,000):
// Champions 2 buyers at 60.0%, Regular 2 at 33.3%, Lost 1 at 6.7%.
// CLV 218,456 VND from average order 100,000, 7.3 orders per buyer per year, 0.30 years of
// lifetime and 149 keyed days.

const emptySegments = {
  champions: { buyers: 0, revenueShare: 0 },
  loyal: { buyers: 0, revenueShare: 0 },
  atRisk: { buyers: 0, revenueShare: 0 },
  lost: { buyers: 0, revenueShare: 0 },
  regular: { buyers: 0, revenueShare: 0 },
};

const tiktok: RfmPlatformSummary = {
  platform: 'tiktok_shop',
  buyers: 5,
  littleData: true,
  segments: {
    ...emptySegments,
    champions: { buyers: 2, revenueShare: 0.6 },
    regular: { buyers: 2, revenueShare: 1 / 3 },
    lost: { buyers: 1, revenueShare: 1 / 15 },
  },
};

const available: ClvEstimate = {
  available: true,
  value: 218456.3758,
  inputs: {
    averageOrderValue: 100_000,
    buyers: 5,
    ordersPerBuyerPerYear: (3 * 365) / 149,
    lifetimeYears: 108.5 / 365,
    keyedDays: 149,
  },
};

const t = en.CustomerRfm;

afterEach(cleanup);

describe('CustomerRfm', () => {
  it('should show the buyers and the share of net revenue of each segment', () => {
    renderWithIntl(
      <CustomerRfm
        rfm={[tiktok]}
        clv={[{ platform: 'tiktok_shop', estimate: available }]}
      />,
    );

    const champions = screen.getByRole('row', {
      name: new RegExp(t.segment.champions),
    });
    expect(within(champions).getByText('2')).toBeInTheDocument();
    expect(within(champions).getByText('60.0%')).toBeInTheDocument();
    const lost = screen.getByRole('row', { name: new RegExp(t.segment.lost) });
    expect(within(lost).getByText('6.7%')).toBeInTheDocument();
  });

  it('should show each segment with its rule-based suggestion', () => {
    renderWithIntl(<CustomerRfm rfm={[tiktok]} clv={[]} />);

    const segments = [
      'champions',
      'loyal',
      'atRisk',
      'lost',
      'regular',
    ] as const;
    segments.forEach(segment => {
      const row = screen.getByRole('row', {
        name: new RegExp(t.segment[segment]),
      });
      expect(within(row).getByText(t.advice[segment])).toBeInTheDocument();
    });
  });

  it('should show the buyer count as a CLV input', () => {
    renderWithIntl(
      <CustomerRfm
        rfm={[tiktok]}
        clv={[{ platform: 'tiktok_shop', estimate: available }]}
      />,
    );

    expect(screen.getAllByText(t.clv.buyers).length).toBeGreaterThan(1);
    expect(screen.getByText('5')).toBeInTheDocument();
  });

  it('should say no buyer has two valid orders yet when the lifetime is missing', () => {
    const noRepeat: ClvEstimate = {
      available: false,
      reason: 'no-repeat-buyers',
      keyedDays: 171,
    };
    renderWithIntl(
      <CustomerRfm
        rfm={[tiktok]}
        clv={[{ platform: 'tiktok_shop', estimate: noRepeat }]}
      />,
    );

    expect(screen.getByText(t.clv.noRepeat)).toBeInTheDocument();
  });

  it('should mark a platform with fewer than 20 buyers as little data', () => {
    renderWithIntl(<CustomerRfm rfm={[tiktok]} clv={[]} />);

    expect(screen.getByText(t.littleData)).toBeInTheDocument();
  });

  it('should show the CLV with its inputs and the word estimate', () => {
    renderWithIntl(
      <CustomerRfm
        rfm={[tiktok]}
        clv={[{ platform: 'tiktok_shop', estimate: available }]}
      />,
    );

    expect(screen.getByText(t.clv.estimate)).toBeInTheDocument();
    expect(screen.getByText('218,456 ₫')).toBeInTheDocument();
    expect(screen.getByText('100,000 ₫')).toBeInTheDocument();
    expect(screen.getByText('7.3')).toBeInTheDocument();
    expect(screen.getByText('0.30')).toBeInTheDocument();
    expect(screen.getByText('149')).toBeInTheDocument();
  });

  it('should show not available yet with the reason when the keyed span is under 90 days', () => {
    const short: ClvEstimate = {
      available: false,
      reason: 'short-history',
      keyedDays: 29,
    };
    renderWithIntl(
      <CustomerRfm
        rfm={[tiktok]}
        clv={[{ platform: 'tiktok_shop', estimate: short }]}
      />,
    );

    expect(screen.getByText(t.clv.notYet)).toBeInTheDocument();
    expect(
      screen.getByText(
        t.clv.shortHistory.replace('{min}', '90').replace('{days}', '29'),
      ),
    ).toBeInTheDocument();
  });

  it('should show an empty state when there are no buyers', () => {
    renderWithIntl(<CustomerRfm rfm={[]} clv={[]} />);

    expect(screen.getByText(t.emptyState)).toBeInTheDocument();
  });
});
