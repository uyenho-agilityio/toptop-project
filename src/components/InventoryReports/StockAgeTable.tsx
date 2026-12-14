import { useTranslations } from 'next-intl';
import type { InventoryStockAge } from '@/types';

type StockAgeTableProps = {
  stockAge: InventoryStockAge;
};

// The stock-age report (T-75, AC3): each item's stock in the three age bands, then the totals.
export const StockAgeTable = ({ stockAge }: StockAgeTableProps) => {
  const t = useTranslations('InventoryReports');
  return (
    <table className="w-full text-left text-md">
      <thead className="text-muted-foreground">
        <tr>
          <th className="pb-xs font-medium">{t('columns.item')}</th>
          <th className="pb-xs font-medium">{t('columns.under30')}</th>
          <th className="pb-xs font-medium">{t('columns.from30to90')}</th>
          <th className="pb-xs font-medium">{t('columns.over90')}</th>
        </tr>
      </thead>
      <tbody>
        {stockAge.rows.map(row => (
          <tr key={row.skuId} className="border-t border-border">
            <td className="py-xs">
              <span className="font-medium text-foreground">{row.name}</span>
              {row.variant && (
                <span className="text-muted-foreground"> {row.variant}</span>
              )}
            </td>
            <td className="py-xs">{row.age.under30}</td>
            <td className="py-xs">{row.age.from30to90}</td>
            <td className="py-xs">{row.age.over90}</td>
          </tr>
        ))}
        <tr className="border-t border-border font-semibold">
          <td className="py-xs">{t('columns.total')}</td>
          <td className="py-xs">{stockAge.totals.under30}</td>
          <td className="py-xs">{stockAge.totals.from30to90}</td>
          <td className="py-xs">{stockAge.totals.over90}</td>
        </tr>
      </tbody>
    </table>
  );
};
