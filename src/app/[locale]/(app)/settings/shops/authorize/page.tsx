import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { MockAuthorize } from '@/components';
import { AUTHORIZATION_CALLBACK_PATH } from '@/constants';
import { authorizationCallbackSchema } from '@/schemas';
import { getServerEnv, hasPermission, mockCode, requireAccess } from '@/server';

type AuthorizePageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ state?: string }>;
};

// The fake authorization page of the mock platform (T-31A, Q-CON-1). It exists only
// in the `mock` mode and for the Admin; every button returns to the app's callback
// with the one-time state it was given.
const AuthorizePage = async ({ params, searchParams }: AuthorizePageProps) => {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await requireAccess();
  if (!(await hasPermission(access, 'admin'))) notFound();
  if (getServerEnv().PLATFORM_CONNECTION_MODE !== 'mock') notFound();

  const { state } = await searchParams;
  const parsed = authorizationCallbackSchema.shape.state.safeParse(state);
  if (!parsed.success) notFound();

  const callback = (query: Record<string, string>) =>
    `${AUTHORIZATION_CALLBACK_PATH}?${new URLSearchParams({ state: parsed.data, ...query }).toString()}`;

  return (
    <div className="flex justify-center">
      <MockAuthorize
        approveHref={callback({
          code: mockCode({ shops: 1, lifetime: 'standard' }),
        })}
        approveManyHref={callback({
          code: mockCode({ shops: 2, lifetime: 'standard' }),
        })}
        approveShortHref={callback({
          code: mockCode({ shops: 1, lifetime: 'short' }),
        })}
        denyHref={callback({ error: 'access_denied' })}
      />
    </div>
  );
};

export default AuthorizePage;
