import Link from 'next/link';
import { useTranslations } from 'next-intl';

type InventoryTabsProps = {
  /** The tab that is open: the items list, the platform products, the returns or the reorder list. */
  active: 'overview' | 'items' | 'platform' | 'returns' | 'reorder' | 'reports';
};

// The two tabs of the Inventory module (T-65): the items and the platform products that
// link to them. Each tab is a link, so the page keeps its URL.
export const InventoryTabs = ({ active }: InventoryTabsProps) => {
  const t = useTranslations('Inventory.tabs');
  const tabClass = (isActive: boolean) =>
    `border-b-2 px-xs pb-xs text-md ${
      isActive
        ? 'border-primary font-semibold text-foreground'
        : 'border-transparent text-muted-foreground'
    }`;

  return (
    <nav className="mb-lg flex gap-lg border-b border-border">
      <Link
        href="/inventory?view=overview"
        aria-current={active === 'overview' ? 'page' : undefined}
        className={tabClass(active === 'overview')}
      >
        {t('overview')}
      </Link>
      <Link
        href="/inventory"
        aria-current={active === 'items' ? 'page' : undefined}
        className={tabClass(active === 'items')}
      >
        {t('items')}
      </Link>
      <Link
        href="/inventory?view=platform&status=pending"
        aria-current={active === 'platform' ? 'page' : undefined}
        className={tabClass(active === 'platform')}
      >
        {t('platform')}
      </Link>
      <Link
        href="/inventory?view=returns"
        aria-current={active === 'returns' ? 'page' : undefined}
        className={tabClass(active === 'returns')}
      >
        {t('returns')}
      </Link>
      <Link
        href="/inventory?view=reorder"
        aria-current={active === 'reorder' ? 'page' : undefined}
        className={tabClass(active === 'reorder')}
      >
        {t('reorder')}
      </Link>
      <Link
        href="/inventory?view=reports&section=low"
        aria-current={active === 'reports' ? 'page' : undefined}
        className={tabClass(active === 'reports')}
      >
        {t('reports')}
      </Link>
    </nav>
  );
};
