import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { MemberList } from '.';
import type { MemberView } from '@/types';

const admin: MemberView = {
  id: 'member-a',
  name: 'Lan Nguyen',
  email: 'lan@example.com',
  role: 'admin',
  modules: [
    'overview',
    'sales',
    'marketing',
    'inventory',
    'supplier',
    'finance',
    'tax',
    'reports',
  ],
};

const minh: MemberView = {
  id: 'member-c',
  name: 'Minh Tran',
  email: 'minh@example.com',
  role: 'user',
  modules: ['sales'],
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const mockFetchOnce = (...responses: Response[]) => {
  const fetchMock = vi.fn();
  responses.forEach(response => fetchMock.mockResolvedValueOnce(response));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const rowOf = (name: string) =>
  screen.getByText(name).closest('li') as HTMLElement;

describe('MemberList', () => {
  it('should list each member with its role', () => {
    renderWithIntl(<MemberList initialMembers={[admin, minh]} isEditable />);

    expect(within(rowOf('Lan Nguyen')).getByText('Admin')).toBeInTheDocument();
    expect(within(rowOf('Minh Tran')).getByText('User')).toBeInTheDocument();
  });

  it('should show an Admin as having all modules, with no switches to change', () => {
    renderWithIntl(<MemberList initialMembers={[admin]} isEditable />);

    expect(
      within(rowOf('Lan Nguyen')).getByText('All modules'),
    ).toBeInTheDocument();
    expect(
      within(rowOf('Lan Nguyen')).queryByRole('checkbox'),
    ).not.toBeInTheDocument();
  });

  it('should show a User one switch per module, without Tax, and set the granted ones on', () => {
    renderWithIntl(<MemberList initialMembers={[minh]} isEditable />);
    const row = within(rowOf('Minh Tran'));

    expect(row.getByRole('checkbox', { name: 'Sales' })).toBeChecked();
    expect(row.getByRole('checkbox', { name: 'Reports' })).not.toBeChecked();
    expect(
      row.queryByRole('checkbox', { name: 'Tax' }),
    ).not.toBeInTheDocument();
  });

  it('should grant View and show the switch on when it is ticked', async () => {
    const fetchMock = mockFetchOnce(
      Response.json({
        memberId: 'member-c',
        role: 'user',
        modules: ['sales', 'reports'],
      }),
    );
    renderWithIntl(<MemberList initialMembers={[minh]} isEditable />);

    await userEvent.click(
      within(rowOf('Minh Tran')).getByRole('checkbox', { name: 'Reports' }),
    );

    expect(
      await within(rowOf('Minh Tran')).findByRole('checkbox', {
        name: 'Reports',
      }),
    ).toBeChecked();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/members/member-c/access');
    expect(JSON.parse(init.body)).toEqual({ module: 'reports', level: 'view' });
  });

  it('should remove the grant when a ticked switch is unticked', async () => {
    const fetchMock = mockFetchOnce(
      Response.json({ memberId: 'member-c', role: 'user', modules: [] }),
    );
    renderWithIntl(<MemberList initialMembers={[minh]} isEditable />);

    await userEvent.click(
      within(rowOf('Minh Tran')).getByRole('checkbox', { name: 'Sales' }),
    );

    expect(
      await within(rowOf('Minh Tran')).findByRole('checkbox', {
        name: 'Sales',
      }),
    ).not.toBeChecked();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      module: 'sales',
      level: 'none',
    });
  });

  it('should keep the switch as it was and show a message when the change fails', async () => {
    mockFetchOnce(new Response('{}', { status: 500 }));
    renderWithIntl(<MemberList initialMembers={[minh]} isEditable />);

    await userEvent.click(
      within(rowOf('Minh Tran')).getByRole('checkbox', { name: 'Reports' }),
    );

    expect(
      await screen.findByText('The access could not be changed. Try again.'),
    ).toBeInTheDocument();
    expect(
      within(rowOf('Minh Tran')).getByRole('checkbox', { name: 'Reports' }),
    ).not.toBeChecked();
  });

  it('should ask for a confirmation before removing a User, then remove it from the list', async () => {
    const fetchMock = mockFetchOnce(new Response(null, { status: 204 }));
    renderWithIntl(<MemberList initialMembers={[admin, minh]} isEditable />);

    await userEvent.click(
      within(rowOf('Minh Tran')).getByRole('button', { name: 'Remove' }),
    );
    expect(fetchMock).not.toHaveBeenCalled();

    await userEvent.click(
      within(rowOf('Minh Tran')).getByRole('button', {
        name: 'Confirm remove',
      }),
    );

    expect(screen.queryByText('Minh Tran')).not.toBeInTheDocument();
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');
  });

  it('should not offer to remove an Admin', () => {
    renderWithIntl(<MemberList initialMembers={[admin]} isEditable />);

    expect(
      within(rowOf('Lan Nguyen')).queryByRole('button', { name: 'Remove' }),
    ).not.toBeInTheDocument();
  });
});

describe('MemberList when it is not editable', () => {
  it('should hide the switches and the remove button for a view-only viewer', () => {
    renderWithIntl(
      <MemberList initialMembers={[admin, minh]} isEditable={false} />,
    );
    const row = within(rowOf('Minh Tran'));

    expect(row.getByText('User')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
