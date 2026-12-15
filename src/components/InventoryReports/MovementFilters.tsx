import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { STOCK_MOVEMENT_TYPES } from '@/constants';
import type { MovementFilter } from '@/types';
import { reportHref } from './report-href';

type MovementFiltersProps = {
  filter: MovementFilter;
};

const inputClass =
  'rounded-md border border-border bg-background px-sm py-xs text-md text-foreground';

// The filters of the movement history (T-75, AC4): type chips, then the item search and the
// date range in a plain GET form, so the page keeps its URL.
export const MovementFilters = ({ filter }: MovementFiltersProps) => {
  const t = useTranslations('InventoryReports');
  const chipClass = (isActive: boolean) =>
    `rounded-full border px-sm py-xs text-sm ${
      isActive
        ? 'border-primary font-semibold text-foreground'
        : 'border-border text-muted-foreground'
    }`;

  return (
    <div className="mb-md flex flex-col gap-sm">
      <nav className="flex flex-wrap gap-xs">
        <Link
          href={reportHref('movements', {
            ...filter,
            type: undefined,
            page: 1,
          })}
          className={chipClass(!filter.type)}
        >
          {t('filters.all')}
        </Link>
        {STOCK_MOVEMENT_TYPES.map(type => (
          <Link
            key={type}
            href={reportHref('movements', { ...filter, type, page: 1 })}
            className={chipClass(filter.type === type)}
          >
            {t(`movementType.${type}`)}
          </Link>
        ))}
      </nav>
      <form
        method="get"
        action="/inventory"
        className="flex flex-wrap items-end gap-sm"
      >
        <input type="hidden" name="view" value="reports" />
        <input type="hidden" name="section" value="movements" />
        {filter.type && <input type="hidden" name="type" value={filter.type} />}
        <label className="flex flex-col gap-xs text-sm text-muted-foreground">
          {t('filters.item')}
          <input
            name="q"
            defaultValue={filter.q ?? ''}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-xs text-sm text-muted-foreground">
          {t('filters.from')}
          <input
            type="date"
            name="from"
            defaultValue={filter.from ?? ''}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-xs text-sm text-muted-foreground">
          {t('filters.to')}
          <input
            type="date"
            name="to"
            defaultValue={filter.to ?? ''}
            className={inputClass}
          />
        </label>
        <button
          type="submit"
          className="rounded-md bg-primary px-md py-xs text-md text-primary-foreground"
        >
          {t('filters.apply')}
        </button>
        <Link
          href={reportHref('movements')}
          className="text-md text-muted-foreground underline"
        >
          {t('filters.clear')}
        </Link>
      </form>
    </div>
  );
};
