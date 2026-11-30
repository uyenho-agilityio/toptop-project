import { setRequestLocale } from 'next-intl/server';
import { SignInPanel } from '@/components/commons';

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
    <main className="bg-background text-foreground flex min-h-screen items-center justify-center p-6">
      <SignInPanel error={typeof error === 'string' ? error : undefined} />
    </main>
  );
};

export default SignInPage;
