import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { MOVEMENT_PAGE_SIZE } from '@/constants';
import type { MovementFilter, MovementPage } from '@/types';
import { reportHref } from './report-href';

type MovementTableProps = {
  page: MovementPage;
  filter: MovementFilter;
};

// The movement history (T-75, AC4): one row per movement, newest first, with paging links.
export const MovementTable = ({ page, filter }: MovementTableProps) => {
  const t = useTranslations('InventoryReports');
  const pages = Math.max(1, Math.ceil(page.total / MOVEMENT_PAGE_SIZE));

  return (
    <div>
      <table className="w-full text-left text-md">
        <thead className="text-muted-foreground">
          <tr>
            <th className="pb-xs font-medium">{t('columns.date')}</th>
            <th className="pb-xs font-medium">{t('columns.item')}</th>
            <th className="pb-xs font-medium">{t('columns.type')}</th>
            <th className="pb-xs font-medium">{t('columns.quantity')}</th>
          </tr>
        </thead>
        <tbody>
          {page.rows.map(row => (
            <tr key={row.id} className="border-t border-border">
              <td className="py-xs">{row.effectiveDate}</td>
              <td className="py-xs">
                <span className="font-medium text-foreground">{row.name}</span>
                {row.variant && (
                  <span className="text-muted-foreground"> {row.variant}</span>
                )}
                <div className="text-sm text-muted-foreground">{row.code}</div>
              </td>
              <td className="py-xs">{t(`movementType.${row.movementType}`)}</td>
              <td className="py-xs">
                <span>
                  {row.quantity > 0 ? `+${row.quantity}` : row.quantity}
                </span>{' '}
                <span className="text-muted-foreground">{row.unit}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {pages > 1 && (
        <nav className="mt-md flex items-center gap-md text-md">
          {page.page > 1 && (
            <Link
              href={reportHref('movements', { ...filter, page: page.page - 1 })}
            >
              {t('paging.previous')}
            </Link>
          )}
          <span className="text-muted-foreground">
            {t('paging.pageOf', { page: page.page, pages })}
          </span>
          {page.page < pages && (
            <Link
              href={reportHref('movements', { ...filter, page: page.page + 1 })}
            >
              {t('paging.next')}
            </Link>
          )}
        </nav>
      )}
    </div>
  );
};
