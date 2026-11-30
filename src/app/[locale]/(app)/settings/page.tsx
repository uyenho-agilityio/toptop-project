import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ComingSoon } from '@/components/commons';

type SettingsPageProps = {
  params: Promise<{ locale: string }>;
};

const SettingsPage = async ({ params }: SettingsPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Shell');

  return <ComingSoon title={t('settings')} />;
};

export default SettingsPage;
