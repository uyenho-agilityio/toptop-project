import { cn } from '@/utils';

type MissingReason = 'notEntered' | 'notSynced' | 'noAccess' | 'noCost';

type DataValueProps<T extends number | string> = {
  /** `null` or `undefined` means the data is missing. A real 0 is a value. */
  value: T | null | undefined;
  /** Why the value would be missing: not entered, not synced, or not in the person's access. */
  missingReason: MissingReason;
  /** Translated texts for a missing value (the `DataValue` messages). */
  labels: Record<'notAvailable' | MissingReason, string>;
  /** Formats a present value. Never called for a missing value. */
  format?: (value: T) => string;
  className?: string;
};

export const DataValue = <T extends number | string>({
  value,
  missingReason,
  labels,
  format,
  className,
}: DataValueProps<T>) => {
  if (value === null || value === undefined) {
    return (
      <span
        title={labels[missingReason]}
        className={cn('text-muted-foreground italic', className)}
      >
        {missingReason === 'noAccess' ? labels.noAccess : labels.notAvailable}
      </span>
    );
  }

  return (
    <span className={className}>{format ? format(value) : String(value)}</span>
  );
};
