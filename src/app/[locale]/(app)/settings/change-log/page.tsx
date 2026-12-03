import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ChangeLog } from '@/components';
import { changeLogSearchSchema } from '@/schemas';
import { hasPermission, loadChangeLog, requireAccess } from '@/server';

type ChangeLogPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// The data change log (T-08, Q-LOG-1): Admin only. For anyone else the page does
// not exist. Filters and the page number come from the URL, and a bad value is
// ignored rather than shown as an error.
const ChangeLogPage = async ({ params, searchParams }: ChangeLogPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await requireAccess();
  if (!(await hasPermission(access, 'admin'))) notFound();

  const parsed = changeLogSearchSchema.safeParse(await searchParams);
  const search = parsed.success ? parsed.data : {};
  const filter = {
    recordType: search.type,
    from: search.from,
    to: search.to,
    page: search.page,
  };
  const page = await loadChangeLog(access.session.user.id, filter);

  return (
    <div className="flex justify-center">
      <div className="flex w-full max-w-5xl flex-col">
        <ChangeLog page={page} filter={filter} />
      </div>
    </div>
  );
};

export default ChangeLogPage;
