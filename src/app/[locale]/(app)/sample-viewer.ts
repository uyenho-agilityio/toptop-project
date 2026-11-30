import type { ShellViewer } from '@/types';

// Temporary viewer until sign-in and permissions exist. T-14 replaces it with
// the signed-in person's role, grants, Business and shops.
export const SAMPLE_VIEWER: ShellViewer = {
  role: 'admin',
  modules: [],
  business: { name: 'Sample Business' },
  shops: [{ name: 'Sample TikTok Shop' }, { name: 'Sample Shopee shop' }],
  user: { name: 'Sample Admin', email: 'admin@example.com' },
};
