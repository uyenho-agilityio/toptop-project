import { setRequestLocale } from 'next-intl/server';
import { AppShell } from '@/components/commons';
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

  return <AppShell viewer={SAMPLE_VIEWER}>{children}</AppShell>;
};

export default AppLayout;
