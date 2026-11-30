import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../../../i18n/messages/en.json';
import { SignInPanel } from '.';

const withIntl = (ui: ReactNode) =>
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      {ui}
    </NextIntlClientProvider>,
  );

const assign = vi.fn();
const originalLocation = window.location;

beforeEach(() => {
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...originalLocation, assign },
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  assign.mockReset();
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: originalLocation,
  });
});

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const clickGoogle = () =>
  userEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));

describe('SignInPanel', () => {
  it('shows the Google button and no message by default', () => {
    withIntl(<SignInPanel />);

    expect(
      screen.getByRole('heading', { name: 'Sign in to TopTop' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Continue with Google' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('tells a Google account with no invitation to contact an Admin', () => {
    withIntl(<SignInPanel error="no_access" />);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'This Google account has no access yet. Contact an Admin to get an invitation.',
    );
  });

  it('shows a generic message for any other sign-in error', () => {
    withIntl(<SignInPanel error="state_mismatch" />);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Sign-in failed. Please try again.',
    );
  });

  it('opens the Google page on click, coming back to the locale home', async () => {
    const fetchMock = mockFetch(
      Response.json({
        url: 'https://accounts.google.com/auth',
        redirect: true,
      }),
    );
    withIntl(<SignInPanel />);

    await clickGoogle();

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({
      provider: 'google',
      callbackURL: '/en',
      errorCallbackURL: '/en/sign-in',
    });
    expect(assign).toHaveBeenCalledWith('https://accounts.google.com/auth');
  });

  it('says to wait when sign-in is over the rate limit', async () => {
    mockFetch(new Response('{}', { status: 429 }));
    withIntl(<SignInPanel />);

    await clickGoogle();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many sign-in attempts. Wait a minute and try again.',
    );
    expect(assign).not.toHaveBeenCalled();
  });

  it('shows the generic message when the request fails', async () => {
    mockFetch(new Response('{}', { status: 500 }));
    withIntl(<SignInPanel />);

    await clickGoogle();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Sign-in failed. Please try again.',
    );
  });
});
