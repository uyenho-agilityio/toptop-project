import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Text } from '@/components/commons';
import {
  REPORT_SECTIONS,
  type ReportSection,
  type SlowMovingWindowDays,
} from '@/constants';
import type {
  InventoryStockAge,
  MovementFilter,
  MovementPage,
  StockListRow,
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
  /** The rows of the low, out or slow-moving list (loaded for those sections only). */
  rows: StockListRow[];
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
  rows,
  stockAge,
  movements,
  filter,
}: InventoryReportsProps) => {
  const t = useTranslations('InventoryReports');
  const isList = section === 'low' || section === 'out' || section === 'slow';
  const isEmpty = isList
    ? rows.length === 0
    : section === 'age'
      ? !stockAge ||
        stockAge.totals.under30 +
          stockAge.totals.from30to90 +
          stockAge.totals.over90 ===
          0
      : !movements || movements.rows.length === 0;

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

      {section === 'slow' && (
        <Text variant="muted">{t('slowHint', { days: windowDays })}</Text>
      )}
      {section === 'movements' && <MovementFilters filter={filter} />}

      {isEmpty ? (
        <Text>{t(`empty.${section}`)}</Text>
      ) : section === 'age' && stockAge ? (
        <StockAgeTable stockAge={stockAge} />
      ) : section === 'movements' && movements ? (
        <MovementTable page={movements} filter={filter} />
      ) : (
        <StockListTable rows={rows} isSlow={section === 'slow'} />
      )}
    </section>
  );
};
