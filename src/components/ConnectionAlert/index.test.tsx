import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { ConnectionAlert } from '.';

// The Admin's notice on every Business page while a connection is expired or in
// error (T-36, spec Q-CON-6). It names the shops and links to Settings > Shops.

afterEach(() => {
  cleanup();
});

describe('ConnectionAlert', () => {
  it('should render nothing when no shop has a connection issue', () => {
    const { container } = renderWithIntl(<ConnectionAlert shopNames={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('should name every shop with a connection issue in a warning alert', () => {
    renderWithIntl(
      <ConnectionAlert shopNames={['Hoa Mai Shopee', 'Hoa Mai TikTok']} />,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(
      'The connection of Hoa Mai Shopee, Hoa Mai TikTok has expired or failed.',
    );
  });

  it('should link to Settings > Shops to reconnect', () => {
    renderWithIntl(<ConnectionAlert shopNames={['Hoa Mai TikTok']} />);

    expect(
      screen.getByRole('link', { name: 'Open Settings > Shops' }),
    ).toHaveAttribute('href', '/settings/shops');
  });

  it('should have no close control, since it stays while the condition lasts', () => {
    renderWithIntl(<ConnectionAlert shopNames={['Hoa Mai TikTok']} />);

    expect(screen.queryByRole('button')).toBeNull();
  });
});
