import { getTranslations } from 'next-intl/server';
import { NotFound } from '@/components';

// Shown inside the app shell for a missing page or a page hidden from the
// person (for example a module that does not exist).
const AppNotFound = async () => {
  const t = await getTranslations('NotFound');

  return (
    <NotFound
      title={t('title')}
      body={t('body')}
      backLabel={t('back')}
      homeLabel={t('home')}
      homeHref="/"
    />
  );
};

export default AppNotFound;
