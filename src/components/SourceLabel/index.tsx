import { RECORD_SOURCE_CODES, type RecordSourceCode } from '@/constants';
import { cn } from '@/utils';

type SourceLabelProps = {
  /** A `record_source` code. Missing or unknown codes show the unknown label. */
  source?: string | null;
  /** Translated texts (the `SourceLabel` messages). */
  labels: Record<RecordSourceCode | 'unknown', string>;
  className?: string;
};

const isKnownSource = (
  source: string | null | undefined,
): source is RecordSourceCode =>
  (RECORD_SOURCE_CODES as readonly (string | null | undefined)[]).includes(
    source,
  );

export const SourceLabel = ({ source, labels, className }: SourceLabelProps) =>
  isKnownSource(source) ? (
    <span className={cn('text-muted-foreground text-xs', className)}>
      {labels[source]}
    </span>
  ) : (
    <span className={cn('text-muted-foreground text-xs italic', className)}>
      {labels.unknown}
    </span>
  );
