import { useTranslations } from 'next-intl';
import { Link } from '@/i18n';
import { SLOW_MOVING_WINDOW_DAYS } from '@/constants';
import { useFormat } from '@/hooks';
import type { InventoryOverview as Overview } from '@/types';
import { FigureTile } from './FigureTile';
import { OpeningStockBulk } from './OpeningStockBulk';

type InventoryOverviewProps = {
  overview: Overview;
  /** The Admin may enter opening stock (T-74, Q-STK-7). */
  canEdit: boolean;
};

// The Inventory overview at the top of the items tab (T-74, spec m3-inventory "Overview and
// analysis"). The figures come from the server; a figure is never negative (P-STK-1), and
// the stock value is left out for a viewer without the Suppliers permission (Q-PERM-1).
export const InventoryOverview = ({
  overview,
  canEdit,
}: InventoryOverviewProps) => {
  const t = useTranslations('InventoryOverview');
  const { formatNumber, formatMoneyCompact } = useFormat();
  const { summary, windowDays, notCountedItems } = overview;

  return (
    <section aria-label={t('title')} className="mb-lg flex flex-col gap-lg">
      <div className="grid grid-cols-1 gap-lg sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <FigureTile
          label={t('products')}
          value={formatNumber(summary.products)}
          explanation={t('explain.products')}
        />
        <FigureTile
          label={t('items')}
          value={formatNumber(summary.items)}
          explanation={t('explain.items')}
        />
        <FigureTile
          label={t('quantity')}
          value={formatNumber(summary.quantity)}
          explanation={t('explain.quantity')}
        />
        <FigureTile
          label={t('lowStock')}
          value={formatNumber(summary.lowStock)}
          explanation={t('explain.lowStock')}
          isWarning={summary.lowStock > 0}
        >
          <Link
            href="/inventory?view=reports&section=low"
            className="text-primary-text text-sm"
          >
            {t('viewList')}
          </Link>
        </FigureTile>
        <FigureTile
          label={t('outOfStock')}
          value={formatNumber(summary.outOfStock)}
          explanation={t('explain.outOfStock')}
          isWarning={summary.outOfStock > 0}
        >
          <Link
            href="/inventory?view=reports&section=out"
            className="text-primary-text text-sm"
          >
            {t('viewList')}
          </Link>
        </FigureTile>
        <FigureTile
          label={t('slowMoving')}
          value={formatNumber(summary.slowMoving)}
          explanation={t('explain.slowMoving')}
        >
          <nav className="flex gap-sm text-sm">
            {SLOW_MOVING_WINDOW_DAYS.map(days => (
              <Link
                key={days}
                href={`/inventory?view=overview&slow=${days}`}
                aria-current={days === windowDays ? 'page' : undefined}
                className={
                  days === windowDays
                    ? 'font-semibold text-foreground'
                    : 'text-muted-foreground'
                }
              >
                {t('windowDays', { days })}
              </Link>
            ))}
          </nav>
          <Link
            href={`/inventory?view=reports&section=slow&slow=${windowDays}`}
            className="text-primary-text text-sm"
          >
            {t('viewList')}
          </Link>
        </FigureTile>
        {summary.stockValue !== null && (
          <FigureTile
            label={t('stockValue')}
            value={formatMoneyCompact(summary.stockValue)}
            explanation={t('explain.stockValue')}
          />
        )}
        <FigureTile
          label={t('beyondStock')}
          value={formatNumber(summary.beyondStockItems)}
          explanation={t('explain.beyondStock')}
          isWarning={summary.beyondStockItems > 0}
        >
          <Link
            href="/inventory?beyond=1"
            className="text-primary-text text-sm"
          >
            {t('resolveBeyond')}
          </Link>
        </FigureTile>
      </div>
      {summary.notCounted > 0 && (
        <OpeningStockBulk
          count={summary.notCounted}
          items={notCountedItems}
          canEdit={canEdit}
        />
      )}
    </section>
  );
};
