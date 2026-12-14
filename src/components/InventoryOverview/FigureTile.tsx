'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useState, type ReactNode } from 'react';

type FigureTileProps = {
  label: string;
  /** The figure, already formatted. */
  value: string;
  /** What the figure means; shown behind the "i" button (T-74, AC5). */
  explanation: string;
  /** Shows the figure in the warning style, for items with a problem. */
  isWarning?: boolean;
  /** Extra line under the figure: a link or the slow-moving window choice. */
  children?: ReactNode;
};

// One figure of the Inventory overview with its "i" explanation (T-74). The explanation
// opens on the button and closes with it again; the label names the figure for screen readers.
export const FigureTile = ({
  label,
  value,
  explanation,
  isWarning = false,
  children,
}: FigureTileProps) => {
  const t = useTranslations('InventoryOverview');
  const [isOpen, setIsOpen] = useState(false);
  const handleToggle = useCallback(() => setIsOpen(current => !current), []);

  return (
    <section
      aria-label={label}
      className="bg-surface border-border rounded-xl shadow-sm text-foreground flex min-w-0 flex-col gap-sm border p-xl"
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
        className={`text-2xl font-semibold ${isWarning ? 'text-destructive' : ''}`}
      >
        {value}
      </p>
      {isOpen && <p className="text-muted-foreground text-sm">{explanation}</p>}
      {children}
    </section>
  );
};
