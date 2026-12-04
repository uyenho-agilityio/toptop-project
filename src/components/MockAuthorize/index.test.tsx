import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup } from '@testing-library/react';
import { renderWithIntl } from '../__tests__/intl';
import { MockAuthorize } from '.';

// The fake authorization page of the mock platform (T-31A, mode `mock`). It has
// no network call: each button goes to the callback with the answer it names.

const links = {
  approveHref: '/api/platform/callback?state=s&code=one',
  approveManyHref: '/api/platform/callback?state=s&code=two',
  approveShortHref: '/api/platform/callback?state=s&code=short',
  denyHref: '/api/platform/callback?state=s&error=access_denied',
};

afterEach(cleanup);

describe('MockAuthorize', () => {
  it('should offer approve, approve with several shops, approve with a short token, and deny', () => {
    renderWithIntl(<MockAuthorize {...links} />);

    const group = screen.getByRole('group', { name: 'Mock platform' });
    expect(
      within(group).getByRole('link', { name: 'Approve' }),
    ).toHaveAttribute('href', links.approveHref);
    expect(
      within(group).getByRole('link', { name: 'Approve with two shops' }),
    ).toHaveAttribute('href', links.approveManyHref);
    expect(
      within(group).getByRole('link', {
        name: 'Approve with a 1-minute token',
      }),
    ).toHaveAttribute('href', links.approveShortHref);
    expect(within(group).getByRole('link', { name: 'Deny' })).toHaveAttribute(
      'href',
      links.denyHref,
    );
  });

  it('should say that this page is a stand-in for the platform, with no real account', () => {
    renderWithIntl(<MockAuthorize {...links} />);
    expect(screen.getByText(/stands in for the platform/i)).toBeInTheDocument();
  });
});
