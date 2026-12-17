import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderWithIntl } from '../../__tests__/intl';
import { ImportTabs } from '..';

afterEach(() => {
  cleanup();
});

describe('ImportTabs', () => {
  it('should link to the file import, the template files and the history as three tabs', () => {
    renderWithIntl(<ImportTabs active="import" />);

    expect(screen.getByRole('link', { name: 'Import a file' })).toHaveAttribute(
      'href',
      expect.stringContaining('tab=import'),
    );
    expect(
      screen.getByRole('link', { name: 'Template files' }),
    ).toHaveAttribute('href', expect.stringContaining('tab=templates'));
    expect(
      screen.getByRole('link', { name: 'Import history' }),
    ).toHaveAttribute('href', expect.stringContaining('tab=history'));
  });

  it('should mark the open tab as the current page', () => {
    renderWithIntl(<ImportTabs active="templates" />);

    expect(
      screen.getByRole('link', { name: 'Template files' }),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      screen.getByRole('link', { name: 'Import a file' }),
    ).not.toHaveAttribute('aria-current');
  });
});
