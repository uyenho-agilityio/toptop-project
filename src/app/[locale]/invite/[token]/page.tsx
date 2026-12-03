import { setRequestLocale } from 'next-intl/server';
import { AcceptInvitation, LanguageSwitch, ThemeToggle } from '@/components';
import { getSession } from '@/server';

type InvitePageProps = {
  params: Promise<{ locale: string; token: string }>;
};

// The invitation link (T-12). Outside the app shell: the invitee is not a
// member yet, so the (app) pages would send them to the no-access page.
const InvitePage = async ({ params }: InvitePageProps) => {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const session = await getSession();

  return (
    <main className="bg-background text-foreground relative flex min-h-screen items-center justify-center p-xl">
      <div className="absolute top-4 right-4 flex items-center gap-sm">
        <ThemeToggle />
        <LanguageSwitch />
      </div>
      <AcceptInvitation token={token} isSignedIn={Boolean(session)} />
    </main>
  );
};

export default InvitePage;
