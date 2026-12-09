import { getTranslations, setRequestLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { LanguageSwitch, NoAccessNotice, ThemeToggle } from '@/components';
import { getAccess, getPendingInvitation, signOut } from '@/server';
import { accessRedirect } from '@/utils';

type NoAccessPageProps = {
  params: Promise<{ locale: string }>;
};

// Outside the app shell: a signed-in person without access sees only this
// notice (T-10, Q-SYS-2). Signed out -> sign-in, allowed -> home. A person
// with a pending invitation sees the invitation notice instead (T-12).
const NoAccessPage = async ({ params }: NoAccessPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await getAccess();
  const target = accessRedirect({
    status: access.status,
    isNoAccessPage: true,
  });
  if (target) redirect(target);
  const pending = await getPendingInvitation(access);
  const t = await getTranslations('NoAccess');
  const tPending = await getTranslations('PendingInvite');
  const tSignOut = await getTranslations('SignOut');

  return (
    <main className="bg-page text-foreground relative flex min-h-screen items-center justify-center p-xl">
      <div className="absolute top-4 right-4 flex items-center gap-sm">
        <ThemeToggle />
        <LanguageSwitch />
      </div>
      <NoAccessNotice
        title={pending ? tPending('title') : t('title')}
        body={
          pending
            ? tPending('body', { business: pending.businessName })
            : t('body')
        }
        signOutLabel={tSignOut('button')}
        signOutAction={signOut}
      />
    </main>
  );
};

export default NoAccessPage;
