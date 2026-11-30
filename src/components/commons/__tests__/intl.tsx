import { render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import type { ShellViewer } from '@/types';
import en from '../../../i18n/messages/en.json';
import vi from '../../../i18n/messages/vi.json';

// Test helpers for the shared components.

export const renderWithIntl = (ui: ReactNode, locale: 'en' | 'vi' = 'en') =>
  render(
    <NextIntlClientProvider
      locale={locale}
      messages={locale === 'en' ? en : vi}
    >
      {ui}
    </NextIntlClientProvider>,
  );

export const adminViewer: ShellViewer = {
  role: 'admin',
  modules: [],
  business: { name: 'Hoa Mai Store' },
  shops: [{ name: 'Hoa Mai TikTok' }, { name: 'Hoa Mai Shopee' }],
  user: { name: 'Lan Nguyen', email: 'lan@example.com' },
};

export const userViewer = (modules: string[]): ShellViewer => ({
  ...adminViewer,
  role: 'user',
  modules,
  user: { name: 'Minh Tran', email: 'minh@example.com' },
});
