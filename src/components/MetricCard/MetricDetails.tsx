'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useState, type ReactNode } from 'react';

type MetricDetailsProps = {
  /** The figure's label, named for screen readers. */
  label: string;
  /** How the figure is built, shown behind the "i" button. */
  children: ReactNode;
};

// The "i" button of a MetricCard and the panel it opens with how the figure is built (spec
// m4 intent: each computed figure explains itself). A client leaf, so the card stays a
// server-safe component.
export const MetricDetails = ({ label, children }: MetricDetailsProps) => {
  const t = useTranslations('MetricCard');
  const [isOpen, setIsOpen] = useState(false);
  const handleToggle = useCallback(() => setIsOpen(current => !current), []);

  return (
    <>
      <button
        type="button"
        aria-label={t('about', { name: label })}
        aria-expanded={isOpen}
        onClick={handleToggle}
        className="border-border text-muted-foreground size-control-sm shrink-0 rounded-full border text-xs"
      >
        i
      </button>
      {isOpen && (
        <div className="text-muted-foreground border-border flex flex-col gap-xs border-t pt-md text-xs">
          {children}
        </div>
      )}
    </>
  );
};
