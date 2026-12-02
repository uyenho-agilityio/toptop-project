import type { MemberView } from '@/types';
import { httpClient } from './httpClient';

// Client calls to the member API (T-18). The API answers Admin only.
export const listMembers = async () =>
  (await httpClient.get<{ members: MemberView[] }>('/api/members')).members;

export const removeMember = (memberId: string) =>
  httpClient.delete<void>(`/api/members/${encodeURIComponent(memberId)}`);
