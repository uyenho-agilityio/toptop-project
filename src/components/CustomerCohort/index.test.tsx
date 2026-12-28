import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import en from '../../i18n/messages/en.json';
import type { CohortRow, CohortSummary } from '@/utils';
import { renderWithIntl } from '../__tests__/intl';
import { CustomerCohort } from '.';

// Expected values are the hand-worked January TikTok Shop cohort of the T-150 sample
// (4 buyers: rates 50%, 75%, 75% at 30, 60 and 90 days) and a May cohort with no closed 60-day window.

const january: CohortRow = {
  month: '2026-01',
  buyers: 4,
  littleData: true,
  windows: {
    30: { eligible: 4, repeated: 2, rate: 0.5 },
    60: { eligible: 4, repeated: 3, rate: 0.75 },
    90: { eligible: 4, repeated: 3, rate: 0.75 },
  },
};

const may: CohortRow = {
  month: '2026-05',
  buyers: 1,
  littleData: true,
  windows: {
    30: { eligible: 1, repeated: 0, rate: 0 },
    60: { eligible: 0, repeated: 0, rate: null },
    90: { eligible: 0, repeated: 0, rate: null },
  },
};

const summary: CohortSummary = {
  byPlatform: { tiktok_shop: [january, may] },
  byProduct: {
    tiktok_shop: { 'SKU-1': [{ ...january, buyers: 2, littleData: true }] },
  },
};

const t = en.CustomerCohort;

afterEach(cleanup);

describe('CustomerCohort', () => {
  it('should show the repeat rate of each window for a platform cohort', () => {
    renderWithIntl(<CustomerCohort summary={summary} keysFrom="2025-12" />);

    const row = screen.getAllByRole('row', { name: /Jan 2026/ })[0];
    expect(within(row).getByText('50.0%')).toBeInTheDocument();
    expect(within(row).getAllByText('75.0%')).toHaveLength(2);
  });

  it('should mark a cohort with fewer than 20 buyers as little data', () => {
    renderWithIntl(<CustomerCohort summary={summary} keysFrom="2025-12" />);

    const row = screen.getAllByRole('row', { name: /Jan 2026/ })[0];
    expect(within(row).getAllByText(t.littleData).length).toBeGreaterThan(0);
  });

  it('should show not available yet for a window with no closed buyers', () => {
    renderWithIntl(<CustomerCohort summary={summary} keysFrom="2025-12" />);

    const row = screen.getAllByRole('row', { name: /May 2026/ })[0];
    expect(within(row).getAllByText(t.notYet)).toHaveLength(2);
  });

  it('should show the cohort month as m/yyyy in Vietnamese', () => {
    const november: CohortRow = { ...january, month: '2026-11' };
    const novemberSummary: CohortSummary = {
      byPlatform: { tiktok_shop: [november] },
      byProduct: {},
    };
    renderWithIntl(
      <CustomerCohort summary={novemberSummary} keysFrom="2026-11" />,
      'vi',
    );

    expect(screen.getByRole('cell', { name: '11/2026' })).toBeInTheDocument();
    expect(screen.getByText(/Mã khách có từ 11\/2026\./)).toBeInTheDocument();
  });

  it('should say from which month the buyer keys exist', () => {
    renderWithIntl(<CustomerCohort summary={summary} keysFrom="2025-12" />);

    expect(
      screen.getByText(t.keysFrom.replace('{month}', 'Dec 2025')),
    ).toBeInTheDocument();
  });

  it('should show an empty state under the title when there are no cohort rows', () => {
    const emptySummary: CohortSummary = { byPlatform: {}, byProduct: {} };
    renderWithIntl(<CustomerCohort summary={emptySummary} keysFrom={null} />);

    expect(screen.getByText(t.title)).toBeInTheDocument();
    expect(screen.getByText(t.emptyState)).toBeInTheDocument();
  });

  it('should show the split by first product bought', () => {
    renderWithIntl(<CustomerCohort summary={summary} keysFrom="2025-12" />);

    expect(screen.getByText(t.productTitle)).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'SKU-1' })).toBeInTheDocument();
  });
});
