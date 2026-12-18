import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

type MetricDetailsProps = {
  /** The figure's label, named for screen readers. */
  label: string;
  /** How the figure is built, shown in a panel under the "i" button. */
  children: ReactNode;
};

// The "i" button at the top right of a MetricCard and the panel it opens with how the figure
// is built (spec m4 intent: each computed figure explains itself). A native details element,
// so the card needs no client code and stays server-safe.
export const MetricDetails = ({ label, children }: MetricDetailsProps) => {
  const t = useTranslations('MetricCard');

  return (
    <details className="relative">
      <summary
        role="button"
        aria-label={t('about', { name: label })}
        className="border-border text-muted-foreground size-control-sm inline-flex shrink-0 cursor-pointer list-none items-center justify-center rounded-full border text-xs"
      >
        i
      </summary>
      <div className="bg-surface border-border text-muted-foreground absolute top-full right-0 z-10 mt-sm flex w-72 flex-col gap-xs rounded-md border p-md text-xs font-normal shadow-md">
        {children}
      </div>
    </details>
  );
};
