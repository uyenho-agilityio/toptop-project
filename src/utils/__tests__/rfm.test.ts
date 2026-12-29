import { describe, expect, it } from 'vitest';
import { RFM_MIN_BUYERS } from '@/constants';
import type { RfmThresholds } from '@/types';
import {
  scoreQuintiles,
  segmentFor,
  summarizeRfm,
  type RfmBuyer,
} from '../rfm';

// Expected values are worked out by hand (T-151, spec m4-customers Q-CUS-5, design rounds 1 to 3).
// Scores run 1 to 5 by quintile within the platform. Equal values take the lowest score of their
// group. Recency: fewer days is better. Frequency: more orders is better.

const DEFAULTS: RfmThresholds = {
  championRecency: 4,
  championFrequency: 4,
  loyalFrequency: 4,
  atRiskRecency: 2,
  atRiskFrequency: 3,
  lostRecency: 1,
  lostFrequency: 2,
};

const buyer = (
  buyerKey: string,
  platform: string,
  recencyDays: number,
  frequency: number,
  monetary: number,
): RfmBuyer => ({ buyerKey, platform, recencyDays, frequency, monetary });

describe('scoreQuintiles', () => {
  it('should give five distinct values the scores 1 to 5 when higher is better', () => {
    expect(scoreQuintiles([1, 2, 3, 4, 5], true)).toEqual([1, 2, 3, 4, 5]);
  });

  it('should give the fewest days the highest score', () => {
    expect(scoreQuintiles([80, 40, 20, 10, 5], false)).toEqual([1, 2, 3, 4, 5]);
  });

  it('should give tied values the lowest score of their group', () => {
    expect(scoreQuintiles([1, 1, 2, 3, 3], true)).toEqual([1, 1, 3, 4, 4]);
  });

  it('should give one-order buyers the lowest frequency score when most buyers share one order', () => {
    // Ten buyers with one order and one with two: the ten get 1, the two-order buyer gets 5.
    const values = [...Array(10).fill(1), 2];
    expect(scoreQuintiles(values, true)).toEqual([...Array(10).fill(1), 5]);
  });

  it('should score a single buyer on the same rule', () => {
    expect(scoreQuintiles([10], true)).toEqual([1]);
  });

  it('should return no scores for no buyers', () => {
    expect(scoreQuintiles([], true)).toEqual([]);
  });
});

describe('segmentFor', () => {
  it('should put a buyer with high recency and high frequency in Champions', () => {
    expect(segmentFor({ recency: 5, frequency: 5 }, DEFAULTS)).toBe(
      'champions',
    );
    expect(segmentFor({ recency: 4, frequency: 4 }, DEFAULTS)).toBe(
      'champions',
    );
  });

  it('should put a frequent buyer with low recency in Loyal, before At risk is checked', () => {
    expect(segmentFor({ recency: 1, frequency: 5 }, DEFAULTS)).toBe('loyal');
  });

  it('should put a buyer who has not ordered lately but has ordered often in At risk', () => {
    expect(segmentFor({ recency: 2, frequency: 3 }, DEFAULTS)).toBe('atRisk');
    expect(segmentFor({ recency: 1, frequency: 3 }, DEFAULTS)).toBe('atRisk');
  });

  it('should put a buyer with the lowest recency and few orders in Lost', () => {
    expect(segmentFor({ recency: 1, frequency: 2 }, DEFAULTS)).toBe('lost');
  });

  it('should put every other buyer in Regular', () => {
    expect(segmentFor({ recency: 3, frequency: 3 }, DEFAULTS)).toBe('regular');
    expect(segmentFor({ recency: 2, frequency: 2 }, DEFAULTS)).toBe('regular');
    expect(segmentFor({ recency: 4, frequency: 3 }, DEFAULTS)).toBe('regular');
  });

  it('should read the cut-offs it is given, not fixed numbers', () => {
    const stricter = { ...DEFAULTS, championRecency: 5 };
    expect(segmentFor({ recency: 4, frequency: 4 }, stricter)).toBe('loyal');
  });
});

describe('summarizeRfm', () => {
  // Platform TIKTOK_SHOP: five buyers, days and orders chosen so each one has a clear score.
  const tiktok = [
    buyer('k-a', 'TIKTOK_SHOP', 5, 5, 100),
    buyer('k-b', 'TIKTOK_SHOP', 10, 4, 200),
    buyer('k-c', 'TIKTOK_SHOP', 20, 3, 300),
    buyer('k-d', 'TIKTOK_SHOP', 40, 2, 400),
    buyer('k-e', 'TIKTOK_SHOP', 80, 1, 0),
  ];
  // Platform SHOPEE: one buyer. Scored only against its own platform.
  const shopee = [buyer('k-f', 'SHOPEE', 3, 1, 50)];

  it('should group the buyers by platform and score each platform on its own buyers', () => {
    const summary = summarizeRfm([...tiktok, ...shopee], DEFAULTS);
    expect(summary.map(platform => platform.platform)).toEqual([
      'TIKTOK_SHOP',
      'SHOPEE',
    ]);
    const shopeeSummary = summary[1];
    expect(shopeeSummary.buyers).toBe(1);
    // Alone on its platform, its scores are 1 and 1, so it is Lost.
    expect(shopeeSummary.segments.lost.buyers).toBe(1);
  });

  it('should count buyers per segment and share the net revenue of the platform', () => {
    const [tiktokSummary] = summarizeRfm(tiktok, DEFAULTS);
    // Champions: k-a (5, 5) and k-b (4, 4). Regular: k-c and k-d. Lost: k-e.
    expect(tiktokSummary.segments.champions).toEqual({
      buyers: 2,
      revenueShare: 0.3,
    });
    expect(tiktokSummary.segments.regular).toEqual({
      buyers: 2,
      revenueShare: 0.7,
    });
    expect(tiktokSummary.segments.lost).toEqual({
      buyers: 1,
      revenueShare: 0,
    });
    expect(tiktokSummary.segments.loyal).toEqual({
      buyers: 0,
      revenueShare: 0,
    });
    expect(tiktokSummary.segments.atRisk).toEqual({
      buyers: 0,
      revenueShare: 0,
    });
  });

  it('should mark a platform with fewer than 20 buyers as little data', () => {
    expect(RFM_MIN_BUYERS).toBe(20);
    const [tiktokSummary] = summarizeRfm(tiktok, DEFAULTS);
    expect(tiktokSummary.littleData).toBe(true);
  });

  it('should not mark a platform with exactly 20 buyers as little data', () => {
    const twenty = Array.from({ length: 20 }, (_, index) =>
      buyer(`k-${index}`, 'SHOPEE', index + 1, (index % 5) + 1, 100),
    );
    const [shopee] = summarizeRfm(twenty, DEFAULTS);
    expect(shopee.buyers).toBe(20);
    expect(shopee.littleData).toBe(false);
  });

  it('should show a zero revenue share when the platform has no net revenue', () => {
    const [zero] = summarizeRfm(
      [
        buyer('k-g', 'TIKTOK_SHOP', 1, 1, 0),
        buyer('k-h', 'TIKTOK_SHOP', 2, 3, 0),
      ],
      DEFAULTS,
    );
    expect(zero.segments.lost.revenueShare).toBe(0);
    expect(zero.segments.atRisk.revenueShare).toBe(0);
  });

  it('should return only the platform, buyer count, label and segments, never a buyer key', () => {
    const [summary] = summarizeRfm(tiktok, DEFAULTS);
    expect(Object.keys(summary).sort()).toEqual(
      ['buyers', 'littleData', 'platform', 'segments'].sort(),
    );
    expect(JSON.stringify(summary)).not.toContain('k-a');
  });

  it('should return no platforms when there are no buyers', () => {
    expect(summarizeRfm([], DEFAULTS)).toEqual([]);
  });
});
