import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '../../i18n/messages/en.json';
import vi_ from '../../i18n/messages/vi.json';
import { NoAccessNotice } from '.';

afterEach(cleanup);

const props = {
  title: 'No access yet',
  body: 'Contact your Admin to get an invitation.',
  signOutLabel: 'Sign out',
};

describe('NoAccessNotice', () => {
  it('should show the title as the page heading and the body', () => {
    render(<NoAccessNotice {...props} signOutAction={vi.fn()} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'No access yet' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Contact your Admin to get an invitation.'),
    ).toBeInTheDocument();
  });

  it('should offer sign-out as the only action', async () => {
    const signOutAction = vi.fn(async () => {});
    render(<NoAccessNotice {...props} signOutAction={signOutAction} />);

    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(signOutAction).toHaveBeenCalledOnce();
  });

  it('should apply a passed className', () => {
    render(
      <NoAccessNotice
        {...props}
        signOutAction={vi.fn()}
        className="custom-class"
      />,
    );

    expect(screen.getByRole('region', { name: 'No access yet' })).toHaveClass(
      'custom-class',
    );
  });
});

describe('NoAccess messages', () => {
  it('should have the same keys in English and Vietnamese', () => {
    expect(Object.keys(vi_.NoAccess).sort()).toEqual(
      Object.keys(en.NoAccess).sort(),
    );
    expect(Object.keys(en.NoAccess).sort()).toEqual(['body', 'title']);
  });

  it('should tell the person to contact an Admin in both languages (Q-SYS-2)', () => {
    expect(en.NoAccess.body).toMatch(/contact your shop's Admin/i);
    expect(vi_.NoAccess.body).toMatch(/liên hệ Admin/i);
  });
});
