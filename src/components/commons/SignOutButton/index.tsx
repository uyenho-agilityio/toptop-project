'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui';
import { signOut } from '@/services';
import { cn, signInPath } from '@/utils';

type SignOutButtonProps = {
  className?: string;
};

export const SignOutButton = ({ className }: SignOutButtonProps) => {
  const t = useTranslations('SignOut');
  const locale = useLocale();
  const [isFailed, setIsFailed] = useState(false);
  const [isPending, setIsPending] = useState(false);

  const handleSignOut = async () => {
    setIsPending(true);
    setIsFailed(false);
    try {
      await signOut();
      window.location.assign(signInPath(locale));
    } catch {
      setIsFailed(true);
      setIsPending(false);
    }
  };

  return (
    <div className={cn('flex flex-col items-start gap-2', className)}>
      <Button variant="outline" onClick={handleSignOut} disabled={isPending}>
        {t('button')}
      </Button>
      {isFailed && (
        <p role="alert" className="text-sm">
          {t('failed')}
        </p>
      )}
    </div>
  );
};
