import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { AcceptInvitation } from '.';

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

const TOKEN = 'tok_abc-123';

describe('AcceptInvitation', () => {
  it('should ask a signed-out visitor to sign in with Google and come back to this invitation', async () => {
    const fetchMock = mockFetch(
      Response.json({
        url: 'https://accounts.google.com/auth',
        redirect: true,
      }),
    );
    renderWithIntl(<AcceptInvitation token={TOKEN} isSignedIn={false} />);

    expect(
      screen.queryByRole('button', { name: 'Accept invitation' }),
    ).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Sign in with Google' }),
    );

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      provider: 'google',
      callbackURL: '/invite/tok_abc-123',
      errorCallbackURL: '/sign-in',
    });
    expect(assign).toHaveBeenCalledWith('https://accounts.google.com/auth');
  });

  it('should accept the invitation for a signed-in person and go to the home page', async () => {
    const fetchMock = mockFetch(Response.json({ businessId: 'biz-a' }));
    renderWithIntl(<AcceptInvitation token={TOKEN} isSignedIn />);

    await userEvent.click(
      screen.getByRole('button', { name: 'Accept invitation' }),
    );

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/invitations/accept');
    expect(JSON.parse(init.body)).toEqual({ token: TOKEN });
    expect(assign).toHaveBeenCalledWith('/');
  });

  it.each([
    [
      403,
      'This invitation was sent to another email address. Sign in with the Google account that received it.',
    ],
    [409, 'Your account already belongs to a Business. Contact an Admin.'],
    [404, 'This invitation link is not valid. Ask an Admin for a new one.'],
    [423, 'This account is locked. Contact an Admin.'],
    [429, 'Too many attempts. Wait a minute and try again.'],
    [500, 'Something went wrong. Please try again.'],
  ])(
    'should show the message for a refusal with HTTP %i',
    async (status, message) => {
      mockFetch(new Response('{}', { status }));
      renderWithIntl(<AcceptInvitation token={TOKEN} isSignedIn />);

      await userEvent.click(
        screen.getByRole('button', { name: 'Accept invitation' }),
      );

      expect(await screen.findByRole('alert')).toHaveTextContent(message);
      expect(assign).not.toHaveBeenCalled();
    },
  );
});
