'use client';

import { TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Alert, Button } from '@/components/commons';
import { NO_ACCESS_ERROR } from '@/constants';
import { HttpError, signInWithGoogle } from '@/services';
import { cn, signInPath } from '@/utils';
import type { DevAccountOption } from '@/types';
import { DevAccountPicker } from '../DevAccountPicker';

type SignInPanelProps = {
  /** The `?error=` code Better Auth adds when sign-in is refused. */
  error?: string;
  /** Dev-only sample accounts (T-134); empty in production. */
  devAccounts?: DevAccountOption[];
  className?: string;
};

type Message = 'noAccess' | 'tooManyAttempts' | 'failed';

const messageForError = (error?: string): Message | null => {
  if (!error) return null;
  return error === NO_ACCESS_ERROR ? 'noAccess' : 'failed';
};

export const SignInPanel = ({
  error,
  devAccounts,
  className,
}: SignInPanelProps) => {
  const t = useTranslations('SignIn');
  const [message, setMessage] = useState<Message | null>(
    messageForError(error),
  );
  const [isPending, setIsPending] = useState(false);

  const handleSignIn = async () => {
    setIsPending(true);
    setMessage(null);
    try {
      const url = await signInWithGoogle({
        callbackURL: '/',
        errorCallbackURL: signInPath(),
      });
      window.location.assign(url);
    } catch (cause) {
      setMessage(
        cause instanceof HttpError && cause.status === 429
          ? 'tooManyAttempts'
          : 'failed',
      );
      setIsPending(false);
    }
  };

  return (
    <section
      className={cn(
        'bg-background text-foreground border-input flex w-full max-w-sm flex-col gap-lg rounded-lg border p-xl',
        className,
      )}
    >
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <p className="text-sm opacity-70">{t('description')}</p>
      {message && <Alert icon={<TriangleAlert />}>{t(message)}</Alert>}
      <Button onClick={handleSignIn} disabled={isPending} size="lg">
        {t('google')}
      </Button>
      <DevAccountPicker accounts={devAccounts ?? []} />
    </section>
  );
};
