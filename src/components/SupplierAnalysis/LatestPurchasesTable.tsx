import { useTranslations } from 'next-intl';
import { Card, Text } from '@/components/commons';
import { useFormat } from '@/hooks';
import type { LatestPurchaseRow } from '@/types';

type LatestPurchasesTableProps = {
  rows: LatestPurchaseRow[];
};

// The latest purchases of the period (T-81), newest order first. A received record shows what
// arrived; a waiting one shows its ordered total.
export const LatestPurchasesTable = ({ rows }: LatestPurchasesTableProps) => {
  const t = useTranslations('SupplierAnalysis');
  const { formatMoney, formatDate } = useFormat();

  if (rows.length === 0) return <Text variant="muted">{t('noRows')}</Text>;

  return (
    <Card className="overflow-hidden p-0">
      <table className="w-full text-sm">
        <thead className="bg-background text-muted-foreground text-left text-xs">
          <tr className="border-border border-b">
            <th scope="col" className="px-lg py-md font-medium">
              {t('columns.lastOrder')}
            </th>
            <th scope="col" className="px-md py-md font-medium">
              {t('columns.record')}
            </th>
            <th scope="col" className="px-md py-md font-medium">
              {t('columns.supplier')}
            </th>
            <th scope="col" className="px-md py-md font-medium">
              {t('columns.status')}
            </th>
            <th scope="col" className="px-md py-md font-medium">
              {t('columns.total')}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr
              key={row.recordNumber}
              className="border-border align-top border-b last:border-b-0"
            >
              <td className="px-lg py-md">{formatDate(row.orderDate)}</td>
              <td className="px-md py-md">{row.recordNumber}</td>
              <td className="px-md py-md">{row.supplierName}</td>
              <td className="px-md py-md">{t(`status.${row.status}`)}</td>
              <td className="px-md py-md tabular-nums">
                {formatMoney(row.total)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
};
