import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Badge,
  Button,
  Card,
  Heading,
  Input,
  Text,
} from '@/components/commons';
import {
  APP_TIME_ZONE,
  CHANGE_LOG_PATH,
  CHANGE_RECORD_TYPES,
} from '@/constants';
import { Link } from '@/i18n';
import type {
  ChangeLogEntryView,
  ChangeLogFilter,
  ChangeLogPage,
  Variant,
} from '@/types';
import { cn } from '@/utils';

type ChangeLogProps = {
  /** The rows of one page, from the server. */
  page: ChangeLogPage;
  /** The filter the page was loaded with, so the form and the links keep it. */
  filter: ChangeLogFilter;
  className?: string;
};

type Translate = ReturnType<typeof useTranslations<'ChangeLog'>>;

// The Admin's change log (T-08): who changed what and when, newest first. The
// filters are a plain GET form, so the page works without client code. A table
// on desktop, stacked cards below `md`; each row opens its changed fields.
export const ChangeLog = ({ page, filter, className }: ChangeLogProps) => {
  const t = useTranslations('ChangeLog');
  const locale = useLocale();

  return (
    <div className={cn('flex flex-col gap-xl', className)}>
      <header className="flex flex-col gap-xs">
        <Heading level={1}>{t('title')}</Heading>
        <Text size="sm" className="text-muted-foreground">
          {t('description')}
        </Text>
      </header>

      <Card className="p-lg">
        <form
          method="get"
          className="flex flex-wrap items-end gap-md"
          aria-label={t('title')}
        >
          <Field id="change-log-type" label={t('filterType')}>
            <div className="relative w-full sm:w-56">
              <select
                id="change-log-type"
                name="type"
                defaultValue={filter.recordType ?? ''}
                className={selectClass}
              >
                <option value="">{t('allTypes')}</option>
                {CHANGE_RECORD_TYPES.map(type => (
                  <option key={type} value={type}>
                    {t(`recordTypes.${type}`)}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="text-muted-foreground pointer-events-none absolute top-1/2 right-md size-icon-sm -translate-y-1/2"
              />
            </div>
          </Field>
          <Field id="change-log-from" label={t('filterFrom')}>
            <Input
              id="change-log-from"
              type="date"
              name="from"
              defaultValue={filter.from ?? ''}
              className="sm:w-44"
            />
          </Field>
          <Field id="change-log-to" label={t('filterTo')}>
            <Input
              id="change-log-to"
              type="date"
              name="to"
              defaultValue={filter.to ?? ''}
              className="sm:w-44"
            />
          </Field>
          <div className="flex items-center gap-sm">
            <Button type="submit">{t('apply')}</Button>
            <Link href={CHANGE_LOG_PATH} className={linkButtonClass}>
              {t('reset')}
            </Link>
          </div>
        </form>
      </Card>

      {page.entries.length === 0 ? (
        <Card className="flex flex-col items-center p-2xl text-center">
          <Text className="text-muted-foreground">{t('empty')}</Text>
        </Card>
      ) : (
        <>
          <Card className="hidden overflow-hidden p-0 md:block">
            <table className="w-full table-fixed text-sm">
              <thead className="bg-background text-muted-foreground text-left text-xs">
                <tr className="border-border border-b">
                  <th scope="col" className="w-44 px-lg py-md font-medium">
                    {t('when')}
                  </th>
                  <th scope="col" className="w-56 px-lg py-md font-medium">
                    {t('who')}
                  </th>
                  <th scope="col" className="w-44 px-md py-md font-medium">
                    {t('action')}
                  </th>
                  <th scope="col" className="px-lg py-md font-medium">
                    {t('record')}
                  </th>
                  <th scope="col" className="w-72 px-lg py-md font-medium">
                    {t('notes')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {page.entries.map(entry => (
                  <tr
                    key={entry.id}
                    className="border-border align-top border-b last:border-b-0"
                  >
                    <td className="text-muted-foreground px-lg py-md whitespace-nowrap tabular-nums">
                      {formatWhen(entry.createdAt, locale)}
                    </td>
                    <td className="px-lg py-md">
                      <ActorName entry={entry} />
                    </td>
                    <td className="px-md py-md">
                      <ActionBadge entry={entry} t={t} />
                    </td>
                    <td className="px-lg py-md">
                      <RecordName entry={entry} t={t} />
                    </td>
                    <td className="px-lg py-md">
                      <Notes entry={entry} t={t} locale={locale} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <ul className="flex flex-col gap-md md:hidden">
            {page.entries.map(entry => (
              <li key={entry.id}>
                <Card className="flex flex-col gap-sm p-lg">
                  <div className="flex items-center justify-between gap-sm">
                    <Text
                      size="xs"
                      className="text-muted-foreground tabular-nums"
                    >
                      {formatWhen(entry.createdAt, locale)}
                    </Text>
                    <ActionBadge entry={entry} t={t} />
                  </div>
                  <ActorName entry={entry} />
                  <RecordName entry={entry} t={t} />
                  <Notes entry={entry} t={t} locale={locale} />
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}

      <nav className="flex items-center justify-between gap-md">
        {page.page > 1 ? (
          <Link
            href={pageHref(filter, page.page - 1)}
            className={linkButtonClass}
          >
            {t('previous')}
          </Link>
        ) : (
          <span />
        )}
        <Text size="sm" className="text-muted-foreground tabular-nums">
          {t('pageLabel', { page: page.page })}
        </Text>
        {page.hasNext ? (
          <Link
            href={pageHref(filter, page.page + 1)}
            className={linkButtonClass}
          >
            {t('next')}
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </div>
  );
};

const selectClass =
  'h-control-md w-full min-w-0 appearance-none rounded-md border border-border bg-background pl-md pr-xl text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

// A link that looks like a text button, same height as the controls around it.
const linkButtonClass =
  'inline-flex h-control-md items-center rounded-md px-md text-sm font-medium text-primary-text transition-colors hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const Field = ({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) => (
  <div className="flex w-full flex-col gap-xs sm:w-auto">
    <label htmlFor={id} className="text-muted-foreground text-xs font-medium">
      {label}
    </label>
    {children}
  </div>
);

const formatWhen = (iso: string, locale: string) =>
  new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    timeZone: APP_TIME_ZONE,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));

const ActorName = ({ entry }: { entry: ChangeLogEntryView }) => (
  <div className="flex min-w-0 flex-col">
    <span className="font-medium">{entry.actorName}</span>
    <span className="text-muted-foreground text-xs break-all">
      {entry.actorEmail}
    </span>
  </div>
);

// The color says what kind of change it was: a removal or a revoke needs
// attention (warning), a new invitation is good (success), the rest is neutral.
const actionVariant: Record<string, Variant> = {
  member_access_changed: 'secondary',
  member_removed: 'warning',
  invitation_created: 'success',
  invitation_revoked: 'warning',
};

const ActionBadge = ({
  entry,
  t,
}: {
  entry: ChangeLogEntryView;
  t: Translate;
}) => {
  const key = entry.action.replace(/\./g, '_');
  const label = t.has(`actions.${key}`) ? t(`actions.${key}`) : entry.action;
  return <Badge variant={actionVariant[key] ?? 'secondary'}>{label}</Badge>;
};

// The record's type, and its name or email when the change carries one, else its id.
const RecordName = ({
  entry,
  t,
}: {
  entry: ChangeLogEntryView;
  t: Translate;
}) => {
  const named =
    entry.after?.name ??
    entry.before?.name ??
    entry.after?.email ??
    entry.before?.email;
  return (
    <div className="flex min-w-0 flex-col">
      <span className="text-muted-foreground text-xs">
        {t(`recordTypes.${entry.recordType}`)}
      </span>
      <span className="font-medium break-all">
        {String(named ?? entry.recordId)}
      </span>
    </div>
  );
};

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

const valueText = (value: unknown, noneText: string, locale: string) => {
  if (value === undefined || value === null) return noneText;
  if (typeof value === 'string' && ISO_TIME.test(value))
    return formatWhen(value, locale);
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};

// The notes column shows what matters at a glance: an invitation's role and
// expiry, or a module and its access level. Other changes show a dash.
const NOTE_FIELDS = ['role', 'expiresAt', 'module', 'level'] as const;

const Notes = ({
  entry,
  t,
  locale,
}: {
  entry: ChangeLogEntryView;
  t: Translate;
  locale: string;
}) => {
  const notes = NOTE_FIELDS.flatMap(field => {
    const value = entry.after?.[field] ?? entry.before?.[field];
    return value === undefined || value === null
      ? []
      : [
          {
            field,
            text:
              field === 'level'
                ? t(`levels.${String(value)}`)
                : valueText(value, '', locale),
          },
        ];
  });

  if (notes.length === 0)
    return <span className="text-muted-foreground">—</span>;

  return (
    <dl className="flex flex-col gap-xs text-sm">
      {notes.map(note => (
        <div key={note.field} className="flex flex-wrap gap-xs">
          <dt className="text-muted-foreground">
            {t(`fields.${note.field}`)}:
          </dt>
          <dd className="font-medium break-all">{note.text}</dd>
        </div>
      ))}
    </dl>
  );
};

// Keeps the filter in the link to another page.
const pageHref = (filter: ChangeLogFilter, page: number) => ({
  pathname: CHANGE_LOG_PATH,
  query: {
    ...(filter.recordType ? { type: filter.recordType } : {}),
    ...(filter.from ? { from: filter.from } : {}),
    ...(filter.to ? { to: filter.to } : {}),
    page: String(page),
  },
});
