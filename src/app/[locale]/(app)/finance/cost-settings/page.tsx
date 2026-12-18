import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { CostSettings } from '@/components';
import { hasPermission, requireAccess } from '@/server';
import { Heading } from '@/components/commons';

type CostSettingsPageProps = {
  params: Promise<{ locale: string }>;
};

// The estimate rates per platform (T-26, spec m4-profit-engine Q-PRF-3). Admin only: for anyone
// else the page does not exist.
const CostSettingsPage = async ({ params }: CostSettingsPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await requireAccess();
  if (!(await hasPermission(access, 'admin'))) notFound();
  const t = await getTranslations('CostSettings');

  return (
    <div className="flex justify-center">
      <div className="flex w-full max-w-5xl flex-col gap-lg">
        <Heading level={1}>{t('title')}</Heading>
        <CostSettings platform="tiktok_shop" canChange />
        <CostSettings platform="shopee" canChange />
      </div>
    </div>
  );
};

export default CostSettingsPage;
