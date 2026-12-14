import { useTranslations } from 'next-intl';
import { Heading, Text } from '@/components/commons';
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

// The "Returns awaiting receipt" list (T-73, spec m3-inventory Q-STK-5, P-STK-2).
export const StockReturns = ({ rows, paging, canEdit }: StockReturnsProps) => {
  const t = useTranslations('StockReturns');
  return (
    <section>
      <Heading level={2}>{t('title')}</Heading>
      {rows.length === 0 ? (
        <Text>{t('empty')}</Text>
      ) : (
        <ul>
          {rows.map(row => (
            <ReturnRow key={row.id} row={row} canEdit={canEdit} />
          ))}
        </ul>
      )}
      {rows.length > 0 && <InventoryPagination paging={paging} />}
    </section>
  );
};
