import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createItems, exportListings, previewCreateItems } from '@/services';
import { saveFile } from '@/utils';
import { renderWithIntl } from '../../__tests__/intl';
import { PlatformCreateItems } from '..';

vi.mock('@/services', () => ({
  previewCreateItems: vi.fn(),
  createItems: vi.fn(),
  exportListings: vi.fn(),
}));

vi.mock('@/utils', async importOriginal => ({
  ...(await importOriginal<typeof import('@/utils')>()),
  saveFile: vi.fn(),
}));

const preview = {
  pending: 5,
  toDraft: 3,
  toLink: 4,
  unmatched: 1,
  comboKept: 2,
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
    expect(screen.getByText(/export a backup first/i)).toBeTruthy();
    expect(screen.queryByText(/Combo/)).toBeNull();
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

  it('should save the backup as one XLSX file of the items, not the platform products', async () => {
    vi.mocked(exportListings).mockResolvedValueOnce({
      rows: [{ name: 'Ao', code: 'AO-01' }],
    });
    renderWithIntl(<PlatformCreateItems onSaved={vi.fn()} />);
    await userEvent.click(
      screen.getByRole('button', {
        name: 'Create items from pending products',
      }),
    );

    await userEvent.click(
      await screen.findByRole('button', { name: 'Export backup' }),
    );

    await waitFor(() => expect(saveFile).toHaveBeenCalledTimes(1));
    expect(exportListings).toHaveBeenCalledWith('items');
    expect(vi.mocked(saveFile).mock.calls[0][1]).toBe(
      'toptop-inventory-items-template.xlsx',
    );
  });

  it('should open the dialog only once the preview is ready, so it does not flicker', async () => {
    let resolvePreview: (value: typeof preview) => void = () => undefined;
    vi.mocked(previewCreateItems).mockReturnValueOnce(
      new Promise(resolve => {
        resolvePreview = resolve;
      }),
    );
    renderWithIntl(<PlatformCreateItems onSaved={vi.fn()} />);

    await userEvent.click(
      screen.getByRole('button', {
        name: 'Create items from pending products',
      }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();

    resolvePreview(preview);

    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Products waiting: 5')).toBeTruthy();
  });

  it('should disable the create action when no pending product can be created', async () => {
    vi.mocked(previewCreateItems).mockResolvedValueOnce({
      pending: 2,
      toDraft: 0,
      toLink: 0,
      unmatched: 0,
      comboKept: 2,
      linked: 0,
    });
    renderWithIntl(<PlatformCreateItems onSaved={vi.fn()} />);

    await userEvent.click(
      screen.getByRole('button', {
        name: 'Create items from pending products',
      }),
    );

    expect(
      await screen.findByRole('button', { name: 'Create items' }),
    ).toBeDisabled();
  });

  it('should enable the create action when no draft is new but pending products can be linked', async () => {
    vi.mocked(previewCreateItems).mockResolvedValueOnce({
      pending: 2,
      toDraft: 0,
      toLink: 2,
      unmatched: 0,
      comboKept: 0,
      linked: 0,
    });
    renderWithIntl(<PlatformCreateItems onSaved={vi.fn()} />);

    await userEvent.click(
      screen.getByRole('button', {
        name: 'Create items from pending products',
      }),
    );

    expect(
      await screen.findByRole('button', { name: 'Create items' }),
    ).toBeEnabled();
  });

  it('should disable the open action when there is no pending platform product', () => {
    renderWithIntl(<PlatformCreateItems onSaved={vi.fn()} isDisabled />);

    expect(
      screen.getByRole('button', {
        name: 'Create items from pending products',
      }),
    ).toBeDisabled();
  });

  it('should lock every action in the dialog and show a loading indicator while the items are created', async () => {
    vi.mocked(previewCreateItems).mockResolvedValueOnce({
      pending: 5,
      toDraft: 3,
      toLink: 4,
      unmatched: 1,
      comboKept: 2,
      linked: 4,
    });
    vi.mocked(createItems).mockReturnValueOnce(new Promise(() => {}));
    renderWithIntl(<PlatformCreateItems onSaved={vi.fn()} />);
    await userEvent.click(
      screen.getByRole('button', {
        name: 'Create items from pending products',
      }),
    );
    await userEvent.click(
      await screen.findByRole('button', { name: 'Create items' }),
    );

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Export backup' }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();
  });
});
