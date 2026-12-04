import { useTranslations } from 'next-intl';
import { Alert } from '@/components/commons';
import { SHOPS_PATH } from '@/constants';
import { Link } from '@/i18n';

type ConnectionAlertProps = {
  /** The names of the active shops whose connection is expired or in error. */
  shopNames: readonly string[];
};

// The Admin's warning at the top of a Business page while a connection needs
// attention (T-36, spec Q-CON-6). It names the shops, links to Settings > Shops and
// has no close control: it stays until every connection is valid again.
export const ConnectionAlert = ({ shopNames }: ConnectionAlertProps) => {
  const t = useTranslations('ConnectionAlert');
  if (shopNames.length === 0) return null;

  return (
    <Alert className="mb-lg">
      <p>
        {t('message', { names: shopNames.join(', ') })}{' '}
        <Link href={SHOPS_PATH} className="font-medium underline">
          {t('action')}
        </Link>
      </p>
    </Alert>
  );
};
