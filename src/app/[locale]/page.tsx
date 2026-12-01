import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Button } from '@/components/ui';
import { requireAccess, signOut } from '@/server';

const HomePage = async ({
  params,
}: {
  params: Promise<{ locale: string }>;
}) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const { session } = await requireAccess(locale);
  const t = await getTranslations('Home');
  const tSignOut = await getTranslations('SignOut');

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-4 p-6">
      <h1 className="text-3xl font-semibold">{t('title')}</h1>
      <p className="opacity-70">{t('description')}</p>
      <p>{session.user.name}</p>
      <form action={signOut}>
        <Button variant="outline" type="submit">
          {tSignOut('button')}
        </Button>
      </form>
    </main>
  );
};

export default HomePage;
