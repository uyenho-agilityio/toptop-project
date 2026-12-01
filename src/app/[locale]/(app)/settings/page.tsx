import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ComingSoon } from '@/components/commons';
import { requireAccess } from '@/server';

type SettingsPageProps = {
  params: Promise<{ locale: string }>;
};

const SettingsPage = async ({ params }: SettingsPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAccess(locale);
  const t = await getTranslations('Shell');

  return <ComingSoon title={t('settings')} />;
};

export default SettingsPage;
