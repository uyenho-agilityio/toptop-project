import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ImportFile, ImportHistory, ImportTemplates } from '@/components';
import { importHistorySearchSchema } from '@/schemas';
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
// import history (T-38): Admin only. For anyone else the page does not exist. The shops are read on the server;
// the file is read in the browser. A bad page number in the URL is ignored.
const ImportPage = async ({ params, searchParams }: ImportPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await requireAccess();
  if (!(await hasPermission(access, 'admin'))) notFound();
  const shops = await loadShopsForUser(access.session.user.id);

  const parsed = importHistorySearchSchema.safeParse(await searchParams);
  const history = await loadImportHistory(
    access.session.user.id,
    parsed.success ? { page: parsed.data.page } : {},
  );

  return (
    <div className="flex justify-center">
      <div className="flex w-full max-w-5xl flex-col gap-xl">
        <ImportFile shops={shops} />
        <ImportTemplates />
        <ImportHistory page={history} />
      </div>
    </div>
  );
};

export default ImportPage;
