import type { ShellViewer } from '@/types';

// The shell for the configured System Admin (T-122). It has no Business, so it
// shows its own name and email, no shops and no modules, never the sample data
// used before sign-in existed.
export const systemAdminViewer = (user: {
  name: string;
  email: string;
}): ShellViewer => ({
  role: 'admin',
  modules: [],
  business: { name: 'System Console' },
  shops: [],
  user: { name: user.name, email: user.email },
});
