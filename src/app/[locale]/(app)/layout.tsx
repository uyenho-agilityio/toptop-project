import { setRequestLocale } from 'next-intl/server';
import { AppShell } from '@/components';
import {
  getAccess,
  getCurrentProfile,
  hasPermission,
  loadConnectionIssueShopsForUser,
  loadFilterShopsForUser,
  permittedModulesFor,
  signOut,
} from '@/server';
import type { ShellViewer } from '@/types';
import { emptyViewer, personViewer, systemAdminViewer } from '@/utils';

type AppLayoutProps = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

const AppLayout = async ({ children, params }: AppLayoutProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  // Access is checked by each page (`requireAccess`), not here: a layout
  // does not run again on a client-side navigation.
  // The signed-in person's name, email, role and Business come from the
  // database (T-19); the granted modules come from the database too (T-14),
  // so the menu shows only what the person may open. The shell never shows
  // sample accounts; the active shops come only into the platform and shop filter (T-23).
  const profile = await getCurrentProfile();
  const access = await getAccess();
  const modules =
    access.status === 'allowed' ? await permittedModulesFor(access) : [];
  // The Admin's connection notice (T-36, Q-CON-6): only an Admin reads the names
  // of the shops whose connection expired or failed; everyone else gets none.
  const connectionIssueShops =
    profile &&
    access.status === 'allowed' &&
    (await hasPermission(access, 'admin'))
      ? await loadConnectionIssueShopsForUser(access.session.user.id)
      : [];
  const viewer: ShellViewer = profile
    ? personViewer(profile, modules, connectionIssueShops)
    : access.status === 'allowed' && access.isSystemAdmin
      ? systemAdminViewer(access.session.user)
      : emptyViewer();

  // The active shops for the filter (T-23): any signed-in member of the Business.
  const filterShops =
    profile && access.status === 'allowed'
      ? await loadFilterShopsForUser(access.session.user.id)
      : [];

  return (
    <AppShell viewer={viewer} signOutAction={signOut} filterShops={filterShops}>
      {children}
    </AppShell>
  );
};

export default AppLayout;
