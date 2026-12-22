import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createItems, previewCreateItems } from '@/services';
import { renderWithIntl } from '../../__tests__/intl';
import { PlatformCreateItems } from '..';

vi.mock('@/services', () => ({
  previewCreateItems: vi.fn(),
  createItems: vi.fn(),
}));

const preview = {
  pending: 5,
  toDraft: 3,
  toLink: 1,
  waitForBase: 1,
  linked: 4,
};

beforeEach(() => {
  vi.mocked(previewCreateItems).mockResolvedValue(preview);
  vi.mocked(createItems).mockResolvedValue({ created: 3, linked: 1 });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('PlatformCreateItems', () => {
  it('should show the counts of the preview and the backup notice once it is opened', async () => {
    renderWithIntl(<PlatformCreateItems onSaved={vi.fn()} />);

    await userEvent.click(
      screen.getByRole('button', {
        name: 'Create items from pending products',
      }),
    );

    expect(await screen.findByText('Products waiting: 5')).toBeTruthy();
    expect(screen.getByText('New draft items: 3')).toBeTruthy();
    expect(screen.getByText('Combos linked to an item: 1')).toBeTruthy();
    expect(
      screen.getByText('Combos waiting for their base item: 1'),
    ).toBeTruthy();
    expect(screen.getByText(/export a backup first/i)).toBeTruthy();
  });

  it('should run the create action on confirm, then tell the screen it was saved', async () => {
    const onSaved = vi.fn();
    renderWithIntl(<PlatformCreateItems onSaved={onSaved} />);

    await userEvent.click(
      screen.getByRole('button', {
        name: 'Create items from pending products',
      }),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: 'Create items' }),
    );

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(createItems).toHaveBeenCalledTimes(1);
  });
});
