import { useTranslations } from 'next-intl';
import { Card, Text } from '@/components/commons';
import { useFormat } from '@/hooks';
import type { PriceHistoryRow } from '@/types';

type PriceHistoryTableProps = {
  rows: PriceHistoryRow[];
};

// The price history of the chosen item (T-81): each received unit price, newest order first,
// with its supplier and purchase unit.
export const PriceHistoryTable = ({ rows }: PriceHistoryTableProps) => {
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
              {t('columns.unitPrice')}
            </th>
            <th scope="col" className="px-md py-md font-medium">
              {t('columns.unit')}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr
              key={`${row.recordNumber}-${row.orderDate}`}
              className="border-border align-top border-b last:border-b-0"
            >
              <td className="px-lg py-md">{formatDate(row.orderDate)}</td>
              <td className="px-md py-md">{row.recordNumber}</td>
              <td className="px-md py-md">{row.supplierName}</td>
              <td className="px-md py-md tabular-nums">
                {formatMoney(row.unitPrice)}
              </td>
              <td className="px-md py-md">{row.purchaseUnitName ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
};
