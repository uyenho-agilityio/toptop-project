import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ColorSwitch, ProfileCard } from '@/components';
import { Card, Heading } from '@/components/commons';
import { getCurrentProfile, requireAccess } from '@/server';

type ProfilePageProps = {
  params: Promise<{ locale: string }>;
};

// The signed-in person's profile (T-19): name, email, role and Business.
// Language and theme are in the header; sign-out is on the sidebar user row.
// Below the card, the brand colors can be picked for this device.
const ProfilePage = async ({ params }: ProfilePageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await requireAccess();
  const profile = await getCurrentProfile();
  const t = await getTranslations('Profile');
  // The System Admin has no Business, so its card shows its own account with
  // the System Admin role and no Business (T-122).
  const card = profile
    ? {
        name: profile.name,
        email: profile.email,
        role: t(`roles.${profile.role}`),
        business: profile.businessName,
      }
    : access.isSystemAdmin
      ? {
          name: access.session.user.name,
          email: access.session.user.email,
          role: t('roles.systemAdmin'),
          business: '',
        }
      : notFound();

  return (
    <main className="bg-page text-foreground flex min-h-screen items-start justify-center p-xl pt-12">
      <div className="flex w-full max-w-lg flex-col gap-xl">
        <ProfileCard
          name={card.name}
          email={card.email}
          role={card.role}
          business={card.business}
          labels={{
            name: t('name'),
            email: t('email'),
            role: t('role'),
            business: t('business'),
          }}
        />
        <Card aria-labelledby="profile-colors" className="flex flex-col gap-lg">
          <Heading level={2} size="md" id="profile-colors">
            {t('colors')}
          </Heading>
          <ColorSwitch />
        </Card>
      </div>
    </main>
  );
};

export default ProfilePage;
