import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { InviteUser } from '.';
import type { InvitationView } from '@/types';

const pending: InvitationView = {
  id: 'invite-1',
  email: 'minh@example.com',
  status: 'invited',
  expiresAt: '2026-12-08T00:00:00.000Z',
};

const writeText = vi.fn().mockResolvedValue(undefined);

beforeEach(() => {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  writeText.mockClear();
});

const mockFetchOnce = (...responses: Response[]) => {
  const fetchMock = vi.fn();
  responses.forEach(response => fetchMock.mockResolvedValueOnce(response));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const typeEmail = (email: string) =>
  userEvent.type(screen.getByLabelText('Email'), email);

const clickInvite = () =>
  userEvent.click(screen.getByRole('button', { name: 'Create invitation' }));

describe('InviteUser', () => {
  it('should list existing invitations with their status', () => {
    renderWithIntl(<InviteUser initialInvitations={[pending]} isEditable />);

    expect(screen.getByText('minh@example.com')).toBeInTheDocument();
    expect(screen.getByText('Invited')).toBeInTheDocument();
  });

  it('should show a message when there are no invitations yet', () => {
    renderWithIntl(<InviteUser initialInvitations={[]} isEditable />);

    expect(screen.getByText('No invitations yet')).toBeInTheDocument();
  });

  it('should create the invitation and show its link to copy', async () => {
    mockFetchOnce(
      Response.json({
        invitation: { ...pending, id: 'invite-2', email: 'lan@example.com' },
        link: 'https://toptop.example/invite/tok',
      }),
    );
    renderWithIntl(<InviteUser initialInvitations={[]} isEditable />);

    await typeEmail('lan@example.com');
    await clickInvite();

    expect(
      await screen.findByDisplayValue('https://toptop.example/invite/tok'),
    ).toBeInTheDocument();
    expect(screen.getByText('lan@example.com')).toBeInTheDocument();
  });

  it('should copy the link to the clipboard', async () => {
    mockFetchOnce(
      Response.json({
        invitation: pending,
        link: 'https://toptop.example/invite/tok',
      }),
    );
    renderWithIntl(<InviteUser initialInvitations={[]} isEditable />);
    await typeEmail('minh@example.com');
    await clickInvite();

    await userEvent.click(screen.getByRole('button', { name: 'Copy link' }));

    expect(writeText).toHaveBeenCalledWith('https://toptop.example/invite/tok');
  });

  it('should tell the Admin to wait when the hourly limit is reached', async () => {
    mockFetchOnce(new Response('{}', { status: 429 }));
    renderWithIntl(<InviteUser initialInvitations={[]} isEditable />);
    await typeEmail('minh@example.com');
    await clickInvite();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You have reached the limit of 20 invitations per hour. Try again later.',
    );
  });

  it('should revoke an invitation and show it as Revoked', async () => {
    mockFetchOnce(
      Response.json({ invitation: { ...pending, status: 'revoked' } }),
    );
    renderWithIntl(<InviteUser initialInvitations={[pending]} isEditable />);

    await userEvent.click(screen.getByRole('button', { name: 'Revoke' }));

    await waitFor(() =>
      expect(screen.getByText('Revoked')).toBeInTheDocument(),
    );
  });
});

describe('InviteUser when it is not editable', () => {
  it('should hide the invite form and the revoke buttons for a view-only viewer', () => {
    renderWithIntl(
      <InviteUser initialInvitations={[pending]} isEditable={false} />,
    );

    expect(screen.getByText('minh@example.com')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
