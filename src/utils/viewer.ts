import type { ShellViewer, WorkspaceRole } from '@/types';

// The shell for the configured System Admin (T-122). It has no Business, so it
// shows its own name and email, no shops and no modules, never the sample data
// used before sign-in existed.
export const systemAdminViewer = (user: {
  name: string;
  email: string;
}): ShellViewer => ({
  role: 'admin',
  isSystemAdmin: true,
  modules: [],
  business: { name: 'System Console' },
  shops: [],
  user: { name: user.name, email: user.email },
});

// The role shown under the person's name: System Admin, or the Business role.
export const viewerRoleKey = (
  viewer: Pick<ShellViewer, 'role' | 'isSystemAdmin'>,
): 'systemAdmin' | WorkspaceRole =>
  viewer.isSystemAdmin ? 'systemAdmin' : viewer.role;
