import { getTranslations, setRequestLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { SignOutButton } from '@/components/commons';
import { getSession } from '@/server';
import { signInPath } from '@/utils';

const HomePage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const session = await getSession();
  if (!session) redirect(signInPath(locale));
  const t = await getTranslations('Home');

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-4 p-6">
      <h1 className="text-3xl font-semibold">{t('title')}</h1>
      <p className="opacity-70">{t('description')}</p>
      <p>{session.user.name}</p>
      <SignOutButton />
    </main>
  );
};

export default HomePage;
