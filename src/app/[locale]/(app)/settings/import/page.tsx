import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ImportFile } from '@/components';
import { hasPermission, loadShopsForUser, requireAccess } from '@/server';

type ImportPageProps = {
  params: Promise<{ locale: string }>;
};

// Imports a platform report file (T-37): Admin only. For anyone else the page does
// not exist. The shops are read on the server; the file is read in the browser.
const ImportPage = async ({ params }: ImportPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await requireAccess();
  if (!(await hasPermission(access, 'admin'))) notFound();
  const shops = await loadShopsForUser(access.session.user.id);

  return (
    <div className="flex justify-center">
      <ImportFile shops={shops} />
    </div>
  );
};

export default ImportPage;
