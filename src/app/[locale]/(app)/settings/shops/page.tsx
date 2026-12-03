import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ShopManager } from '@/components';
import { hasPermission, loadShopsForUser, requireAccess } from '@/server';

type ShopsPageProps = {
  params: Promise<{ locale: string }>;
};

// The shops of the Business (T-30): Admin only. For anyone else the page does not
// exist. The list is read on the server; changes go through the shop API.
const ShopsPage = async ({ params }: ShopsPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await requireAccess();
  if (!(await hasPermission(access, 'admin'))) notFound();

  const shops = await loadShopsForUser(access.session.user.id);

  return (
    <div className="flex justify-center">
      <ShopManager initialShops={shops} />
    </div>
  );
};

export default ShopsPage;
