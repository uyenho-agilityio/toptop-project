import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { useFormat } from '@/hooks';
import { Link } from '@/i18n';
import type {
  ChangeDirection,
  ChangeTone,
  MetricChange,
  MissingReason,
} from '@/types';
import { cn } from '@/utils';
import { DataValue } from '@/components/DataValue';

type MetricCardProps<T extends number | string> = {
  label: string;
  /** `null` or `undefined` shows "Not available yet" (T-04). A real 0 is a value. */
  value: T | null | undefined;
  missingReason: MissingReason;
  /** Formats a present value, for example `formatMoneyCompact` (spec Q-FND-4). */
  format?: (value: T) => string;
  /** Shows the value in the warning style, for example a negative profit. */
  isWarning?: boolean;
  sub?: ReactNode;
  /**
   * The change versus the previous period, as `computeChange` (T-25) returns it.
   * Omitted: no change line. A null `value`: a dash. Hidden when the value is missing.
   */
  change?: MetricChange;
  /** One line that says what the number means. */
  explanation: string;
  /** The module page the card opens, without the locale (`/sales`); `Link` adds the active one. */
  href: string;
  /** Whether the user may open the module. When false, the card is not rendered. */
  isOpen: boolean;
  className?: string;
};

const ARROWS: Record<ChangeDirection, string> = {
  up: '▲',
  down: '▼',
  flat: '–',
};

const TONES: Record<ChangeTone, string> = {
  good: 'text-success-text',
  bad: 'text-error-text',
  neutral: 'text-muted-foreground',
};

export const MetricCard = <T extends number | string>({
  label,
  value,
  missingReason,
  format,
  isWarning = false,
  sub,
  change,
  explanation,
  href,
  isOpen,
  className,
}: MetricCardProps<T>) => {
  const t = useTranslations('MetricCard');
  const tDataValue = useTranslations('DataValue');
  const { formatNumber, formatMoneyCompact } = useFormat();

  if (!isOpen) {
    return null;
  }

  const isMissing = value === null || value === undefined;
  const hasChangeLine = !isMissing && change !== undefined;

  /** Writes the size of the change; the arrow carries its sign. */
  const changeText = ({ kind, value: amount, direction }: MetricChange) => {
    if (amount === null) return ARROWS.flat;
    const size = Math.abs(amount);
    const written = {
      percent: () => `${formatNumber(size * 100, 1)}%`,
      amount: () => formatMoneyCompact(size),
      points: () => t('points', { value: formatNumber(size, 1) }),
    }[kind]();
    return `${ARROWS[direction]} ${written}`;
  };

  return (
    <Link
      href={href}
      className={cn(
        'bg-surface border-border rounded-card shadow-sm text-foreground flex min-w-0 flex-col gap-0.5 border px-4 py-3.5',
        'hover:border-primary focus-visible:ring-ring outline-none focus-visible:ring-2',
        className,
      )}
    >
      <span className="text-muted-foreground text-xs tracking-wide uppercase">
        {label}
      </span>
      <DataValue
        value={value}
        missingReason={missingReason}
        labels={{
          notAvailable: tDataValue('notAvailable'),
          notEntered: tDataValue('notEntered'),
          notSynced: tDataValue('notSynced'),
        }}
        format={format}
        className={cn(
          'mt-1 text-2xl leading-tight font-bold tabular-nums',
          isWarning && !isMissing && 'text-error-text',
        )}
      />
      {(sub || hasChangeLine) && (
        <span className="text-muted-foreground text-sm">
          {hasChangeLine && (
            <>
              <span
                className={cn(
                  'text-xs font-semibold',
                  TONES[change.value === null ? 'neutral' : change.tone],
                )}
              >
                {changeText(change)}
              </span>{' '}
              <span className="text-xs">{t('vsPrevious')}</span>
            </>
          )}
          {hasChangeLine && sub && ' · '}
          {sub && <span>{sub}</span>}
        </span>
      )}
      <span className="text-muted-foreground border-border mt-1.5 border-t border-dashed pt-1.5 text-xs">
        {explanation}
      </span>
    </Link>
  );
};
