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
      <Table className="w-full text-sm">
        <TableHead className="bg-background text-muted-foreground text-left text-xs">
          <TableRow className="border-border border-b">
            <TableHeaderCell scope="col" className="px-lg py-md font-medium">
              {t('columns.supplier')}
            </TableHeaderCell>
            <TableHeaderCell scope="col" className="px-md py-md font-medium">
              {t('columns.value')}
            </TableHeaderCell>
            <TableHeaderCell scope="col" className="px-md py-md font-medium">
              {t('columns.owed')}
            </TableHeaderCell>
            <TableHeaderCell scope="col" className="px-md py-md font-medium">
              {t('columns.lastOrder')}
            </TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map(row => (
            <TableRow
              key={row.supplierId}
              className="border-border align-top border-b last:border-b-0"
            >
              <TableCell className="px-lg py-md font-medium">
                {row.supplierName}
              </TableCell>
              <TableCell className="px-md py-md tabular-nums">
                {formatMoney(row.value)}
              </TableCell>
              <TableCell className="px-md py-md tabular-nums">
                {formatMoney(row.owed)}
              </TableCell>
              <TableCell className="px-md py-md">
                {row.lastOrderDate ? formatDate(row.lastOrderDate) : '—'}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
};
