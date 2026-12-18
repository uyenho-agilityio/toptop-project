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
      <Table className="w-full text-sm">
        <TableHead className="bg-background text-muted-foreground text-left text-xs">
          <TableRow className="border-border border-b">
            <TableHeaderCell scope="col" className="px-lg py-md font-medium">
              {t('columns.item')}
            </TableHeaderCell>
            <TableHeaderCell scope="col" className="px-md py-md font-medium">
              {t('columns.variant')}
            </TableHeaderCell>
            <TableHeaderCell scope="col" className="px-md py-md font-medium">
              {t('columns.under30')}
            </TableHeaderCell>
            <TableHeaderCell scope="col" className="px-md py-md font-medium">
              {t('columns.from30to90')}
            </TableHeaderCell>
            <TableHeaderCell scope="col" className="px-md py-md font-medium">
              {t('columns.over90')}
            </TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {stockAge.rows.map(row => (
            <TableRow
              key={row.skuId}
              className="border-border align-top border-b last:border-b-0"
            >
              <TableCell className="px-lg py-md font-medium">
                {row.name}
              </TableCell>
              <TableCell className="px-md py-md">
                <Text as="span" size="sm" variant="muted">
                  {row.variant ?? '—'}
                </Text>
              </TableCell>
              <TableCell className="px-md py-md tabular-nums">
                <Text as="span" size="sm">
                  {row.age.under30}
                </Text>
              </TableCell>
              <TableCell className="px-md py-md tabular-nums">
                <Text as="span" size="sm">
                  {row.age.from30to90}
                </Text>
              </TableCell>
              <TableCell className="px-md py-md tabular-nums">
                <Text as="span" size="sm">
                  {row.age.over90}
                </Text>
              </TableCell>
            </TableRow>
          ))}
          <TableRow className="border-border border-t bg-background font-semibold">
            <TableCell className="px-lg py-md">{t('columns.total')}</TableCell>
            <TableCell className="px-md py-md" />
            <TableCell className="px-md py-md tabular-nums">
              {stockAge.totals.under30}
            </TableCell>
            <TableCell className="px-md py-md tabular-nums">
              {stockAge.totals.from30to90}
            </TableCell>
            <TableCell className="px-md py-md tabular-nums">
              {stockAge.totals.over90}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </Card>
  );
};
