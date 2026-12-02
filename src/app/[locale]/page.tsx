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
  const [first] = await permittedModulesFor(access);
  if (first) redirect(`/${first}`);
  return null;
};

export default HomePage;
