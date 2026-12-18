import { useTranslations } from 'next-intl';
import {
  Card,
  Heading,
  Table,
  TableBody,
  TableHead,
  TableHeaderCell,
  TableRow,
  Text,
} from '@/components/commons';
import { InventoryPagination } from '@/components/InventoryPagination';
import type { InventoryPaging, WaitingReturn } from '@/types';
import { ReturnRow } from './ReturnRow';

type StockReturnsProps = {
  rows: WaitingReturn[];
  /** The paging footer of the page of rows (list-pagination rule). */
  paging: InventoryPaging;
  /** The Admin chooses; a User reads the list only. */
  canEdit: boolean;
};

// The "Returns awaiting receipt" table (T-73, spec m3-inventory Q-STK-5, P-STK-2). A table like
// the other lists of the app, paginated from the server (list-pagination rule). Below md each
// row stacks into a card, so nothing scrolls sideways.
export const StockReturns = ({ rows, paging, canEdit }: StockReturnsProps) => {
  const t = useTranslations('StockReturns');
  return (
    <section className="flex flex-col gap-md">
      <Heading level={2}>{t('title')}</Heading>
      {rows.length === 0 ? (
        <Card className="flex flex-col items-center p-2xl text-center">
          <Text variant="muted">{t('empty')}</Text>
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <Table className="w-full text-sm">
            <TableHead className="hidden bg-background text-left text-xs text-muted-foreground md:table-header-group">
              <TableRow className="border-border border-b">
                <TableHeaderCell
                  scope="col"
                  className="px-lg py-md font-medium"
                >
                  {t('item')}
                </TableHeaderCell>
                <TableHeaderCell
                  scope="col"
                  className="px-md py-md font-medium"
                >
                  {t('order')}
                </TableHeaderCell>
                <TableHeaderCell
                  scope="col"
                  className="px-md py-md font-medium"
                >
                  {t('units')}
                </TableHeaderCell>
                <TableHeaderCell
                  scope="col"
                  className="px-md py-md font-medium"
                >
                  {t('waiting')}
                </TableHeaderCell>
                {canEdit && (
                  <TableHeaderCell
                    scope="col"
                    className="px-lg py-md font-medium"
                  >
                    {t('actions')}
                  </TableHeaderCell>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map(row => (
                <ReturnRow key={row.id} row={row} canEdit={canEdit} />
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      {rows.length > 0 && <InventoryPagination paging={paging} />}
    </section>
  );
};
