'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/commons';
import { useRouter } from '@/i18n';
import { signInAsSampleAccount } from '@/services';
import type { DevAccountOption } from '@/types';
import { cn } from '@/utils';

type DevAccountPickerProps = {
  /** Sample accounts from the server; empty when the picker is disabled. */
  accounts: DevAccountOption[];
  className?: string;
};

// Dev-only (T-134): signs in as a sample account for demos and tests. Renders
// nothing when the server sends no accounts, as in production.
export const DevAccountPicker = (props: DevAccountPickerProps) =>
  props.accounts.length === 0 ? null : <SampleAccountList {...props} />;

// The list itself: kept apart so the hooks run only when there are accounts.
const SampleAccountList = ({ accounts, className }: DevAccountPickerProps) => {
  const t = useTranslations('DevAccountPicker');
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  const handleSelect = async (email: string) => {
    setIsPending(true);
    setHasFailed(false);
    try {
      await signInAsSampleAccount(email);
      router.push('/');
    } catch {
      setHasFailed(true);
      setIsPending(false);
    }
  };

  return (
    <section
      className={cn(
        'border-border flex flex-col gap-sm border-t pt-lg',
        className,
      )}
    >
      <p className="text-muted-foreground text-sm">{t('title')}</p>
      <ul className="flex flex-col gap-sm">
        {accounts.map(account => (
          <li key={account.email}>
            <Button
              variant="secondary"
              fill="outline"
              size="sm"
              disabled={isPending}
              onClick={() => handleSelect(account.email)}
              className="w-full justify-start"
            >
              {`${account.name} · ${t(`roles.${account.role}`)} · ${account.businessName ?? t('noBusiness')}`}
            </Button>
          </li>
        ))}
      </ul>
      {hasFailed && (
        <p role="alert" className="text-error-text text-sm">
          {t('failed')}
        </p>
      )}
    </section>
  );
};
