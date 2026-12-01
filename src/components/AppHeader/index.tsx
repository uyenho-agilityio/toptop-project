import { Menu, Sparkles } from 'lucide-react';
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
  showAskAi: boolean;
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
  showAskAi,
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
        'sticky top-0 z-40 flex min-h-header flex-wrap items-center gap-3 border-b border-border bg-surface px-4 py-3 sm:px-6',
        className,
      )}
    >
      <Button
        variant="ghost"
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

      <div className="flex items-center gap-2">
        {actions}
        {showAskAi && (
          // Its behavior arrives in M7 (Q-FND-6).
          <Button
            variant="outline"
            size="sm"
            disabled
            title={t('comingSoonHint')}
          >
            <Sparkles className="size-4 text-primary" aria-hidden />
            <span className="max-sm:sr-only">{t('askAi')}</span>
          </Button>
        )}
        <ThemeToggle />
        <LanguageSwitch />
      </div>
    </header>
  );
};
