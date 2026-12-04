import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ManualEntryForm } from '@/components';
import { hasPermission, loadShopsForUser, requireAccess } from '@/server';

type ManualEntryPageProps = {
  params: Promise<{ locale: string }>;
};

// Adds one record by hand (T-40): Admin only. For anyone else the page does not
// exist. The shops are read on the server; the record is saved through the API.
const ManualEntryPage = async ({ params }: ManualEntryPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await requireAccess();
  if (!(await hasPermission(access, 'admin'))) notFound();
  const shops = await loadShopsForUser(access.session.user.id);

  return (
    <div className="flex justify-center">
      <ManualEntryForm shops={shops} />
    </div>
  );
};

export default ManualEntryPage;
