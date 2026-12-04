import type { APP_MODULES } from '@/constants';

export type ModuleCode = (typeof APP_MODULES)[number];

// The two roles inside a Business. The System Admin never sees the shell.
export type WorkspaceRole = 'admin' | 'user';

// What the app shell needs to know about the signed-in person. T-14 fills it
// from the session; `modules` holds the granted module codes as stored.
export type ShellViewer = {
  role: WorkspaceRole;
  // True for the configured System Admin, who has no Business role (T-122).
  isSystemAdmin?: boolean;
  modules: readonly string[];
  business: { name: string };
  shops: readonly { name: string }[];
  // Names of the active shops whose connection is expired or in error (T-36,
  // Q-CON-6). Only an Admin's viewer carries them; the AppShell shows them to Admins.
  connectionIssueShops?: readonly string[];
  user: { name: string; email: string };
};

export type ShellMenu = {
  modules: ModuleCode[];
  showSettings: boolean;
  showAskAi: boolean;
};
