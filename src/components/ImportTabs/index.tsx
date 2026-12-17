import { useTranslations } from 'next-intl';
import { IMPORT_PATH, IMPORT_TABS, type ImportTab } from '@/constants';
import { Link } from '@/i18n';

type ImportTabsProps = {
  /** The tab that is open. */
  active: ImportTab;
};

// The tabs of the import page: the file import, the template files and the history.
// Each tab is a link with its own `tab` in the URL, so the page keeps its address.
export const ImportTabs = ({ active }: ImportTabsProps) => {
  const t = useTranslations('ImportTabs');
  const tabClass = (isActive: boolean) =>
    `border-b-2 px-xs pb-xs text-md ${
      isActive
        ? 'border-primary font-semibold text-foreground'
        : 'border-transparent text-muted-foreground'
    }`;

  return (
    <nav className="mb-lg flex gap-lg border-b border-border">
      {IMPORT_TABS.map(tab => (
        <Link
          key={tab}
          href={{ pathname: IMPORT_PATH, query: { tab } }}
          aria-current={active === tab ? 'page' : undefined}
          className={tabClass(active === tab)}
        >
          {t(tab)}
        </Link>
      ))}
    </nav>
  );
};
