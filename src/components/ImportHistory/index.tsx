import { useLocale, useTranslations } from 'next-intl';
import { Card, Heading, Text } from '@/components/commons';
import { APP_TIME_ZONE, IMPORT_PATH } from '@/constants';
import { Link } from '@/i18n';
import type { ImportBatchView, ImportHistoryPage } from '@/types';
import { cn } from '@/utils';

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
            <table className="w-full text-sm">
              <thead className="bg-background text-muted-foreground text-left text-xs">
                <tr className="border-border border-b">
                  <th scope="col" className="px-lg py-md font-medium">
                    {t('columns.when')}
                  </th>
                  <th scope="col" className="px-lg py-md font-medium">
                    {t('columns.kind')}
                  </th>
                  <th scope="col" className="px-lg py-md font-medium">
                    {t('columns.shop')}
                  </th>
                  <th scope="col" className="px-lg py-md font-medium">
                    {t('columns.file')}
                  </th>
                  <th scope="col" className="px-lg py-md font-medium">
                    {t('columns.rows')}
                  </th>
                  <th scope="col" className="px-lg py-md font-medium">
                    {t('columns.importedBy')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {page.batches.map(batch => (
                  <tr
                    key={batch.id}
                    className="border-border align-top border-b last:border-b-0"
                  >
                    <td className="text-muted-foreground px-lg py-md whitespace-nowrap tabular-nums">
                      {formatWhen(batch.createdAt, locale)}
                    </td>
                    <td className="px-lg py-md">
                      {t(`kinds.${batch.fileKind}`)}
                    </td>
                    <td className="px-lg py-md">
                      <span className="block truncate" title={batch.shopName}>
                        {batch.shopName}
                      </span>
                    </td>
                    <td className="px-lg py-md">
                      <span
                        className="block max-w-xs truncate font-medium"
                        title={batch.fileName}
                      >
                        {batch.fileName}
                      </span>
                    </td>
                    <td className="px-lg py-md tabular-nums">
                      <CountsText batch={batch} t={t} />
                    </td>
                    <td className="px-lg py-md">
                      <ImporterName batch={batch} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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

      <nav className="flex items-center justify-between gap-md">
        {page.page > 1 ? (
          <Link href={pageHref(page.page - 1)} className={linkButtonClass}>
            {t('previous')}
          </Link>
        ) : (
          <span />
        )}
        <Text size="sm" className="text-muted-foreground tabular-nums">
          {t('pageLabel', { page: page.page })}
        </Text>
        {page.hasNext ? (
          <Link href={pageHref(page.page + 1)} className={linkButtonClass}>
            {t('next')}
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </section>
  );
};

// A link that looks like a text button, same height as the controls around it.
const linkButtonClass =
  'inline-flex h-control-md items-center rounded-md px-md text-sm font-medium text-primary-text transition-colors hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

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

// Keeps the page in the link to another page of the history.
const pageHref = (page: number) => ({
  pathname: IMPORT_PATH,
  query: { page: String(page) },
});
