import { RFM_MIN_BUYERS, RFM_SCORE_MAX } from '@/constants';
import type { RfmThresholds } from '@/types';

// RFM segments (T-151, spec m4-customers Q-CUS-5). Pure: the server reads the valid keyed orders
// of each buyer and passes recency days, frequency and monetary per buyer. Segments use recency
// and frequency; monetary gives each segment's revenue share. The buyer key is never returned.

export type RfmSegment = 'champions' | 'loyal' | 'atRisk' | 'lost' | 'regular';

export const RFM_SEGMENTS: RfmSegment[] = [
  'champions',
  'loyal',
  'atRisk',
  'lost',
  'regular',
];

export type RfmBuyer = {
  buyerKey: string;
  platform: string;
  recencyDays: number;
  frequency: number;
  monetary: number;
};

export type RfmSegmentSummary = {
  buyers: number;
  revenueShare: number;
};

export type RfmPlatformSummary = {
  platform: string;
  buyers: number;
  littleData: boolean;
  segments: Record<RfmSegment, RfmSegmentSummary>;
};

// The quintile score (1 to 5) of each value, in the same order. Equal values take the lowest
// score of the group their first place in the sorted list falls in, so they are never split.
export const scoreQuintiles = (
  values: number[],
  isHigherBetter: boolean,
): number[] => {
  const rank = (value: number) => (isHigherBetter ? value : -value);
  const sorted = [...values].sort((a, b) => rank(a) - rank(b));
  const firstIndex = new Map<number, number>();
  sorted.forEach((value, index) => {
    if (!firstIndex.has(value)) firstIndex.set(value, index);
  });
  const size = sorted.length;
  return values.map(
    value =>
      Math.floor(((firstIndex.get(value) ?? 0) * RFM_SCORE_MAX) / size) + 1,
  );
};

// The first segment whose rule matches, in the order of the spec: Champions, Loyal, At risk,
// Lost, then Regular for every other buyer.
export const segmentFor = (
  scores: { recency: number; frequency: number },
  thresholds: RfmThresholds,
): RfmSegment => {
  const { recency, frequency } = scores;
  if (
    recency >= thresholds.championRecency &&
    frequency >= thresholds.championFrequency
  )
    return 'champions';
  if (frequency >= thresholds.loyalFrequency) return 'loyal';
  if (
    recency <= thresholds.atRiskRecency &&
    frequency >= thresholds.atRiskFrequency
  )
    return 'atRisk';
  if (
    recency <= thresholds.lostRecency &&
    frequency <= thresholds.lostFrequency
  )
    return 'lost';
  return 'regular';
};

const emptySegments = (): Record<RfmSegment, RfmSegmentSummary> =>
  Object.fromEntries(
    RFM_SEGMENTS.map(segment => [segment, { buyers: 0, revenueShare: 0 }]),
  ) as Record<RfmSegment, RfmSegmentSummary>;

// One summary per platform. Buyers are scored only against the buyers of their own platform.
export const summarizeRfm = (
  buyers: RfmBuyer[],
  thresholds: RfmThresholds,
): RfmPlatformSummary[] => {
  const byPlatform = new Map<string, RfmBuyer[]>();
  buyers.forEach(row => {
    byPlatform.set(row.platform, [
      ...(byPlatform.get(row.platform) ?? []),
      row,
    ]);
  });
  return [...byPlatform].map(([platform, rows]) => {
    const recency = scoreQuintiles(
      rows.map(row => row.recencyDays),
      false,
    );
    const frequency = scoreQuintiles(
      rows.map(row => row.frequency),
      true,
    );
    const segments = emptySegments();
    const money = Object.fromEntries(
      RFM_SEGMENTS.map(segment => [segment, 0]),
    ) as Record<RfmSegment, number>;
    rows.forEach((row, index) => {
      const segment = segmentFor(
        { recency: recency[index], frequency: frequency[index] },
        thresholds,
      );
      segments[segment].buyers += 1;
      money[segment] += row.monetary;
    });
    const total = rows.reduce((sum, row) => sum + row.monetary, 0);
    RFM_SEGMENTS.forEach(segment => {
      segments[segment].revenueShare = total > 0 ? money[segment] / total : 0;
    });
    return {
      platform,
      buyers: rows.length,
      littleData: rows.length < RFM_MIN_BUYERS,
      segments,
    };
  });
};
