import { Menu } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Button } from '@/components/commons';
import type { ShellViewer } from '@/types';
import { cn } from '@/utils';
import { LanguageSwitch } from '@/components/LanguageSwitch';
import { ThemeToggle } from '@/components/ThemeToggle';

type AppHeaderProps = {
  title: string;
  viewer: ShellViewer;
  /** The Ask AI button is for Admins only (Q-FND-6). */
  onMenuClick?: () => void;
  /** Slot for the shared period filter (T-21). */
  filter?: ReactNode;
  /** Line under the title, such as the compared period (T-21). */
  context?: ReactNode;
  /** Page quick actions, shown before the Ask AI button and the language switch. */
  actions?: ReactNode;
  className?: string;
};

export const AppHeader = ({
  title,
  viewer,
  onMenuClick,
  filter,
  context,
  actions,
  className,
}: AppHeaderProps) => {
  const t = useTranslations('Shell');
  const shops = viewer.shops.length
    ? viewer.shops.map(shop => shop.name).join(', ')
    : t('noShops');

  return (
    <header
      className={cn(
        'sticky top-0 z-40 flex min-h-header flex-wrap items-center gap-md border-b border-border bg-surface px-lg py-md sm:px-xl',
        className,
      )}
    >
      <Button
        variant="secondary"
        fill="ghost"
        size="sm"
        aria-label={t('openMenu')}
        onClick={onMenuClick}
        className="md:hidden"
      >
        <Menu className="size-5" aria-hidden />
      </Button>

      <div className="min-w-0 flex-1">
        <h1 className="truncate text-lg font-semibold">{title}</h1>
        {context}
        <p className="hidden truncate text-xs text-muted-foreground sm:block">
          {`${viewer.business.name} · ${shops}`}
        </p>
      </div>

      {filter}

      <div className="flex items-center gap-sm">
        {actions}
        <ThemeToggle />
        <LanguageSwitch />
      </div>
    </header>
  );
};
