import type { WorkspaceRole } from './shell';

// What the profile shows about the signed-in person (T-19).
export type Profile = {
  name: string;
  email: string;
  role: WorkspaceRole;
  businessName: string;
};
