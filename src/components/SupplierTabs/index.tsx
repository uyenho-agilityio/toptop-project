import Link from 'next/link';
import { useTranslations } from 'next-intl';

type SupplierTabsProps = {
  /** The tab that is open: the suppliers or the purchase records. */
  active: 'suppliers' | 'purchases' | 'analysis';
};

// The tabs of the Suppliers module: the suppliers (T-76), the purchase records (T-77) and the
// analysis (T-81). Each tab is a link, so the page keeps its URL.
export const SupplierTabs = ({ active }: SupplierTabsProps) => {
  const t = useTranslations('Suppliers.tabs');
  const tabClass = (isActive: boolean) =>
    `border-b-2 px-xs pb-xs text-md ${
      isActive
        ? 'border-primary font-semibold text-foreground'
        : 'border-transparent text-muted-foreground'
    }`;

  return (
    <nav className="mb-lg flex gap-lg border-b border-border">
      <Link
        href="/supplier"
        aria-current={active === 'suppliers' ? 'page' : undefined}
        className={tabClass(active === 'suppliers')}
      >
        {t('suppliers')}
      </Link>
      <Link
        href="/supplier?view=purchases"
        aria-current={active === 'purchases' ? 'page' : undefined}
        className={tabClass(active === 'purchases')}
      >
        {t('purchases')}
      </Link>
      <Link
        href="/supplier?view=analysis"
        aria-current={active === 'analysis' ? 'page' : undefined}
        className={tabClass(active === 'analysis')}
      >
        {t('analysis')}
      </Link>
    </nav>
  );
};
