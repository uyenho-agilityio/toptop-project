import type { ModuleCode, WorkspaceRole } from './shell';

// The modules a member may open in one Business (T-13). An Admin has every module
// from the role; a User has the modules granted to it, never Tax.
export type MemberAccess = {
  memberId: string;
  role: WorkspaceRole;
  modules: ModuleCode[];
};
