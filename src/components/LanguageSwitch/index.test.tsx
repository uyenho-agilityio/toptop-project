import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { LanguageSwitch } from '.';

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
const replace = vi.fn();

// The Next.js router and the browser location are the external boundaries;
// next-intl runs for real.
vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => router,
  usePathname: () => '/sales',
}));

const stubLocation = (search: string, hash = '') =>
  vi.stubGlobal('location', {
    ...window.location,
    pathname: '/sales',
    search,
    hash,
    replace,
  });

beforeEach(() => {
  replace.mockClear();
  router.replace.mockClear();
  router.push.mockClear();
  stubLocation('?period=weekly');
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('LanguageSwitch', () => {
  it('should offer Vietnamese while the app is in English', () => {
    renderWithIntl(<LanguageSwitch />, 'en');

    expect(
      screen.getByRole('button', { name: 'Switch language' }),
    ).toHaveTextContent('VI');
  });

  it('should offer English while the app is in Vietnamese', () => {
    renderWithIntl(<LanguageSwitch />, 'vi');

    expect(
      screen.getByRole('button', { name: 'Đổi ngôn ngữ' }),
    ).toHaveTextContent('EN');
  });

  // A full page load: the middleware stores the language in the NEXT_LOCALE
  // cookie and redirects to the URL without the prefix, the inline script
  // keeps the theme and colors, and no page stays cached in the old language.
  it('should reload the same page and query in the other language', async () => {
    renderWithIntl(<LanguageSwitch />, 'en');

    await userEvent.click(
      screen.getByRole('button', { name: 'Switch language' }),
    );

    expect(replace).toHaveBeenCalledExactlyOnceWith('/vi/sales?period=weekly');
    expect(router.replace).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('should keep the hash of the page', async () => {
    stubLocation('?period=weekly', '#top');
    renderWithIntl(<LanguageSwitch />, 'en');

    await userEvent.click(
      screen.getByRole('button', { name: 'Switch language' }),
    );

    expect(replace).toHaveBeenCalledWith('/vi/sales?period=weekly#top');
  });

  it('should switch back to English from Vietnamese', async () => {
    renderWithIntl(<LanguageSwitch />, 'vi');

    await userEvent.click(screen.getByRole('button', { name: 'Đổi ngôn ngữ' }));

    expect(replace).toHaveBeenCalledWith('/en/sales?period=weekly');
  });
});
