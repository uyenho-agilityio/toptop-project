import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { InviteUser, MemberList } from '@/components';
import {
  hasPermission,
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
  // Only an Admin edits Business data (T-15); the page does not exist for anyone else.
  const isEditable = await hasPermission(access, 'admin');
  if (!isEditable) notFound();

  const [invitations, members] = await Promise.all([
    loadInvitations(access.session.user.id),
    loadMembers(access.session.user.id),
  ]);

  return (
    <main className="bg-page text-foreground flex min-h-screen items-start justify-center gap-xl p-xl pt-12">
      <div className="flex w-full max-w-2xl flex-col gap-xl">
        <InviteUser initialInvitations={invitations} isEditable={isEditable} />
        <MemberList initialMembers={members} isEditable={isEditable} />
      </div>
    </main>
  );
};

export default MembersPage;
