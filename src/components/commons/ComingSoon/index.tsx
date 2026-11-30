import { Hourglass } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/utils';

type ComingSoonProps = {
  /** The module or page name. */
  title: string;
  className?: string;
};

// Placeholder for a menu item whose module has not shipped yet (Q-FND-7).
export const ComingSoon = ({ title, className }: ComingSoonProps) => {
  const t = useTranslations('Shell');

  return (
    <section
      className={cn(
        'flex flex-col items-center gap-3 rounded-card border border-border bg-surface p-10 text-center shadow-card',
        className,
      )}
    >
      <Hourglass className="size-8 text-primary" aria-hidden />
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="text-sm font-medium text-warning">{t('comingSoonTitle')}</p>
      <p className="max-w-md text-sm text-muted-foreground">
        {t('comingSoonBody')}
      </p>
    </section>
  );
};
