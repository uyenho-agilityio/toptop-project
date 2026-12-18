import { useTranslations } from 'next-intl';
import {
  Card,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Text,
} from '@/components/commons';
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
      <Table className="w-full text-sm">
        <TableHead className="bg-background text-muted-foreground text-left text-xs">
          <TableRow className="border-border border-b">
            <TableHeaderCell scope="col" className="px-lg py-md font-medium">
              {t('columns.lastOrder')}
            </TableHeaderCell>
            <TableHeaderCell scope="col" className="px-md py-md font-medium">
              {t('columns.record')}
            </TableHeaderCell>
            <TableHeaderCell scope="col" className="px-md py-md font-medium">
              {t('columns.supplier')}
            </TableHeaderCell>
            <TableHeaderCell scope="col" className="px-md py-md font-medium">
              {t('columns.unitPrice')}
            </TableHeaderCell>
            <TableHeaderCell scope="col" className="px-md py-md font-medium">
              {t('columns.unit')}
            </TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map(row => (
            <TableRow
              key={`${row.recordNumber}-${row.orderDate}`}
              className="border-border align-top border-b last:border-b-0"
            >
              <TableCell className="px-lg py-md">
                {formatDate(row.orderDate)}
              </TableCell>
              <TableCell className="px-md py-md">{row.recordNumber}</TableCell>
              <TableCell className="px-md py-md">{row.supplierName}</TableCell>
              <TableCell className="px-md py-md tabular-nums">
                {formatMoney(row.unitPrice)}
              </TableCell>
              <TableCell className="px-md py-md">
                {row.purchaseUnitName ?? '—'}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
};
