import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { Button } from '@/components/commons';
import { LanguageSwitch, ProfileCard } from '@/components';
import { getCurrentProfile, requireAccess, signOut } from '@/server';

type ProfilePageProps = {
  params: Promise<{ locale: string }>;
};

// The signed-in person's profile (T-19): name, email, role and Business, with
// the language switch and sign-out. Theme is added by T-130.
const ProfilePage = async ({ params }: ProfilePageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAccess();
  // Allowed by `requireAccess`, so a profile exists; `notFound` only narrows
  // the type.
  const profile = (await getCurrentProfile()) ?? notFound();
  const t = await getTranslations('Profile');
  const tSignOut = await getTranslations('SignOut');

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
      >
        <LanguageSwitch />
        <form action={signOut}>
          <Button variant="outline" type="submit">
            {tSignOut('button')}
          </Button>
        </form>
      </ProfileCard>
    </main>
  );
};

export default ProfilePage;
