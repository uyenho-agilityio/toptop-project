import type { LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Badge } from '@/components/commons';
import { MetricDetails } from './MetricDetails';
import { useFormat } from '@/hooks';
import { Link } from '@/i18n';
import type {
  ChangeDirection,
  ChangeTone,
  MetricChange,
  MissingReason,
  Variant,
} from '@/types';
import { cn } from '@/utils';
import { DataValue } from '@/components/DataValue';

type MetricCardProps<T extends number | string> = {
  label: string;
  /** A small icon shown in a tinted chip beside the label. */
  icon?: LucideIcon;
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
  /**
   * How the figure is built, shown behind an "About" button (the "i" icon), so the Admin
   * and the shop owner can check each source. Not used together with `href`: a button
   * cannot sit inside a link.
   */
  details?: ReactNode;
  /** The module page the card opens, without the locale (`/sales`); `Link` adds the active one. Omitted: a plain card. */
  href?: string;
  /** Whether the user may open the module. When false, the card shows a no-access note and no link. */
  isOpen: boolean;
  className?: string;
};

const ARROWS: Record<ChangeDirection, string> = {
  up: '▲',
  down: '▼',
  flat: '–',
};

const TONES: Record<ChangeTone, Variant> = {
  good: 'success',
  bad: 'error',
  neutral: 'secondary',
};

export const MetricCard = <T extends number | string>({
  label,
  icon: Icon,
  value,
  missingReason,
  format,
  isWarning = false,
  sub,
  change,
  explanation,
  details,
  href,
  isOpen,
  className,
}: MetricCardProps<T>) => {
  const t = useTranslations('MetricCard');
  const tDataValue = useTranslations('DataValue');
  const { formatNumber, formatMoneyCompact } = useFormat();

  const isMissing = value === null || value === undefined;
  const hasChangeLine = !isMissing && change !== undefined;

  /** Writes the size of the change; the arrow carries its sign. A flat change has no arrow. */
  const changeText = ({ kind, value: amount, direction }: MetricChange) => {
    if (amount === null) return ARROWS.flat;
    const size = Math.abs(amount);
    const written = {
      percent: () => `${formatNumber(size * 100, 1)}%`,
      amount: () => formatMoneyCompact(size),
      points: () => t('points', { value: formatNumber(size, 1) }),
    }[kind]();
    return direction === 'flat' ? written : `${ARROWS[direction]} ${written}`;
  };

  const cardClass = cn(
    'bg-surface border-border rounded-xl shadow-sm text-foreground flex min-w-0 flex-col gap-sm border p-xl transition-shadow',
    isOpen &&
      'hover:border-primary hover:shadow-md focus-visible:ring-ring outline-none focus-visible:ring-2',
    className,
  );

  const content = (
    <>
      <div className="flex items-start justify-between gap-md">
        <span className="text-muted-foreground text-sm font-medium">
          {label}
        </span>
        <div className="flex shrink-0 items-center gap-sm">
          {details && <MetricDetails label={label}>{details}</MetricDetails>}
          {Icon && (
            <span
              aria-hidden
              className="bg-primary-soft text-primary-text flex size-control-sm shrink-0 items-center justify-center rounded-md"
            >
              <Icon className="size-icon-sm" />
            </span>
          )}
        </div>
      </div>
      <div className="flex min-h-20 flex-col gap-sm">
        <DataValue
          value={value}
          missingReason={missingReason}
          labels={{
            notAvailable: tDataValue('notAvailable'),
            notEntered: tDataValue('notEntered'),
            notSynced: tDataValue('notSynced'),
            noAccess: tDataValue('noAccess'),
            noCost: tDataValue('noCost'),
          }}
          format={format}
          className={cn(
            'text-2xl leading-tight font-bold tabular-nums min-h-8',
            // A missing value is a note, not a number: smaller and muted.
            isMissing && 'text-muted-foreground text-lg font-medium',
            isWarning && !isMissing && 'text-error-text',
          )}
        />
        {(sub || hasChangeLine) && (
          <span className="text-muted-foreground flex flex-wrap items-center gap-xs text-xs">
            {hasChangeLine && (
              <>
                <Badge
                  size="xs"
                  variant={
                    TONES[change.value === null ? 'neutral' : change.tone]
                  }
                  className="font-semibold tabular-nums"
                >
                  {changeText(change)}
                </Badge>
                <span>{t('vsPrevious')}</span>
              </>
            )}
            {hasChangeLine && sub && <span aria-hidden>·</span>}
            {sub && <span>{sub}</span>}
          </span>
        )}
      </div>
      <span className="text-muted-foreground border-border mt-auto border-t pt-md text-xs">
        {explanation}
      </span>
    </>
  );

  // Without access the card is kept, as a note, with no link (spec m1-foundation).
  return isOpen && href ? (
    <Link href={href} className={cardClass}>
      {content}
    </Link>
  ) : (
    <div className={cardClass}>{content}</div>
  );
};
