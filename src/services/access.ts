import type { ModuleAccessInput } from '@/schemas';
import type { MemberAccess } from '@/types';
import { httpClient } from './httpClient';

// Client calls to the module access API (T-13). The API answers Admin only.
export const getMemberAccess = (memberId: string) =>
  httpClient.get<MemberAccess>(
    `/api/members/${encodeURIComponent(memberId)}/access`,
  );

export const setMemberAccess = (memberId: string, input: ModuleAccessInput) =>
  httpClient.put<MemberAccess>(
    `/api/members/${encodeURIComponent(memberId)}/access`,
    input,
  );
