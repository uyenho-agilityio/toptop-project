import { getTranslations, setRequestLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui';
import { getAccess, signOut } from '@/server';
import { accessRedirect, signInPath } from '@/utils';

const HomePage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await getAccess();
  const target = accessRedirect({
    status: access.status,
    locale,
    isNoAccessPage: false,
  });
  if (target) redirect(target);
  // Narrows the type; a non-allowed status always has a redirect target.
  if (access.status !== 'allowed') redirect(signInPath(locale));
  const t = await getTranslations('Home');
  const tSignOut = await getTranslations('SignOut');

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-4 p-6">
      <h1 className="text-3xl font-semibold">{t('title')}</h1>
      <p className="opacity-70">{t('description')}</p>
      <p>{access.session.user.name}</p>
      <form action={signOut}>
        <Button variant="outline" type="submit">
          {tSignOut('button')}
        </Button>
      </form>
    </main>
  );
};

export default HomePage;
