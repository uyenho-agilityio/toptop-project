import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ShopManager } from '@/components';
import { parseConnectionNotice } from '@/utils';
import {
  getServerEnv,
  hasPermission,
  loadShopsForUser,
  requireAccess,
} from '@/server';

type ShopsPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ connection?: string; shop?: string }>;
};

// The shops of the Business (T-30): Admin only. For anyone else the page does not
// exist. The list is read on the server; changes go through the shop API. A
// returned authorization (T-31A) comes back here with a notice in the address.
const ShopsPage = async ({ params, searchParams }: ShopsPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await requireAccess();
  if (!(await hasPermission(access, 'admin'))) notFound();

  const { connection, shop } = await searchParams;
  const shops = await loadShopsForUser(access.session.user.id);
  const kind = parseConnectionNotice(connection);
  const shopName = shops.find(item => item.id === shop)?.name;

  return (
    <div className="flex justify-center">
      <ShopManager
        initialShops={shops}
        isConnectionAvailable={
          (getServerEnv().PLATFORM_CONNECTION_MODE ?? 'off') !== 'off'
        }
        notice={kind ? { kind, shopId: shop, shopName } : undefined}
      />
    </div>
  );
};

export default ShopsPage;
