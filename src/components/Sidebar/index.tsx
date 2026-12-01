import { Building2, Settings, UserRound, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n';
import type { ShellMenu, ShellViewer } from '@/types';
import { cn } from '@/utils';
import { MODULE_ICONS } from './icons';

type SidebarProps = {
  viewer: ShellViewer;
  menu: ShellMenu;
  /** The current route segment, such as `sales` or `settings`. */
  active?: string | null;
  /** Called when an item is chosen, for example to close the drawer. */
  onNavigate?: () => void;
  className?: string;
};

type MenuLinkProps = {
  href: string;
  label: string;
  icon: LucideIcon;
  isActive: boolean;
  onNavigate?: () => void;
};

const MenuLink = ({
  href,
  label,
  icon: Icon,
  isActive,
  onNavigate,
}: MenuLinkProps) => (
  <li>
    <Link
      href={href}
      aria-current={isActive ? 'page' : undefined}
      onClick={onNavigate}
      className={cn(
        'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        isActive &&
          'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground',
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      {label}
    </Link>
  </li>
);

export const Sidebar = ({
  viewer,
  menu,
  active,
  onNavigate,
  className,
}: SidebarProps) => {
  const t = useTranslations('Shell');

  return (
    <div className={cn('flex h-full flex-col gap-6 p-4', className)}>
      {/* Display-only in M1: an account belongs to one Business (Brief 2.5). */}
      <div className="flex items-start gap-3 rounded-card border border-border bg-background p-3">
        <Building2
          className="mt-0.5 size-4 shrink-0 text-primary"
          aria-hidden
        />
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{t('business')}</p>
          <p className="truncate text-sm font-semibold">
            {viewer.business.name}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t('oneBusiness')}
          </p>
        </div>
      </div>

      <nav aria-label={t('menu')} className="flex-1">
        <ul className="flex flex-col gap-1">
          {menu.modules.map(code => (
            <MenuLink
              key={code}
              href={`/${code}`}
              label={t(`modules.${code}`)}
              icon={MODULE_ICONS[code]}
              isActive={active === code}
              onNavigate={onNavigate}
            />
          ))}
        </ul>
        {menu.showSettings && (
          <ul className="mt-4 border-t border-border pt-4">
            <MenuLink
              href="/settings"
              label={t('settings')}
              icon={Settings}
              isActive={active === 'settings'}
              onNavigate={onNavigate}
            />
          </ul>
        )}
      </nav>

      <div className="flex items-center gap-3 border-t border-border pt-4">
        <UserRound
          className="size-8 shrink-0 rounded-full bg-background p-1.5 text-muted-foreground"
          aria-hidden
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{viewer.user.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {viewer.user.email}
          </p>
        </div>
      </div>
    </div>
  );
};
