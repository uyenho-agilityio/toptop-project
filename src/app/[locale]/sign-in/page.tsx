import { setRequestLocale } from 'next-intl/server';
import { LanguageSwitch, SignInPanel, ThemeToggle } from '@/components';
import { getDevAccounts } from '@/server';

type SignInPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string | string[] }>;
};

// Outside the app shell: a signed-out visitor sees only this panel. The dev
// account list (T-134) is read on the server, so it is empty in production.
const SignInPage = async ({ params, searchParams }: SignInPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const { error } = await searchParams;

  return (
    <main className="bg-background text-foreground relative flex min-h-screen items-center justify-center p-xl">
      <div className="absolute top-4 right-4 flex items-center gap-sm">
        <ThemeToggle />
        <LanguageSwitch />
      </div>
      <SignInPanel
        error={typeof error === 'string' ? error : undefined}
        devAccounts={getDevAccounts()}
      />
    </main>
  );
};

export default SignInPage;
