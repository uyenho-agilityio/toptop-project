import { setRequestLocale } from 'next-intl/server';
import { AppShell } from '@/components';
import { getAccess, getCurrentProfile, signOut } from '@/server';
import type { ShellViewer } from '@/types';
import { systemAdminViewer } from '@/utils';
import { SAMPLE_VIEWER } from './sample-viewer';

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
  // database (T-19). Modules and shops stay sample data until T-14.
  const profile = await getCurrentProfile();
  const access = await getAccess();
  const viewer: ShellViewer = profile
    ? {
        ...SAMPLE_VIEWER,
        role: profile.role,
        business: { name: profile.businessName },
        user: { name: profile.name, email: profile.email },
      }
    : access.status === 'allowed' && access.isSystemAdmin
      ? systemAdminViewer(access.session.user)
      : SAMPLE_VIEWER;

  return (
    <AppShell viewer={viewer} signOutAction={signOut}>
      {children}
    </AppShell>
  );
};

export default AppLayout;
