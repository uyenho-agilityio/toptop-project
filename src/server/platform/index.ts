import 'server-only';

import {
  CONNECTABLE_PLATFORMS,
  type ConnectionMode,
  type ShopPlatformCode,
} from '@/constants';
import { createMockAdapter } from './mock';
import type { PlatformAdapter } from './types';

export * from './mock';
export * from './types';

// The adapter of a platform in a mode, or null when that platform cannot be
// connected yet (mode `off`, or a platform not in CONNECTABLE_PLATFORMS).
// Sandbox and live adapters are added with their tickets (spec Q-CON-1).
export const adapterFor = (
  platform: ShopPlatformCode,
  mode: ConnectionMode,
): PlatformAdapter | null => {
  if (mode === 'off') return null;
  if (!CONNECTABLE_PLATFORMS.includes(platform)) return null;
  return createMockAdapter(platform);
};
