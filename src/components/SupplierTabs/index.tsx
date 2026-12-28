import { useTranslations } from 'next-intl';
import { Tabs } from '@/components/commons';

type SupplierTabsProps = {
  /** The tab that is open: the suppliers or the purchase records. */
  active: 'suppliers' | 'purchases' | 'analysis';
};

// The tabs of the Suppliers module: the suppliers (T-76), the purchase records (T-77) and the
// analysis (T-81). Each tab is a link, so the page keeps its URL.
export const SupplierTabs = ({ active }: SupplierTabsProps) => {
  const t = useTranslations('Suppliers.tabs');
  return (
    <Tabs
      activeKey={active}
      items={[
        { key: 'suppliers', label: t('suppliers'), href: '/supplier' },
        {
          key: 'purchases',
          label: t('purchases'),
          href: '/supplier?view=purchases',
        },
        {
          key: 'analysis',
          label: t('analysis'),
          href: '/supplier?view=analysis',
        },
      ]}
    />
  );
};
