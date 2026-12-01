import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ComingSoon } from '@/components';
import { APP_MODULES } from '@/constants';
import { requireAccess } from '@/server';
import type { ModuleCode } from '@/types';

type ModulePageProps = {
  params: Promise<{ locale: string; module: string }>;
};

const isModuleCode = (code: string): code is ModuleCode =>
  (APP_MODULES as readonly string[]).includes(code);

export const generateStaticParams = () =>
  APP_MODULES.map(module => ({ module }));

// Every module opens a "coming soon" page until it ships (Q-FND-7).
const ModulePage = async ({ params }: ModulePageProps) => {
  const { locale, module } = await params;
  if (!isModuleCode(module)) notFound();
  setRequestLocale(locale);
  await requireAccess(locale);
  const t = await getTranslations('Shell');

  return (
    <ComingSoon
      title={t(`modules.${module}`)}
      status={t('comingSoonTitle')}
      body={t('comingSoonBody')}
    />
  );
};

export default ModulePage;
