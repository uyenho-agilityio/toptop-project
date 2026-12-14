import { useTranslations } from 'next-intl';
import { Card, Text } from '@/components/commons';
import { InventoryPagination } from '@/components/InventoryPagination';
import type { MovementPage } from '@/types';

type MovementTableProps = {
  page: MovementPage;
};

// The movement history (T-75, AC4): one row per movement, newest first, with the shared
// paging footer (list-pagination rule). Same table look as the Items list (T-64).
export const MovementTable = ({ page }: MovementTableProps) => {
  const t = useTranslations('InventoryReports');

  return (
    <div className="flex flex-col gap-md">
      <Card className="overflow-hidden p-0">
        <table className="w-full text-sm">
          <thead className="bg-background text-muted-foreground text-left text-xs">
            <tr className="border-border border-b">
              <th scope="col" className="px-lg py-md font-medium">
                {t('columns.date')}
              </th>
              <th scope="col" className="px-md py-md font-medium">
                {t('columns.item')}
              </th>
              <th scope="col" className="px-md py-md font-medium">
                {t('columns.variant')}
              </th>
              <th scope="col" className="px-md py-md font-medium">
                {t('columns.type')}
              </th>
              <th scope="col" className="px-md py-md font-medium">
                {t('columns.quantity')}
              </th>
            </tr>
          </thead>
          <tbody>
            {page.rows.map(row => (
              <tr
                key={row.id}
                className="border-border align-top border-b last:border-b-0"
              >
                <td className="px-lg py-md tabular-nums">
                  <Text as="span" size="sm">
                    {row.effectiveDate}
                  </Text>
                </td>
                <td className="px-md py-md">
                  <span className="font-medium">{row.name}</span>
                  <div>
                    <Text as="span" size="xs" variant="muted">
                      {row.code}
                    </Text>
                  </div>
                </td>
                <td className="px-md py-md">
                  <Text as="span" size="sm" variant="muted">
                    {row.variant ?? '—'}
                  </Text>
                </td>
                <td className="px-md py-md">
                  <Text as="span" size="sm">
                    {t(`movementType.${row.movementType}`)}
                  </Text>
                </td>
                <td className="px-md py-md whitespace-nowrap">
                  <Text as="span" size="sm" className="tabular-nums">
                    {row.quantity > 0 ? `+${row.quantity}` : row.quantity}
                  </Text>{' '}
                  <Text as="span" size="xs" variant="muted">
                    {row.unit}
                  </Text>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <InventoryPagination paging={page.paging} />
    </div>
  );
};
