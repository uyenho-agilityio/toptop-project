'use client';

import { TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/commons';
import { acceptInvitation, HttpError, signInWithGoogle } from '@/services';
import { cn, invitePath, signInPath } from '@/utils';

type AcceptInvitationProps = {
  /** The token from the invitation link. */
  token: string;
  /** Whether the visitor has a session. A signed-out visitor signs in first. */
  isSignedIn: boolean;
  className?: string;
};

type Message =
  | 'invalid'
  | 'wrongEmail'
  | 'alreadyMember'
  | 'locked'
  | 'tooManyAttempts'
  | 'failed';

// The message for a refused accept, by HTTP status (T-12).
const messageForStatus = (status: number): Message => {
  switch (status) {
    case 403:
      return 'wrongEmail';
    case 423:
      return 'locked';
    case 404:
      return 'invalid';
    case 409:
      return 'alreadyMember';
    case 429:
      return 'tooManyAttempts';
    default:
      return 'failed';
  }
};

export const AcceptInvitation = ({
  token,
  isSignedIn,
  className,
}: AcceptInvitationProps) => {
  const t = useTranslations('AcceptInvitation');
  const [message, setMessage] = useState<Message | null>(null);
  const [isPending, setIsPending] = useState(false);

  const fail = (cause: unknown) => {
    setMessage(
      cause instanceof HttpError ? messageForStatus(cause.status) : 'failed',
    );
    setIsPending(false);
  };

  const handleSignIn = async () => {
    setIsPending(true);
    setMessage(null);
    try {
      const url = await signInWithGoogle({
        callbackURL: invitePath(token),
        errorCallbackURL: signInPath(),
      });
      window.location.assign(url);
    } catch (cause) {
      fail(cause);
    }
  };

  const handleAccept = async () => {
    setIsPending(true);
    setMessage(null);
    try {
      await acceptInvitation(token);
      // A full load, not a client route: the server re-checks access on the next page.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign('/');
    } catch (cause) {
      fail(cause);
    }
  };

  return (
    <section
      className={cn(
        'bg-background text-foreground border-input flex w-full max-w-sm flex-col gap-4 rounded-lg border p-6',
        className,
      )}
    >
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <p className="text-sm opacity-70">{t('description')}</p>
      {message && (
        <p
          role="alert"
          className="border-warning bg-warning-soft text-foreground flex items-start gap-2 rounded-md border border-l-4 p-3 text-sm"
        >
          <TriangleAlert
            className="text-warning-text mt-0.5 size-4 shrink-0"
            aria-hidden
          />
          <span>{t(message)}</span>
        </p>
      )}
      {isSignedIn ? (
        <Button onClick={handleAccept} disabled={isPending} size="lg">
          {t('accept')}
        </Button>
      ) : (
        <Button onClick={handleSignIn} disabled={isPending} size="lg">
          {t('signIn')}
        </Button>
      )}
    </section>
  );
};
