import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { BackButton } from './BackButton';

const router = vi.hoisted(() => ({ back: vi.fn(), push: vi.fn() }));

// The Next.js router is the external boundary; next-intl runs for real.
vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => router,
}));

// Sets what `window.history.length` reports, as the browser does.
const setHistoryLength = (length: number) =>
  Object.defineProperty(window.history, 'length', {
    value: length,
    configurable: true,
  });

beforeEach(() => {
  router.back.mockClear();
  router.push.mockClear();
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(window.history, 'length');
});

describe('BackButton', () => {
  it('should go back in history when there is a previous page', async () => {
    setHistoryLength(3);
    renderWithIntl(<BackButton label="Go back" homeHref="/" />);

    await userEvent.click(screen.getByRole('button', { name: 'Go back' }));

    expect(router.back).toHaveBeenCalledOnce();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('should go to home when the page was opened directly', async () => {
    setHistoryLength(1);
    renderWithIntl(<BackButton label="Go back" homeHref="/" />);

    await userEvent.click(screen.getByRole('button', { name: 'Go back' }));

    expect(router.push).toHaveBeenCalledWith('/');
    expect(router.back).not.toHaveBeenCalled();
  });
});
