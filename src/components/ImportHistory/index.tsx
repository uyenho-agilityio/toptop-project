import { useLocale, useTranslations } from 'next-intl';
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
import { APP_TIME_ZONE } from '@/constants';
import type { ImportBatchView, ImportHistoryPage } from '@/types';
import { cn, formatPeriod } from '@/utils';

type ImportHistoryProps = {
  /** The imports of one page, from the server, newest first. */
  page: ImportHistoryPage;
  className?: string;
};

// The import history under the import steps (T-38, spec m2-import-entry): time, data
// type, shop, file, row counts and who imported. A table on desktop, stacked cards
// below `md`. Paging is plain links, so the page works without client code.
export const ImportHistory = ({ page, className }: ImportHistoryProps) => {
  const t = useTranslations('ImportHistory');
  const locale = useLocale();

  return (
    <section
      id="import-history"
      className={cn('flex flex-col gap-md', className)}
    >
      <header className="flex flex-col gap-xs">
        <Heading level={2}>{t('title')}</Heading>
        <Text size="sm" className="text-muted-foreground">
          {t('description')}
        </Text>
      </header>

      {page.batches.length === 0 ? (
        <Card className="flex flex-col items-center p-2xl text-center">
          <Text className="text-muted-foreground">{t('empty')}</Text>
        </Card>
      ) : (
        <>
          <Card className="hidden overflow-hidden p-0 md:block">
            <Table className="w-full text-sm">
              <TableHead className="bg-background text-muted-foreground text-left text-xs">
                <TableRow className="border-border border-b">
                  <TableHeaderCell
                    scope="col"
                    className="px-lg py-md font-medium"
                  >
                    {t('columns.when')}
                  </TableHeaderCell>
                  <TableHeaderCell
                    scope="col"
                    className="px-lg py-md font-medium"
                  >
                    {t('columns.kind')}
                  </TableHeaderCell>
                  <TableHeaderCell
                    scope="col"
                    className="px-lg py-md font-medium"
                  >
                    {t('columns.shop')}
                  </TableHeaderCell>
                  <TableHeaderCell
                    scope="col"
                    className="px-lg py-md font-medium"
                  >
                    {t('columns.period')}
                  </TableHeaderCell>
                  <TableHeaderCell
                    scope="col"
                    className="px-lg py-md font-medium"
                  >
                    {t('columns.file')}
                  </TableHeaderCell>
                  <TableHeaderCell
                    scope="col"
                    className="px-lg py-md font-medium"
                  >
                    {t('columns.rows')}
                  </TableHeaderCell>
                  <TableHeaderCell
                    scope="col"
                    className="px-lg py-md font-medium"
                  >
                    {t('columns.importedBy')}
                  </TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {page.batches.map(batch => (
                  <TableRow
                    key={batch.id}
                    className="border-border align-top border-b last:border-b-0"
                  >
                    <TableCell className="text-muted-foreground px-lg py-md whitespace-nowrap tabular-nums">
                      {formatWhen(batch.createdAt, locale)}
                    </TableCell>
                    <TableCell className="px-lg py-md">
                      {t(`kinds.${batch.fileKind}`)}
                    </TableCell>
                    <TableCell className="px-lg py-md">
                      <span className="block truncate" title={batch.shopName}>
                        {batch.shopName}
                      </span>
                    </TableCell>
                    <TableCell className="px-lg py-md whitespace-nowrap tabular-nums">
                      <PeriodText batch={batch} />
                    </TableCell>
                    <TableCell className="px-lg py-md">
                      <span
                        className="block max-w-xs truncate font-medium"
                        title={batch.fileName}
                      >
                        {batch.fileName}
                      </span>
                    </TableCell>
                    <TableCell className="px-lg py-md tabular-nums">
                      <CountsText batch={batch} t={t} />
                    </TableCell>
                    <TableCell className="px-lg py-md">
                      <ImporterName batch={batch} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          <ul className="flex flex-col gap-md md:hidden">
            {page.batches.map(batch => (
              <li key={batch.id}>
                <Card className="flex flex-col gap-sm p-lg">
                  <Text
                    size="xs"
                    className="text-muted-foreground tabular-nums"
                  >
                    {formatWhen(batch.createdAt, locale)}
                  </Text>
                  <span className="font-medium">
                    {t(`kinds.${batch.fileKind}`)}
                  </span>
                  <span className="block truncate" title={batch.shopName}>
                    {batch.shopName}
                  </span>
                  <PeriodText batch={batch} />
                  <span
                    className="block truncate font-medium"
                    title={batch.fileName}
                  >
                    {batch.fileName}
                  </span>
                  <CountsText batch={batch} t={t} />
                  <ImporterName batch={batch} />
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}

      <InventoryPagination paging={page.paging} />
    </section>
  );
};

type Translate = ReturnType<typeof useTranslations<'ImportHistory'>>;

const CountsText = ({ batch, t }: { batch: ImportBatchView; t: Translate }) => (
  <span>
    {t('counts', {
      total: batch.totalRows,
      new: batch.newRows,
      updated: batch.updatedRows,
      unchanged: batch.unchangedRows,
    })}
  </span>
);

// The period the file covers; a dash when the kind has none or the batch predates it (T-148).
const PeriodText = ({ batch }: { batch: ImportBatchView }) => (
  <span>{formatPeriod(batch.period) ?? '—'}</span>
);

const ImporterName = ({ batch }: { batch: ImportBatchView }) => (
  <div className="flex min-w-0 flex-col">
    <span className="font-medium">{batch.importedByName}</span>
    <span className="text-muted-foreground text-xs break-all">
      {batch.importedByEmail}
    </span>
  </div>
);

const formatWhen = (iso: string, locale: string) =>
  new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    timeZone: APP_TIME_ZONE,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
