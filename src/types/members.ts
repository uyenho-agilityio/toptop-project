import type { ModuleCode, WorkspaceRole } from './shell';

// One member of the caller's Business, as an Admin sees it on the members page
// (T-18): who they are, their role and the modules they may open.
export type MemberView = {
  id: string;
  name: string;
  email: string;
  role: WorkspaceRole;
  modules: ModuleCode[];
};
