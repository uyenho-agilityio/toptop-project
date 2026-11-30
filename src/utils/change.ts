import { CHANGE_THRESHOLDS } from '@/constants';
import type {
  ChangeDirection,
  ChangeKind,
  MetricChange,
  MetricValue,
} from '@/types';

/** For `points`, pass rates as ratios (0.12 for 12%); the change is in percentage points. */
type ChangeInput = {
  current: MetricValue;
  previous: MetricValue;
  kind: ChangeKind;
  /** A rise is bad for this metric (for example cost), as the Prototype `delta()` flag `inv`. */
  isInverse?: boolean;
};

const unavailableChange = (kind: ChangeKind): MetricChange => ({
  kind,
  value: null,
  direction: 'flat',
  tone: 'neutral',
});

/** The raw change for each kind, or null when it cannot be computed. */
const difference = (current: number, previous: number, kind: ChangeKind) => {
  if (kind === 'amount') return current - previous;
  if (kind === 'points') return (current - previous) * 100;
  // (current - previous) / previous, not current / previous - 1: integer VND stays exact before the division.
  return previous === 0 ? null : (current - previous) / previous;
};

const directionOf = (value: number, kind: ChangeKind): ChangeDirection => {
  if (Math.abs(value) < CHANGE_THRESHOLDS[kind]) return 'flat';
  return value > 0 ? 'up' : 'down';
};

/**
 * The change from the previous period to the current one (spec Q-ENG-8).
 * A percent change from a previous 0, or any change with a missing side, is unavailable.
 */
export const computeChange = ({
  current,
  previous,
  kind,
  isInverse = false,
}: ChangeInput): MetricChange => {
  if (typeof current !== 'number' || typeof previous !== 'number') {
    return unavailableChange(kind);
  }
  const value = difference(current, previous, kind);
  if (value === null) return unavailableChange(kind);

  const direction = directionOf(value, kind);
  const tone =
    direction === 'flat'
      ? 'neutral'
      : (direction === 'up') !== isInverse
        ? 'good'
        : 'bad';
  return { kind, value, direction, tone };
};
