import type { SampleRole } from '@/constants';

// A sample account shown by the dev-only account picker (T-134). Built on the
// server only when the picker is enabled.
export type DevAccountOption = {
  email: string;
  name: string;
  role: SampleRole;
  businessName: string | null;
};
