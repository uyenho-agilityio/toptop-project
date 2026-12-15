'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';

type FigureCardProps = {
  label: string;
  /** The amount, already formatted. */
  value: string;
  /** The record count line, already formatted. */
  count: string;
  /** What the figure means; shown behind the "i" button (Q-ANL, T-81 AC3). */
  explanation: string;
  /** Shows the figure in the warning style, for items with a problem. */
  isWarning?: boolean;
};

// One figure of the supplier analysis with its "i" explanation (T-81, AC3). The explanation
// opens on the button and closes with it again; the label names the figure for screen readers.
export const FigureCard = ({
  label,
  value,
  count,
  explanation,
  isWarning = false,
}: FigureCardProps) => {
  const t = useTranslations('SupplierAnalysis');
  const [isOpen, setIsOpen] = useState(false);
  const handleToggle = useCallback(() => setIsOpen(current => !current), []);

  return (
    <section
      aria-label={label}
      className="bg-surface border-border rounded-xl shadow-sm text-foreground flex min-w-0 flex-col gap-xs border p-lg"
    >
      <div className="flex items-start justify-between gap-md">
        <span className="text-muted-foreground text-sm font-medium">
          {label}
        </span>
        <button
          type="button"
          aria-label={t('about', { name: label })}
          aria-expanded={isOpen}
          onClick={handleToggle}
          className="border-border text-muted-foreground size-control-sm shrink-0 rounded-full border text-xs"
        >
          i
        </button>
      </div>
      <p
        className={`text-xl font-semibold ${isWarning ? 'text-destructive' : ''}`}
      >
        {value}
      </p>
      <p className="text-muted-foreground text-sm">{count}</p>
      {isOpen && <p className="text-muted-foreground text-sm">{explanation}</p>}
    </section>
  );
};
