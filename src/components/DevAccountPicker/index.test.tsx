import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { DevAccountPicker } from '.';

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));

// The Next.js router is the external boundary; next-intl runs for real.
vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => router,
  usePathname: () => '/',
}));

const accounts = [
  {
    email: 'sysadmin@toptop.test',
    name: 'System Admin',
    role: 'system_admin' as const,
    businessName: null,
  },
  {
    email: 'minh@moc-mac.test',
    name: 'Trần Minh',
    role: 'user' as const,
    businessName: 'Mộc Mạc',
  },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  router.push.mockReset();
});

describe('DevAccountPicker', () => {
  it('should render nothing when there are no sample accounts', () => {
    const { container } = renderWithIntl(<DevAccountPicker accounts={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('should list each sample account with its name, role and Business', () => {
    renderWithIntl(<DevAccountPicker accounts={accounts} />);

    expect(
      screen.getByRole('button', { name: /System Admin/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Trần Minh/ })).toHaveTextContent(
      'Mộc Mạc',
    );
  });

  it('should sign in as the chosen account and go to the home page', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    renderWithIntl(<DevAccountPicker accounts={accounts} />);

    await userEvent.click(screen.getByRole('button', { name: /Trần Minh/ }));

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      email: 'minh@moc-mac.test',
    });
    expect(router.push).toHaveBeenCalledWith('/');
  });

  it('should show a generic message when the sign-in fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('{}', { status: 404 })),
    );
    renderWithIntl(<DevAccountPicker accounts={accounts} />);

    await userEvent.click(screen.getByRole('button', { name: /Trần Minh/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Sample sign-in failed. Please try again.',
    );
    expect(router.push).not.toHaveBeenCalled();
  });
});
