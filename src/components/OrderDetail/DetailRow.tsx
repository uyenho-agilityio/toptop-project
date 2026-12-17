import type { ReactNode } from 'react';
import { Text } from '@/components/commons';

type DetailRowProps = {
  label: string;
  /** What to show; null means the value is missing. */
  value: ReactNode | null;
  /** The note shown when the value is missing. */
  missingText: string;
};

// One label and value of the order detail. A missing value shows a small muted note
// instead of an empty cell (docs/design/ui-ux.md).
export const DetailRow = ({ label, value, missingText }: DetailRowProps) => (
  <div className="flex items-baseline justify-between gap-lg">
    <dt>
      <Text size="sm" variant="muted">
        {label}
      </Text>
    </dt>
    <dd className="text-right">
      {value === null ? (
        <Text size="xs" variant="muted" className="italic">
          {missingText}
        </Text>
      ) : (
        <Text size="sm" className="font-medium tabular-nums">
          {value}
        </Text>
      )}
    </dd>
  </div>
);
