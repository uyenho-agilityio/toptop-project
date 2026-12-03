import {
  Building2,
  LogOut,
  Settings,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Suspense } from 'react';
import { Button } from '@/components/commons';
import { useFilterQuery } from '@/hooks';
import { Link } from '@/i18n';
import type { ShellMenu, ShellViewer } from '@/types';
import { cn, viewerRoleKey } from '@/utils';
import { MODULE_ICONS } from './icons';

type SidebarProps = {
  viewer: ShellViewer;
  menu: ShellMenu;
  /** The current route segment, such as `sales` or `settings`. */
  active?: string | null;
  /** Called when an item is chosen, for example to close the drawer. */
  onNavigate?: () => void;
  /** The Server Action that signs the person out (T-10), passed by the shell. */
  signOutAction: () => Promise<void>;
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
        'flex items-center gap-md rounded-md px-md py-sm text-sm font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        isActive &&
          'bg-primary-soft font-semibold text-primary-text hover:bg-primary-soft hover:text-primary-text',
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      {label}
    </Link>
  </li>
);

type ModuleLinksProps = {
  modules: ShellMenu['modules'];
  active?: string | null;
  onNavigate?: () => void;
  /** The translated label of a module code. */
  getLabel: (code: string) => string;
  /** The filter query kept on each module link (T-24). */
  query: string;
};

const ModuleLinks = ({
  modules,
  active,
  onNavigate,
  getLabel,
  query,
}: ModuleLinksProps) => (
  <>
    {modules.map(code => (
      <MenuLink
        key={code}
        href={`/${code}${query}`}
        label={getLabel(code)}
        icon={MODULE_ICONS[code]}
        isActive={active === code}
        onNavigate={onNavigate}
      />
    ))}
  </>
);

// Reads the filter from the URL, so switching module keeps the period (T-24).
const FilteredModuleLinks = (props: Omit<ModuleLinksProps, 'query'>) => (
  <ModuleLinks {...props} query={useFilterQuery()} />
);

type SettingsLinkProps = {
  label: string;
  isActive: boolean;
  onNavigate?: () => void;
  /** The filter query kept on the Settings link (T-24). */
  query: string;
};

const SettingsLink = ({
  label,
  isActive,
  onNavigate,
  query,
}: SettingsLinkProps) => (
  <MenuLink
    href={`/settings${query}`}
    label={label}
    icon={Settings}
    isActive={isActive}
    onNavigate={onNavigate}
  />
);

// Reads the filter from the URL, so Settings keeps the period too (T-24).
const FilteredSettingsLink = (props: Omit<SettingsLinkProps, 'query'>) => (
  <SettingsLink {...props} query={useFilterQuery()} />
);

export const Sidebar = ({
  viewer,
  menu,
  active,
  onNavigate,
  signOutAction,
  className,
}: SidebarProps) => {
  const t = useTranslations('Shell');
  const tSignOut = useTranslations('SignOut');
  const moduleProps = {
    modules: menu.modules,
    active,
    onNavigate,
    getLabel: (code: string) => t(`modules.${code}`),
  };
  const tProfile = useTranslations('Profile');

  return (
    <div className={cn('flex h-full flex-col gap-xl p-lg', className)}>
      {/* Display-only in M1: an account belongs to one Business (Brief 2.5). */}
      <div className="flex items-start gap-md rounded-xl border border-border bg-surface p-md shadow-xs">
        <span
          aria-hidden
          className="flex size-control-sm shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary-text"
        >
          <Building2 className="size-icon-sm" />
        </span>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{t('business')}</p>
          <p className="truncate text-sm font-semibold">
            {viewer.business.name}
          </p>
          <p className="mt-xs text-xs text-muted-foreground">
            {t('oneBusiness')}
          </p>
        </div>
      </div>

      <nav aria-label={t('menu')} className="flex-1">
        <ul className="flex flex-col gap-xs">
          <Suspense fallback={<ModuleLinks {...moduleProps} query="" />}>
            <FilteredModuleLinks {...moduleProps} />
          </Suspense>
        </ul>
        {menu.showSettings && (
          <ul className="mt-lg border-t border-border pt-lg">
            <Suspense
              fallback={
                <SettingsLink
                  label={t('settings')}
                  isActive={active === 'settings'}
                  onNavigate={onNavigate}
                  query=""
                />
              }
            >
              <FilteredSettingsLink
                label={t('settings')}
                isActive={active === 'settings'}
                onNavigate={onNavigate}
              />
            </Suspense>
          </ul>
        )}
      </nav>

      <div className="flex items-center gap-sm border-t border-border pt-lg">
        <Link
          href="/profile"
          onClick={onNavigate}
          className="hover:bg-background flex min-w-0 flex-1 items-center gap-md rounded-md p-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <UserRound
            className="size-8 shrink-0 rounded-full bg-primary-soft p-sm text-primary-text"
            aria-hidden
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{viewer.user.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {tProfile(`roles.${viewerRoleKey(viewer)}`)}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {viewer.user.email}
            </p>
          </div>
        </Link>
        <form action={signOutAction}>
          <Button
            variant="secondary"
            fill="ghost"
            size="sm"
            type="submit"
            aria-label={tSignOut('button')}
            title={tSignOut('button')}
          >
            <LogOut className="size-4" aria-hidden />
          </Button>
        </form>
      </div>
    </div>
  );
};
