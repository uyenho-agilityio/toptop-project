import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ProfileCard } from '@/components';
import { getCurrentProfile, requireAccess } from '@/server';

type ProfilePageProps = {
  params: Promise<{ locale: string }>;
};

// The signed-in person's profile (T-19): name, email, role and Business.
// Language and theme are in the header; sign-out is on the sidebar user row.
const ProfilePage = async ({ params }: ProfilePageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAccess();
  // Allowed by `requireAccess`, so a profile exists; `notFound` only narrows
  // the type.
  const profile = (await getCurrentProfile()) ?? notFound();
  const t = await getTranslations('Profile');

  return (
    <main className="bg-page text-foreground flex min-h-screen items-start justify-center p-6 pt-12">
      <ProfileCard
        name={profile.name}
        email={profile.email}
        role={t(`roles.${profile.role}`)}
        business={profile.businessName}
        labels={{
          name: t('name'),
          email: t('email'),
          role: t('role'),
          business: t('business'),
        }}
      />
    </main>
  );
};

export default ProfilePage;
