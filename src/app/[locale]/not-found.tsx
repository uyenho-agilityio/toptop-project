import { getTranslations } from 'next-intl/server';
import { LanguageSwitch, NotFound, ThemeToggle } from '@/components';

// Outside the app shell: a missing page, shown like the other standalone pages.
const StandaloneNotFound = async () => {
  const t = await getTranslations('NotFound');

  return (
    <main className="bg-page text-foreground relative flex min-h-screen items-center justify-center p-xl">
      <div className="absolute top-4 right-4 flex items-center gap-sm">
        <ThemeToggle />
        <LanguageSwitch />
      </div>
      <NotFound
        title={t('title')}
        body={t('body')}
        backLabel={t('back')}
        homeLabel={t('home')}
        homeHref="/"
      />
    </main>
  );
};

export default StandaloneNotFound;
