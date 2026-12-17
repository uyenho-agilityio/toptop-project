import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import {
  ImportFile,
  ImportHistory,
  ImportTabs,
  ImportTemplates,
} from '@/components';
import { importHistorySearchSchema, importTabSearchSchema } from '@/schemas';
import {
  hasPermission,
  loadImportHistory,
  loadShopsForUser,
  requireAccess,
} from '@/server';

type ImportPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// Imports a platform report file (T-37), offers the template files (T-39) and shows the
// import history (T-38): Admin only. For anyone else the page does not exist. The three
// parts are tabs of one page (`tab` in the URL), so only the open one is read and drawn.
// The shops are read on the server; the file is read in the browser. A bad page number
// in the URL is ignored.
const ImportPage = async ({ params, searchParams }: ImportPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await requireAccess();
  if (!(await hasPermission(access, 'admin'))) notFound();
  const query = await searchParams;
  const { tab } = importTabSearchSchema.parse(query);

  const shops =
    tab === 'import' ? await loadShopsForUser(access.session.user.id) : [];
  const historySearch = importHistorySearchSchema.safeParse(query).data;
  const history =
    tab === 'history'
      ? await loadImportHistory(access.session.user.id, {
          page: historySearch?.page,
          pageSize: historySearch?.pageSize,
        })
      : null;

  return (
    <div className="flex justify-center">
      <div className="flex w-full max-w-5xl flex-col">
        <ImportTabs active={tab} />
        {tab === 'import' && <ImportFile shops={shops} />}
        {tab === 'templates' && <ImportTemplates />}
        {tab === 'history' && history && <ImportHistory page={history} />}
      </div>
    </div>
  );
};

export default ImportPage;
