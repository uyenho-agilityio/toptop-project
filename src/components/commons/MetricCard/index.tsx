import { useTranslations } from 'next-intl';
import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/utils';
import { DataValue } from '../DataValue';

/** The change versus the previous period, as the metrics engine gives it (T-25, T-29). */
type MetricChange = {
  /** The formatted change, such as `12.5%` or `1,2 triệu`. */
  text: string;
  /** Which way the number moved. Picks the arrow. */
  trend: 'up' | 'down' | 'flat';
  /** Whether the move is good for the shop. Picks the color. */
  tone: 'positive' | 'negative' | 'neutral';
};

type MetricCardProps<T extends number | string> = {
  label: string;
  /** `null` or `undefined` shows "Not available yet" (T-04). A real 0 is a value. */
  value: T | null | undefined;
  missingReason: ComponentProps<typeof DataValue>['missingReason'];
  /** Formats a present value, for example `formatMoneyCompact` (spec Q-FND-4). */
  format?: (value: T) => string;
  /** Shows the value in the warning style, for example a negative profit. */
  isWarning?: boolean;
  sub?: ReactNode;
  /**
   * `undefined`: the metric has no change line. `null`: the engine could not compute it
   * (previous value 0 or unavailable), shown as a dash. Hidden when the value is missing.
   */
  change?: MetricChange | null;
  /** One line that says what the number means. */
  explanation: string;
  /** The module page the card opens, with the locale. */
  href: string;
  /** Whether the user may open the module. When false, the card is not rendered. */
  isOpen: boolean;
  className?: string;
};

const ARROWS: Record<MetricChange['trend'], string> = {
  up: '▲',
  down: '▼',
  flat: '–',
};

const TONES: Record<MetricChange['tone'], string> = {
  positive: 'text-success',
  negative: 'text-danger',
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

  if (!isOpen) {
    return null;
  }

  const isMissing = value === null || value === undefined;
  /** No line for a metric without a change; a dash when the engine could not compute it. */
  const hasChangeLine = !isMissing && change !== undefined;

  return (
    <Link
      href={href}
      className={cn(
        'bg-surface border-border rounded-card shadow-card text-foreground flex min-w-0 flex-col gap-0.5 border px-4 py-3.5',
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
        format={format}
        className={cn(
          'mt-1 text-2xl leading-tight font-bold tabular-nums',
          isWarning && !isMissing && 'text-danger',
        )}
      />
      {(sub || hasChangeLine) && (
        <span className="text-muted-foreground text-sm">
          {hasChangeLine && (
            <>
              <span
                className={cn(
                  'text-xs font-semibold',
                  TONES[change?.tone ?? 'neutral'],
                )}
              >
                {change
                  ? `${ARROWS[change.trend]} ${change.text}`
                  : ARROWS.flat}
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
