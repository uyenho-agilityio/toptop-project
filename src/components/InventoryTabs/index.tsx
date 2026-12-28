import { useTranslations } from 'next-intl';
import { Tabs } from '@/components/commons';

type InventoryTabsProps = {
  /** The tab that is open: the items list, the platform products, the returns or the reorder list. */
  active: 'overview' | 'items' | 'platform' | 'returns' | 'reorder' | 'reports';
};

// The tabs of the Inventory module (T-65): the items and the platform products that link to
// them. Each tab is a link, so the page keeps its URL.
export const InventoryTabs = ({ active }: InventoryTabsProps) => {
  const t = useTranslations('Inventory.tabs');
  return (
    <Tabs
      activeKey={active}
      items={[
        {
          key: 'overview',
          label: t('overview'),
          href: '/inventory?view=overview',
        },
        { key: 'items', label: t('items'), href: '/inventory' },
        {
          key: 'platform',
          label: t('platform'),
          href: '/inventory?view=platform&status=pending',
        },
        {
          key: 'returns',
          label: t('returns'),
          href: '/inventory?view=returns',
        },
        {
          key: 'reorder',
          label: t('reorder'),
          href: '/inventory?view=reorder',
        },
        {
          key: 'reports',
          label: t('reports'),
          href: '/inventory?view=reports&section=low',
        },
      ]}
    />
  );
};
