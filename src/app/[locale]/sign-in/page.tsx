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
    <main className="bg-page text-foreground relative isolate flex min-h-screen items-center justify-center overflow-hidden p-xl">
      {/* Decoration only: the brand gradient as a soft panel behind the form,
          which keeps its own surface so the text never sits on the gradient. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-lg -z-10 rounded-2xl bg-(image:--gradient-brand) opacity-30 sm:inset-2xl"
      />
      <div className="absolute top-lg right-lg flex items-center gap-sm">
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
