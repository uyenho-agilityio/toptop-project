import { setRequestLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { permittedModulesFor, requireAccess } from '@/server';

// The landing page is the first module the person may open, in menu order
// (T-14). A person with no module sees the shell's no-access state instead.
// Anyone not allowed is sent to sign-in or the no-access page by `requireAccess`.
const HomePage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await requireAccess();
  const modules = await permittedModulesFor(access);
  // Overview is the first tab after sign-in when the person may open it.
  const first = modules.includes('overview') ? 'overview' : modules[0];
  if (first) redirect(`/${first}`);
  return null;
};

export default HomePage;
