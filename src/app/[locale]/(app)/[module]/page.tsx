import { notFound, redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ComingSoon } from '@/components';
import { APP_MODULES } from '@/constants';
import { permittedModulesFor, requireAccess } from '@/server';
import type { ModuleCode } from '@/types';

type ModulePageProps = {
  params: Promise<{ locale: string; module: string }>;
};

const isModuleCode = (code: string): code is ModuleCode =>
  (APP_MODULES as readonly string[]).includes(code);

export const generateStaticParams = () =>
  APP_MODULES.map(module => ({ module }));

// Every module opens a "coming soon" page until it ships (Q-FND-7). A module the
// person may not open (no grant, or Tax for a User) is not shown: they go to
// their first allowed module instead (spec "Edge cases"). With no module at
// all, the shell shows its no-access state.
const ModulePage = async ({ params }: ModulePageProps) => {
  const { locale, module } = await params;
  if (!isModuleCode(module)) notFound();
  setRequestLocale(locale);
  const access = await requireAccess();
  const allowed = await permittedModulesFor(access);
  if (!allowed.includes(module)) {
    const [first] = allowed;
    if (first) redirect(`/${first}`);
    return null;
  }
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
