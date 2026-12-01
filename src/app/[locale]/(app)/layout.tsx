import { setRequestLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/commons';
import { getAccess } from '@/server';
import { accessRedirect } from '@/utils';
import { SAMPLE_VIEWER } from './sample-viewer';

type AppLayoutProps = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

const AppLayout = async ({ children, params }: AppLayoutProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  // Server-side access check before any page of the app renders (T-10).
  const { status } = await getAccess();
  const target = accessRedirect({ status, locale, isNoAccessPage: false });
  if (target) redirect(target);

  return <AppShell viewer={SAMPLE_VIEWER}>{children}</AppShell>;
};

export default AppLayout;
