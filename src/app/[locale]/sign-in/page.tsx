import { setRequestLocale } from 'next-intl/server';
import { LanguageSwitch, SignInPanel, ThemeToggle } from '@/components';

type SignInPageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string | string[] }>;
};

// Outside the app shell: a signed-out visitor sees only this panel.
const SignInPage = async ({ params, searchParams }: SignInPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const { error } = await searchParams;

  return (
    <main className="bg-page text-foreground relative isolate flex min-h-screen items-center justify-center overflow-hidden p-xl">
      {/* Decoration only: the brand gradient fills the whole screen, softened,
          behind the form, which keeps its own surface so the text never sits on the gradient. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-(image:--gradient-brand) opacity-30"
      />
      <div className="absolute top-lg right-lg flex items-center gap-sm">
        <ThemeToggle />
        <LanguageSwitch />
      </div>
      <SignInPanel error={typeof error === 'string' ? error : undefined} />
    </main>
  );
};

export default SignInPage;
