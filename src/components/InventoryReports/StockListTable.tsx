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
import type { StockListRow } from '@/types';

type StockListTableProps = {
  rows: StockListRow[];
  /** The slow-moving list shows the last sale day; the others show the reorder point. */
  isSlow: boolean;
};

// The rows of the low-stock, out-of-stock and slow-moving lists (T-75, AC1, AC2). Same table
// look as the Items list (T-64): a card around a plain table, muted headings, one row per item.
export const StockListTable = ({ rows, isSlow }: StockListTableProps) => {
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
              {t('columns.code')}
            </TableHeaderCell>
            <TableHeaderCell scope="col" className="px-md py-md font-medium">
              {t('columns.stock')}
            </TableHeaderCell>
            <TableHeaderCell scope="col" className="px-md py-md font-medium">
              {isSlow ? t('columns.lastSale') : t('columns.reorderPoint')}
            </TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map(row => (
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
                  {row.code}
                </Text>
              </TableCell>
              <TableCell className="px-md py-md whitespace-nowrap">
                <Text as="span" size="sm" className="tabular-nums">
                  {row.stock}
                </Text>{' '}
                <Text as="span" size="xs" variant="muted">
                  {row.unit}
                </Text>
              </TableCell>
              <TableCell className="px-md py-md">
                {isSlow ? (
                  row.lastSaleDate ? (
                    <Text as="span" size="sm" className="tabular-nums">
                      {row.lastSaleDate}
                    </Text>
                  ) : (
                    <Text as="span" size="xs" variant="muted">
                      {t('neverSold')}
                    </Text>
                  )
                ) : row.reorderPoint !== null ? (
                  <Text as="span" size="sm" className="tabular-nums">
                    {row.reorderPoint}
                  </Text>
                ) : (
                  <Text as="span" size="xs" variant="muted">
                    {t('notSet')}
                  </Text>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
};
