import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { InviteUser, MemberList } from '@/components';
import {
  getCurrentProfile,
  loadInvitations,
  loadMembers,
  requireAccess,
} from '@/server';

type MembersPageProps = {
  params: Promise<{ locale: string }>;
};

// Invite a User by email (T-11), and manage the members (T-18). Only an Admin
// sees this page; for anyone else it does not exist.
const MembersPage = async ({ params }: MembersPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await requireAccess();
  const profile = await getCurrentProfile();
  if (profile?.role !== 'admin') notFound();

  const [invitations, members] = await Promise.all([
    loadInvitations(access.session.user.id),
    loadMembers(access.session.user.id),
  ]);

  return (
    <main className="bg-page text-foreground flex min-h-screen items-start justify-center gap-6 p-6 pt-12">
      <div className="flex w-full max-w-2xl flex-col gap-6">
        <InviteUser initialInvitations={invitations} />
        <MemberList initialMembers={members} />
      </div>
    </main>
  );
};

export default MembersPage;
