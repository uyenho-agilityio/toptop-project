'use client';

import { useTranslations } from 'next-intl';
import { useFormat, usePayables } from '@/hooks';

// The payables on the Suppliers tab (T-80, Q-PAY-3): still owed, due within 7 days, overdue.
// Each figure shows its amount and its record count. A User without the Suppliers permission
// gets no figures from the server, so this shows nothing (Q-PERM-2, Q-PERM-3).
export const Payables = () => {
  const t = useTranslations('Payables');
  const { formatMoney } = useFormat();
  const { figures, isDenied } = usePayables();

  if (isDenied || figures === null) return null;

  const items = [
    { label: t('stillOwed'), figure: figures.owed },
    { label: t('dueSoon'), figure: figures.dueSoon },
    { label: t('overdue'), figure: figures.overdue },
  ];

  return (
    <section
      aria-label={t('title')}
      className="mb-lg grid gap-md md:grid-cols-3"
    >
      {items.map(({ label, figure }) => (
        <div
          key={label}
          className="rounded-md border border-border bg-card p-md"
        >
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-lg font-semibold text-foreground">
            {formatMoney(figure.amount)}
          </p>
          <p className="text-sm text-muted-foreground">
            {t('records', { count: figure.count })}
          </p>
        </div>
      ))}
    </section>
  );
};
