import { useTranslations } from 'next-intl';
import { RECORD_SOURCE_CODES, type RecordSourceCode } from '@/constants';
import { cn } from '@/utils';

type SourceLabelProps = {
  /** A `record_source` code. Missing or unknown codes show "Unknown source". */
  source?: string | null;
  className?: string;
};

const isKnownSource = (
  source: string | null | undefined,
): source is RecordSourceCode =>
  (RECORD_SOURCE_CODES as readonly (string | null | undefined)[]).includes(
    source,
  );

export const SourceLabel = ({ source, className }: SourceLabelProps) => {
  const t = useTranslations('SourceLabel');

  if (!isKnownSource(source)) {
    return (
      <span className={cn('text-muted-foreground text-xs italic', className)}>
        {t('unknown')}
      </span>
    );
  }

  return (
    <span className={cn('text-muted-foreground text-xs', className)}>
      {t(source)}
    </span>
  );
};
