import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { Toast } from '@/components';
import { DEFAULT_PRIMARY, DEFAULT_SECONDARY } from '@/constants';
import { routing } from '@/i18n';
import { themeScript } from '@/utils';
import '@/themes/globals.css';

// Inter with the Vietnamese subset, exposed as a variable for `--font-sans`.
const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'TopTop',
};

export const generateStaticParams = () =>
  routing.locales.map(locale => ({ locale }));

type LocaleLayoutProps = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

const LocaleLayout = async ({ children, params }: LocaleLayoutProps) => {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  return (
    // The inline script sets `data-theme` before the first paint, so React
    // must not warn that the attribute differs from the server HTML.
    <html
      lang={locale}
      className={inter.variable}
      data-primary={DEFAULT_PRIMARY}
      data-secondary={DEFAULT_SECONDARY}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <NextIntlClientProvider>
          {children}
          <Toast />
        </NextIntlClientProvider>
      </body>
    </html>
  );
};

export default LocaleLayout;
