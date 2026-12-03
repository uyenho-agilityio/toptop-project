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
        'sticky top-0 z-40 flex h-header flex-nowrap items-center gap-md border-b border-border bg-surface px-lg sm:px-xl',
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

      {/* The title and the comparison line are one block, centred on the header's middle line. The line's space is always reserved, so the title does not move between tabs. */}
      <div className="flex min-w-0 flex-1 flex-col justify-center">
        <div aria-hidden className="mb-sm h-lg" />
        <h1 className="truncate text-xl leading-tight font-semibold">
          {title}
        </h1>
        <div className="mt-sm h-lg min-w-0">{context}</div>
      </div>

      {/* On phones the filter sits in the page content instead (AppShell). */}
      <div className="hidden shrink-0 sm:block">{filter}</div>

      <div className="flex items-center gap-sm">
        {actions}
        <ThemeToggle />
        <LanguageSwitch />
      </div>
    </header>
  );
};
