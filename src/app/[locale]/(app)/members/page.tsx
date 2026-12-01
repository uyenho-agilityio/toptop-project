import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { InviteUser } from '@/components';
import { getCurrentProfile, loadInvitations, requireAccess } from '@/server';

type MembersPageProps = {
  params: Promise<{ locale: string }>;
};

// Invite a User by email (T-11). Only an Admin sees this page; for anyone else
// it does not exist.
const MembersPage = async ({ params }: MembersPageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await requireAccess();
  const profile = await getCurrentProfile();
  if (profile?.role !== 'admin') notFound();

  const invitations = await loadInvitations(access.session.user.id);

  return (
    <main className="bg-page text-foreground flex min-h-screen items-start justify-center p-6 pt-12">
      <InviteUser initialInvitations={invitations} />
    </main>
  );
};

export default MembersPage;
