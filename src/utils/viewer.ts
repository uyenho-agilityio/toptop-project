import type { Profile, ShellViewer, WorkspaceRole } from '@/types';

// The shell for a signed-in person with a Business. Name, email, Business and
// role come from the database; the granted modules do too. Shops are not in the
// database yet, so none are shown (never sample shops). `connectionIssueShops`
// is read for an Admin only (T-36); it is empty for everyone else.
export const personViewer = (
  profile: Profile,
  modules: readonly string[],
  connectionIssueShops: readonly string[] = [],
): ShellViewer => ({
  role: profile.role,
  modules,
  business: { name: profile.businessName },
  shops: [],
  // Only an Admin's viewer carries the names, whatever the caller passes (T-36).
  connectionIssueShops: profile.role === 'admin' ? connectionIssueShops : [],
  user: { name: profile.name, email: profile.email },
});

// The shell for a signed-in person with no profile and no System Admin role:
// nothing about them or any Business is shown, and no modules are opened.
export const emptyViewer = (): ShellViewer => ({
  role: 'user',
  modules: [],
  business: { name: '' },
  shops: [],
  user: { name: '', email: '' },
});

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
  business: { name: '' },
  shops: [],
  user: { name: user.name, email: user.email },
});

// The role shown under the person's name: System Admin, or the Business role.
export const viewerRoleKey = (
  viewer: Pick<ShellViewer, 'role' | 'isSystemAdmin'>,
): 'systemAdmin' | WorkspaceRole =>
  viewer.isSystemAdmin ? 'systemAdmin' : viewer.role;
