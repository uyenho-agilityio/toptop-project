import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ComingSoon } from '@/components';
import { hasPermission, requireAccess } from '@/server';

type SettingsPageProps = {
  params: Promise<{ locale: string }>;
};

// Settings is hidden from Users completely (spec Q-AUTH-12): for anyone but an
// Admin the page does not exist.
const SettingsPage = async ({ params }: SettingsPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await requireAccess();
  if (!(await hasPermission(access, 'admin'))) notFound();
  const t = await getTranslations('Shell');

  return (
    <ComingSoon
      title={t('settings')}
      status={t('comingSoonTitle')}
      body={t('comingSoonBody')}
    />
  );
};

export default SettingsPage;
