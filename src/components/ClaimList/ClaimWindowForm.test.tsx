import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '../__tests__/intl';
import { ClaimWindowForm } from './ClaimWindowForm';

// The Admin's Response window form (T-143, Q-CLM-2). Each platform is labelled by its name, and
// Save sends only the platforms whose hours changed.

const { saveMock } = vi.hoisted(() => ({ saveMock: vi.fn() }));

vi.mock('@/services', async importOriginal => ({
  ...(await importOriginal<typeof import('@/services')>()),
  saveClaimWindow: saveMock,
}));

vi.mock('@/i18n', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  saveMock.mockReset();
});

describe('ClaimWindowForm', () => {
  it('should label each platform by its name, not its code', () => {
    renderWithIntl(
      <ClaimWindowForm windows={{ tiktok_shop: 24, shopee: 24 }} />,
    );

    expect(screen.getByLabelText(/TikTok Shop/)).toBeTruthy();
    expect(screen.getByLabelText(/Shopee/)).toBeTruthy();
  });

  it('should save only the platform whose hours changed', async () => {
    saveMock.mockResolvedValue({});
    renderWithIntl(
      <ClaimWindowForm windows={{ tiktok_shop: 24, shopee: 24 }} />,
    );

    fireEvent.change(screen.getByLabelText(/TikTok Shop/), {
      target: { value: '48' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
    expect(saveMock).toHaveBeenCalledWith('tiktok_shop', 48);
  });
});
