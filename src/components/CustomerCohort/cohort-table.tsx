import { useTranslations } from 'next-intl';
import { COHORT_WINDOW_DAYS } from '@/constants';
import type { CohortRow } from '@/utils';

type CohortTableProps = {
  rows: CohortRow[];
  /** The label of the first column of each row: a month, a product or a platform. */
  rowLabel: (row: CohortRow) => string;
  caption: string;
};

const formatRate = (rate: number | null) =>
  rate === null ? null : `${(rate * 100).toFixed(1)}%`;

// One cohort table: the repeat rate at each window. Little data is greyed with its label.
export const CohortTable = ({ rows, rowLabel, caption }: CohortTableProps) => {
  const t = useTranslations('CustomerCohort');
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="text-left text-muted-foreground">
          <th className="px-md py-sm font-medium">{t('month')}</th>
          <th className="px-md py-sm font-medium">{t('buyers')}</th>
          {COHORT_WINDOW_DAYS.map(days => (
            <th key={days} className="px-md py-sm font-medium">
              {t('window', { days })}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(row => (
          <tr
            key={row.month}
            className={
              row.littleData ? 'text-muted-foreground' : 'text-foreground'
            }
          >
            <td className="px-md py-sm">{rowLabel(row)}</td>
            <td className="px-md py-sm">
              {row.buyers}
              {row.littleData && (
                <span className="ml-sm text-xs">{t('littleData')}</span>
              )}
            </td>
            {COHORT_WINDOW_DAYS.map(days => {
              const rate = formatRate(row.windows[days].rate);
              return (
                <td key={days} className="px-md py-sm">
                  {rate ?? t('notYet')}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
};
