import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { AskAiButton } from '.';

afterEach(cleanup);

describe('AskAiButton', () => {
  it('should be a button named Ask AI that is marked coming soon', () => {
    renderWithIntl(<AskAiButton label="Ask AI" hint="Coming soon" />);

    const button = screen.getByRole('button', { name: 'Ask AI' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('title', 'Coming soon');
  });

  it('should sit fixed in the bottom-right corner as a round button', () => {
    renderWithIntl(<AskAiButton label="Ask AI" hint="Coming soon" />);

    expect(screen.getByRole('button', { name: 'Ask AI' })).toHaveClass(
      'fixed',
      'bottom-6',
      'right-6',
      'rounded-full',
    );
  });
});
