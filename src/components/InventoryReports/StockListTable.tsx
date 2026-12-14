import { useTranslations } from 'next-intl';
import type { StockListRow } from '@/types';

type StockListTableProps = {
  rows: StockListRow[];
  /** The slow-moving list shows the last sale day; the others show the reorder point. */
  isSlow: boolean;
};

// The rows of the low-stock, out-of-stock and slow-moving lists (T-75, AC1, AC2).
export const StockListTable = ({ rows, isSlow }: StockListTableProps) => {
  const t = useTranslations('InventoryReports');
  return (
    <table className="w-full text-left text-md">
      <thead className="text-muted-foreground">
        <tr>
          <th className="pb-xs font-medium">{t('columns.item')}</th>
          <th className="pb-xs font-medium">{t('columns.stock')}</th>
          <th className="pb-xs font-medium">
            {isSlow ? t('columns.lastSale') : t('columns.reorderPoint')}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(row => (
          <tr key={row.skuId} className="border-t border-border">
            <td className="py-xs">
              <span className="font-medium text-foreground">{row.name}</span>
              {row.variant && (
                <span className="text-muted-foreground"> {row.variant}</span>
              )}
              <div className="text-sm text-muted-foreground">{row.code}</div>
            </td>
            <td className="py-xs">
              <span>{row.stock}</span>{' '}
              <span className="text-muted-foreground">{row.unit}</span>
            </td>
            <td className="py-xs">
              {isSlow
                ? (row.lastSaleDate ?? t('neverSold'))
                : (row.reorderPoint ?? t('notSet'))}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};
