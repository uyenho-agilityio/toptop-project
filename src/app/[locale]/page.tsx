import { setRequestLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { requireAccess } from '@/server';

// After sign-in the landing page is Overview (the first module), for every
// allowed person. Anyone not allowed is sent to sign-in or the no-access page
// by `requireAccess`.
const HomePage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAccess();
  redirect('/overview');
};

export default HomePage;
