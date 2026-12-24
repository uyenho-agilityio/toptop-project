'use client';

import { useTranslations } from 'next-intl';
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import {
  Card,
  Heading,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Text,
} from '@/components/commons';
import { InventoryPagination } from '@/components/InventoryPagination';
import { GrowthMatrixTooltip } from './GrowthMatrixTooltip';
import type { GrowthMatrixPage, MatrixQuadrant } from '@/types';

type GrowthMatrixProps = {
  page: GrowthMatrixPage;
};

const QUADRANTS: readonly MatrixQuadrant[] = [
  'star',
  'cash_cow',
  'question_mark',
  'review',
];

const percentOf = (value: number) => `${Math.round(value * 100)}%`;

// The growth and margin matrix (T-142, spec Q-SAL-8): one dot per SKU, growth against the previous
// period, net margin, sized by revenue. The split lines are 0% growth and the margin target. The
// items that cannot be plotted are listed apart, one page at a time (list-pagination rule).
export const GrowthMatrix = ({ page }: GrowthMatrixProps) => {
  const t = useTranslations('GrowthMatrix');

  return (
    <Card className="flex flex-col gap-md p-lg">
      <div className="flex flex-col gap-xs">
        <Heading level={2}>{t('title')}</Heading>
        <Text className="text-sm text-muted-foreground">
          {t('window', {
            from: page.from,
            to: page.to,
            previousFrom: page.previousFrom,
            previousTo: page.previousTo,
          })}
        </Text>
        <Text className="text-sm text-muted-foreground">{t('beforeAds')}</Text>
      </div>
      {page.dots.length === 0 ? (
        <Text>{t('empty')}</Text>
      ) : (
        <>
          <ul
            aria-label={t('quadrantsLabel')}
            className="flex flex-wrap gap-md text-sm"
          >
            {QUADRANTS.map(quadrant => (
              <li key={quadrant}>
                {t('quadrantCount', {
                  name: t(`quadrants.${quadrant}`),
                  count: page.dots.filter(dot => dot.quadrant === quadrant)
                    .length,
                })}
              </li>
            ))}
          </ul>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart
                margin={{ top: 16, right: 24, bottom: 16, left: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  type="number"
                  dataKey="growth"
                  name={t('axisGrowth')}
                  tickFormatter={percentOf}
                />
                <YAxis
                  type="number"
                  dataKey="margin"
                  name={t('axisMargin')}
                  tickFormatter={percentOf}
                />
                <ZAxis type="number" dataKey="revenue" range={[60, 600]} />
                <ReferenceLine x={0} stroke="currentColor" />
                <ReferenceLine y={page.marginTarget} stroke="currentColor" />
                <Tooltip content={<GrowthMatrixTooltip />} />
                <Scatter data={page.dots} fill="currentColor" name="SKU" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
      {page.excludedPaging.total > 0 && (
        <div className="flex flex-col gap-sm">
          <Heading level={3}>
            {t('excludedTitle', { count: page.excludedPaging.total })}
          </Heading>
          <Table className="w-full text-sm [&_td]:px-md [&_td]:py-sm [&_th]:px-md [&_th]:py-sm">
            <TableHead>
              <TableRow className="text-left text-muted-foreground">
                <TableHeaderCell scope="col">
                  {t('columns.product')}
                </TableHeaderCell>
                <TableHeaderCell scope="col">
                  {t('columns.reason')}
                </TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {page.excluded.map(row => (
                <TableRow key={`${row.itemId ?? 'unlinked'}-${row.itemName}`}>
                  <TableCell>{row.itemName}</TableCell>
                  <TableCell>{t(`reasons.${row.reason}`)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <InventoryPagination
            paging={page.excludedPaging}
            pageParam="matrixPage"
            pageSizeParam="matrixPageSize"
          />
        </div>
      )}
    </Card>
  );
};
