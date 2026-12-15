import { useTranslations } from 'next-intl';
import { Card, Heading, Text } from '@/components/commons';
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
          <table className="w-full text-sm">
            <thead className="hidden bg-background text-left text-xs text-muted-foreground md:table-header-group">
              <tr className="border-border border-b">
                <th scope="col" className="px-lg py-md font-medium">
                  {t('item')}
                </th>
                <th scope="col" className="px-md py-md font-medium">
                  {t('order')}
                </th>
                <th scope="col" className="px-md py-md font-medium">
                  {t('units')}
                </th>
                <th scope="col" className="px-md py-md font-medium">
                  {t('waiting')}
                </th>
                {canEdit && (
                  <th scope="col" className="px-lg py-md font-medium">
                    {t('actions')}
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <ReturnRow key={row.id} row={row} canEdit={canEdit} />
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {rows.length > 0 && <InventoryPagination paging={paging} />}
    </section>
  );
};
