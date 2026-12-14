import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { ExpirySettingForm } from '.';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// Answers the window route with 30 days and a save with the day count it was sent.
const mockApi = () => {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      const { warnDays } = JSON.parse(String(init.body));
      return Response.json({ warnDays });
    }
    return Response.json({ warnDays: 30 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('ExpirySettingForm', () => {
  it('should show the current warning window in days', async () => {
    mockApi();

    renderWithIntl(<ExpirySettingForm canChange />);

    expect(await screen.findByRole('spinbutton')).toHaveValue(30);
  });

  it('should save the window the Admin enters', async () => {
    const fetchMock = mockApi();
    const user = userEvent.setup();

    renderWithIntl(<ExpirySettingForm canChange />);
    const input = await screen.findByRole('spinbutton');
    await user.clear(input);
    await user.type(input, '45');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([, init]) =>
            init?.method === 'PUT' &&
            JSON.parse(String(init.body)).warnDays === 45,
        ),
      ).toBe(true),
    );
  });

  it('should let a member read the window but not change it', async () => {
    mockApi();

    renderWithIntl(<ExpirySettingForm canChange={false} />);

    expect(await screen.findByRole('spinbutton')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });
});
