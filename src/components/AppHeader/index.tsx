import { Menu } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Button } from '@/components/commons';
import { cn } from '@/utils';
import { LanguageSwitch } from '@/components/LanguageSwitch';
import { ThemeToggle } from '@/components/ThemeToggle';

type AppHeaderProps = {
  title: string;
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
  onMenuClick,
  filter,
  context,
  actions,
  className,
}: AppHeaderProps) => {
  const t = useTranslations('Shell');

  return (
    <header
      className={cn(
        'sticky top-0 z-40 flex h-header flex-wrap items-center gap-md border-b border-border bg-surface px-lg py-xs sm:flex-nowrap sm:px-xl',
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

      {/* The title stays centred on every tab; the context line hangs below it in a slot that takes no height, so the header never changes size. */}
      <div className="relative min-w-0 flex-1 sm:pb-sm">
        <h1 className="truncate text-lg leading-tight font-semibold">
          {title}
        </h1>
        <div className="absolute inset-x-0 top-full mt-2xs min-w-0 sm:mt-0">
          {context}
        </div>
      </div>

      <div className="shrink-0">{filter}</div>

      <div className="flex items-center gap-sm">
        {actions}
        <ThemeToggle />
        <LanguageSwitch />
      </div>
    </header>
  );
};
