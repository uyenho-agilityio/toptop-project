'use client';

import { Lock, Sparkles } from 'lucide-react';
import { useSelectedLayoutSegment } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Suspense, useState, type ReactNode } from 'react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui';
import { PERIOD_FILTER_MODULES, SHOP_FILTER_MODULES } from '@/constants';
import type { FilterShop, ShellViewer } from '@/types';
import { cn, getMenu } from '@/utils';
import { AppHeader } from '@/components/AppHeader';
import { ConnectionAlert } from '@/components/ConnectionAlert';
import { IconButton } from '@/components/commons';
import { PeriodCompare } from '@/components/PeriodCompare';
import { PeriodFilter } from '@/components/PeriodFilter';
import { ShopFilter } from '@/components/ShopFilter';
import { Sidebar } from '@/components/Sidebar';

type AppShellProps = {
  /** Role, grants, Business and profile of the signed-in person (filled by T-14). */
  viewer: ShellViewer;
  children: ReactNode;
  /** The Server Action that signs the person out (T-10), passed to the sidebar. */
  signOutAction: () => Promise<void>;
  /** Page quick actions in the header. */
  actions?: ReactNode;
  /** The active shops for the platform and shop filter (T-23), read on the server. */
  filterShops?: readonly FilterShop[];
  className?: string;
};

export const AppShell = ({
  viewer,
  children,
  signOutAction,
  actions,
  filterShops = [],
  className,
}: AppShellProps) => {
  const t = useTranslations('Shell');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const active = useSelectedLayoutSegment();
  const menu = getMenu(viewer);

  const activeModule = menu.modules.find(code => code === active);
  const getTitle = () => {
    switch (true) {
      case !!activeModule:
        return t(`modules.${activeModule}`);
      // Members is a card of Settings, so its page shows the Settings title.
      case (active === 'settings' || active === 'members') && menu.showSettings:
        return t('settings');
      case active === 'profile':
        return t('profile');
      default:
        return viewer.business.name;
    }
  };
  const title = getTitle();
  const hasAccess = menu.modules.length > 0;
  // The shared period filter shows on these modules only (Q-PER-2). Suspense
  // lets the rest of a prerendered page render while it reads the URL.
  const hasPeriodFilter =
    hasAccess &&
    (PERIOD_FILTER_MODULES as readonly (string | null)[]).includes(
      activeModule ?? null,
    );
  // The platform and shop filter shows on these modules only (Q-FLT-2).
  const hasShopFilter =
    hasAccess &&
    (SHOP_FILTER_MODULES as readonly (string | null)[]).includes(
      activeModule ?? null,
    );

  return (
    <div
      className={cn('min-h-screen bg-page text-foreground md:flex', className)}
    >
      <aside className="sticky top-0 hidden h-screen w-sidebar shrink-0 flex-col overflow-y-auto border-r border-border bg-surface md:flex">
        <Sidebar
          viewer={viewer}
          menu={menu}
          active={active}
          signOutAction={signOutAction}
        />
      </aside>

      {/* Tablet and phone: the same menu in a drawer. */}
      <Sheet open={isMenuOpen} onOpenChange={setIsMenuOpen}>
        <SheetContent side="left" closeLabel={t('closeMenu')}>
          <SheetTitle className="sr-only">{t('menu')}</SheetTitle>
          <SheetDescription className="sr-only">
            {viewer.business.name}
          </SheetDescription>
          <Sidebar
            viewer={viewer}
            menu={menu}
            active={active}
            onNavigate={() => setIsMenuOpen(false)}
            signOutAction={signOutAction}
            className="overflow-y-auto pt-12"
          />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader
          title={title}
          onMenuClick={() => setIsMenuOpen(true)}
          actions={actions}
          {...(hasPeriodFilter && {
            filter: (
              <div className="flex items-center gap-sm">
                <Suspense>
                  <PeriodFilter />
                </Suspense>
                {hasShopFilter && (
                  <Suspense>
                    <ShopFilter shops={filterShops} />
                  </Suspense>
                )}
              </div>
            ),
            context: (
              <Suspense>
                <PeriodCompare className="hidden xl:block" />
              </Suspense>
            ),
          })}
        />
        <main className="mx-auto w-full max-w-content flex-1 p-lg sm:p-xl">
          {/* Admin only (T-36, Q-CON-6): the server sends the names to Admins alone. */}
          {viewer.role === 'admin' && (
            <ConnectionAlert shopNames={viewer.connectionIssueShops ?? []} />
          )}
          {hasAccess ? (
            <>
              {/* Phones only: the header has no room for the filter and the
                  compared period, so they sit above the page, the period whole. */}
              {hasPeriodFilter && (
                <div className="mb-lg flex flex-col gap-sm xl:hidden">
                  <Suspense>
                    <PeriodFilter className="w-full" />
                    <PeriodCompare className="text-center whitespace-normal" />
                  </Suspense>
                  {hasShopFilter && (
                    <Suspense>
                      <ShopFilter shops={filterShops} />
                    </Suspense>
                  )}
                </div>
              )}
              {children}
            </>
          ) : (
            <section className="flex flex-col items-center gap-md rounded-xl border border-border bg-surface p-2xl text-center shadow-sm">
              <Lock
                className="size-icon-xl text-muted-foreground"
                aria-hidden
              />
              <h2 className="text-xl font-semibold">{t('noAccessTitle')}</h2>
              <p className="max-w-md text-sm text-muted-foreground">
                {t('noAccessBody')}
              </p>
            </section>
          )}
        </main>
      </div>
      {menu.showAskAi && (
        // Ask AI (Q-FND-6): a round icon button in the bottom-right corner; its
        // behavior arrives in M7.
        <div className="fixed right-6 bottom-6 z-40">
          <IconButton
            icon={<Sparkles aria-hidden />}
            label={t('askAi')}
            title={t('comingSoonHint')}
            size="lg"
            disabled
          />
        </div>
      )}
    </div>
  );
};
