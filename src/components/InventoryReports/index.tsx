import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Heading, Text } from '@/components/commons';
import { InventoryPagination } from '@/components/InventoryPagination';
import {
  REPORT_SECTIONS,
  type ReportSection,
  type SlowMovingWindowDays,
} from '@/constants';
import type {
  InventoryStockAge,
  MovementFilter,
  MovementPage,
  StockListPage,
} from '@/types';
import { MovementFilters } from './MovementFilters';
import { MovementTable } from './MovementTable';
import { reportHref } from './report-href';
import { StockAgeTable } from './StockAgeTable';
import { StockListTable } from './StockListTable';

type InventoryReportsProps = {
  /** The open section, from the URL. */
  section: ReportSection;
  /** The slow-moving window in days, shown in the slow-moving hint. */
  windowDays: SlowMovingWindowDays;
  /** One page of the low, out or slow-moving list (loaded for those sections only). */
  listPage: StockListPage | null;
  /** The stock-age report (loaded for the age section only). */
  stockAge: InventoryStockAge | null;
  /** The movement history (loaded for the movements section only). */
  movements: MovementPage | null;
  /** The movement filters, read from the URL. */
  filter: MovementFilter;
};

// The Reports tab of the Inventory module (T-75, spec m3-inventory "Overview and analysis").
// One section is open at a time: the stock lists, the stock age, or the movement history.
export const InventoryReports = ({
  section,
  windowDays,
  listPage,
  stockAge,
  movements,
  filter,
}: InventoryReportsProps) => {
  const t = useTranslations('InventoryReports');
  const isEmpty =
    section === 'age'
      ? !stockAge ||
        stockAge.totals.under30 +
          stockAge.totals.from30to90 +
          stockAge.totals.over90 ===
          0
      : section === 'movements'
        ? !movements || movements.paging.total === 0
        : !listPage || listPage.paging.total === 0;

  return (
    <section>
      <nav aria-label={t('title')} className="mb-md flex flex-wrap gap-sm">
        {REPORT_SECTIONS.map(item => (
          <Link
            key={item}
            href={reportHref(item, {}, windowDays)}
            aria-current={item === section ? 'page' : undefined}
            className={`rounded-md border px-sm py-xs text-md ${
              item === section
                ? 'border-primary font-semibold text-foreground'
                : 'border-border text-muted-foreground'
            }`}
          >
            {t(`sections.${item}`)}
          </Link>
        ))}
      </nav>

      <div className="mb-md flex flex-col gap-xs">
        <Heading level={2}>{t(`titles.${section}`)}</Heading>
        <Text variant="muted">
          {section === 'slow'
            ? t('slowHint', { days: windowDays })
            : t(`descriptions.${section}`)}
        </Text>
      </div>
      {section === 'movements' && <MovementFilters filter={filter} />}

      {isEmpty ? (
        <Text>{t(`empty.${section}`)}</Text>
      ) : section === 'age' && stockAge ? (
        <div className="flex flex-col gap-md">
          <StockAgeTable stockAge={stockAge} />
          <InventoryPagination paging={stockAge.paging} />
        </div>
      ) : section === 'movements' && movements ? (
        <MovementTable page={movements} />
      ) : listPage ? (
        <div className="flex flex-col gap-md">
          <StockListTable rows={listPage.rows} isSlow={section === 'slow'} />
          <InventoryPagination paging={listPage.paging} />
        </div>
      ) : null}
    </section>
  );
};
