import { useTranslations } from 'next-intl';
import { Card, Text } from '@/components/commons';
import { useFormat } from '@/hooks';
import type { SupplierValueRow } from '@/types';

type SupplierTableProps = {
  rows: SupplierValueRow[];
};

// The by-supplier table (T-81): each supplier's purchase value in the period, what is still
// owed to it, and its last order in the period.
export const SupplierTable = ({ rows }: SupplierTableProps) => {
  const t = useTranslations('SupplierAnalysis');
  const { formatMoney, formatDate } = useFormat();

  if (rows.length === 0) return <Text variant="muted">{t('noRows')}</Text>;

  return (
    <Card className="overflow-hidden p-0">
      <table className="w-full text-sm">
        <thead className="bg-background text-muted-foreground text-left text-xs">
          <tr className="border-border border-b">
            <th scope="col" className="px-lg py-md font-medium">
              {t('columns.supplier')}
            </th>
            <th scope="col" className="px-md py-md font-medium">
              {t('columns.value')}
            </th>
            <th scope="col" className="px-md py-md font-medium">
              {t('columns.owed')}
            </th>
            <th scope="col" className="px-md py-md font-medium">
              {t('columns.lastOrder')}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr
              key={row.supplierId}
              className="border-border align-top border-b last:border-b-0"
            >
              <td className="px-lg py-md font-medium">{row.supplierName}</td>
              <td className="px-md py-md tabular-nums">
                {formatMoney(row.value)}
              </td>
              <td className="px-md py-md tabular-nums">
                {formatMoney(row.owed)}
              </td>
              <td className="px-md py-md">
                {row.lastOrderDate ? formatDate(row.lastOrderDate) : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
};
