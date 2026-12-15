import { useTranslations } from 'next-intl';
import { Card, Text } from '@/components/commons';
import type { InventoryStockAge } from '@/types';

type StockAgeTableProps = {
  stockAge: InventoryStockAge;
};

// The stock-age report (T-75, AC3): each item's stock in the three age bands, then the totals.
// Same table look as the Items list (T-64).
export const StockAgeTable = ({ stockAge }: StockAgeTableProps) => {
  const t = useTranslations('InventoryReports');
  return (
    <Card className="overflow-hidden p-0">
      <table className="w-full text-sm">
        <thead className="bg-background text-muted-foreground text-left text-xs">
          <tr className="border-border border-b">
            <th scope="col" className="px-lg py-md font-medium">
              {t('columns.item')}
            </th>
            <th scope="col" className="px-md py-md font-medium">
              {t('columns.variant')}
            </th>
            <th scope="col" className="px-md py-md font-medium">
              {t('columns.under30')}
            </th>
            <th scope="col" className="px-md py-md font-medium">
              {t('columns.from30to90')}
            </th>
            <th scope="col" className="px-md py-md font-medium">
              {t('columns.over90')}
            </th>
          </tr>
        </thead>
        <tbody>
          {stockAge.rows.map(row => (
            <tr
              key={row.skuId}
              className="border-border align-top border-b last:border-b-0"
            >
              <td className="px-lg py-md font-medium">{row.name}</td>
              <td className="px-md py-md">
                <Text as="span" size="sm" variant="muted">
                  {row.variant ?? '—'}
                </Text>
              </td>
              <td className="px-md py-md tabular-nums">
                <Text as="span" size="sm">
                  {row.age.under30}
                </Text>
              </td>
              <td className="px-md py-md tabular-nums">
                <Text as="span" size="sm">
                  {row.age.from30to90}
                </Text>
              </td>
              <td className="px-md py-md tabular-nums">
                <Text as="span" size="sm">
                  {row.age.over90}
                </Text>
              </td>
            </tr>
          ))}
          <tr className="border-border border-t bg-background font-semibold">
            <td className="px-lg py-md">{t('columns.total')}</td>
            <td className="px-md py-md" />
            <td className="px-md py-md tabular-nums">
              {stockAge.totals.under30}
            </td>
            <td className="px-md py-md tabular-nums">
              {stockAge.totals.from30to90}
            </td>
            <td className="px-md py-md tabular-nums">
              {stockAge.totals.over90}
            </td>
          </tr>
        </tbody>
      </table>
    </Card>
  );
};
