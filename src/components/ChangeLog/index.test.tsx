import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { ChangeLog } from '.';
import type { ChangeLogEntryView, ChangeLogPage } from '@/types';

afterEach(cleanup);

const accessChanged: ChangeLogEntryView = {
  id: 'log-1',
  createdAt: '2026-12-03T10:00:00.000Z',
  actorName: 'Lan Nguyen',
  actorEmail: 'lan@example.com',
  action: 'member.access_changed',
  recordType: 'member',
  recordId: 'member-c',
  before: { module: 'sales', level: 'none' },
  after: { module: 'sales', level: 'view' },
};

const page = (overrides: Partial<ChangeLogPage> = {}): ChangeLogPage => ({
  entries: [accessChanged],
  page: 1,
  hasNext: false,
  ...overrides,
});

describe('ChangeLog', () => {
  it('should show who made each change and what it was', () => {
    renderWithIntl(<ChangeLog page={page()} filter={{}} />);

    expect(screen.getAllByText('Lan Nguyen').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Access changed').length).toBeGreaterThan(0);
  });

  it('should show the role and expiry of an invitation in Notes', () => {
    const invitation: ChangeLogEntryView = {
      ...accessChanged,
      id: 'log-2',
      action: 'invitation.created',
      recordType: 'invitation',
      recordId: 'invite-new',
      before: null,
      after: {
        email: 'new@example.com',
        role: 'user',
        expiresAt: '2026-12-10T10:00:00.000Z',
      },
    };
    renderWithIntl(
      <ChangeLog page={page({ entries: [invitation] })} filter={{}} />,
    );

    expect(screen.getAllByText('Role:').length).toBeGreaterThan(0);
    expect(screen.getAllByText('user').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Expires:').length).toBeGreaterThan(0);
    expect(screen.queryByText('Email')).toBeNull();
  });

  it('should show a module and its access in Notes for an access change', () => {
    renderWithIntl(<ChangeLog page={page()} filter={{}} />);

    expect(screen.getAllByText('Module:').length).toBeGreaterThan(0);
    expect(screen.getAllByText('sales').length).toBeGreaterThan(0);
    expect(screen.getAllByText('View').length).toBeGreaterThan(0);
  });

  it('should show a dash when the change has nothing to note', () => {
    renderWithIntl(
      <ChangeLog
        page={page({
          entries: [{ ...accessChanged, before: null, after: null }],
        })}
        filter={{}}
      />,
    );

    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('should show the empty message when no change matches', () => {
    renderWithIntl(<ChangeLog page={page({ entries: [] })} filter={{}} />);

    expect(
      screen.getByText('No changes match these filters.'),
    ).toBeInTheDocument();
  });

  it('should link to the next page only when another page exists', () => {
    const { unmount } = renderWithIntl(
      <ChangeLog page={page({ hasNext: true })} filter={{}} />,
    );
    expect(screen.getByRole('link', { name: 'Next' })).toBeInTheDocument();
    unmount();

    renderWithIntl(<ChangeLog page={page({ hasNext: false })} filter={{}} />);
    expect(screen.queryByRole('link', { name: 'Next' })).toBeNull();
  });

  it('should keep the chosen filter in the page links', () => {
    renderWithIntl(
      <ChangeLog
        page={page({ hasNext: true })}
        filter={{ recordType: 'member', from: '2026-12-01' }}
      />,
    );

    const next = screen.getByRole('link', { name: 'Next' });
    expect(next.getAttribute('href')).toContain('type=member');
    expect(next.getAttribute('href')).toContain('from=2026-12-01');
    expect(next.getAttribute('href')).toContain('page=2');
  });
});
