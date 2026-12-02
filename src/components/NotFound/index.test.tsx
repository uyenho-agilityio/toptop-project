import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '../../i18n/messages/en.json';
import vi_ from '../../i18n/messages/vi.json';
import { renderWithIntl } from '../__tests__/intl';
import { NotFound } from '.';

vi.mock('next/navigation', async importOriginal => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ back: vi.fn(), push: vi.fn() }),
}));

afterEach(cleanup);

const props = {
  title: 'Page not found',
  body: 'The link may be wrong or the page may have moved.',
  backLabel: 'Go back',
  homeLabel: 'Back to home',
  homeHref: '/',
};

describe('NotFound', () => {
  it('should show the 404 code, the title as the page heading and the body', () => {
    renderWithIntl(<NotFound {...props} />);

    expect(screen.getByText('404')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('The link may be wrong or the page may have moved.'),
    ).toBeInTheDocument();
  });

  it('should offer a Back button and a link to the home page', () => {
    renderWithIntl(<NotFound {...props} />);

    expect(screen.getByRole('button', { name: 'Go back' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute(
      'href',
      '/',
    );
  });

  it('should not offer Refresh or sign-out', () => {
    renderWithIntl(<NotFound {...props} />);

    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(
      screen.queryByRole('button', { name: /refresh|sign out/i }),
    ).toBeNull();
  });

  it('should apply a passed className', () => {
    renderWithIntl(<NotFound {...props} className="custom-class" />);

    expect(screen.getByRole('region', { name: 'Page not found' })).toHaveClass(
      'custom-class',
    );
  });
});

describe('NotFound messages', () => {
  it('should have the same keys in English and Vietnamese', () => {
    expect(Object.keys(vi_.NotFound).sort()).toEqual(
      Object.keys(en.NotFound).sort(),
    );
    expect(Object.keys(en.NotFound).sort()).toEqual([
      'back',
      'body',
      'home',
      'title',
    ]);
  });

  it('should not reveal whether a hidden page exists', () => {
    expect(en.NotFound.body).not.toMatch(
      /permission|access|forbidden|hidden|exist/i,
    );
    expect(vi_.NotFound.body).not.toMatch(/quyền|bị ẩn|tồn tại/i);
  });
});
