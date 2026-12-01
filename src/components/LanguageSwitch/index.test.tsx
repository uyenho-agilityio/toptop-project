import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { LanguageSwitch } from '.';

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));

// The Next.js router is the external boundary; next-intl runs for real.
vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => router,
  usePathname: () => '/sales',
}));

beforeEach(() => {
  router.replace.mockClear();
  router.push.mockClear();
  window.history.pushState({}, '', '/sales?period=weekly');
  document.cookie = 'NEXT_LOCALE=; max-age=0; path=/';
});
afterEach(cleanup);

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

  it('should switch to the other language on the same page and query', async () => {
    renderWithIntl(<LanguageSwitch />, 'en');

    await userEvent.click(
      screen.getByRole('button', { name: 'Switch language' }),
    );

    expect(router.replace).toHaveBeenCalledOnce();
    // next-intl always prefixes the target when the language changes; the
    // middleware then redirects to the same URL without the prefix.
    expect(router.replace.mock.calls[0][0]).toBe('/vi/sales?period=weekly');
    expect(router.push).not.toHaveBeenCalled();
    expect(document.cookie).toContain('NEXT_LOCALE=vi');
  });

  it('should keep the hash of the page', async () => {
    window.history.pushState({}, '', '/sales?period=weekly#top');
    renderWithIntl(<LanguageSwitch />, 'en');

    await userEvent.click(
      screen.getByRole('button', { name: 'Switch language' }),
    );

    expect(router.replace.mock.calls[0][0]).toBe('/vi/sales?period=weekly#top');
  });

  it('should switch back to English from Vietnamese', async () => {
    renderWithIntl(<LanguageSwitch />, 'vi');

    await userEvent.click(screen.getByRole('button', { name: 'Đổi ngôn ngữ' }));

    expect(router.replace.mock.calls[0][0]).toBe('/en/sales?period=weekly');
    expect(document.cookie).toContain('NEXT_LOCALE=en');
  });
});
