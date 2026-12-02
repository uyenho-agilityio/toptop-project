'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useId, useState, type SyntheticEvent } from 'react';
import { Button, Heading, Text } from '@/components/commons';
import { createInvitation, HttpError, revokeInvitation } from '@/services';
import type { InvitationView } from '@/types';
import { cn } from '@/utils';

type InviteUserProps = {
  /** The Business's invitations when the page loaded. */
  initialInvitations: InvitationView[];
  /** Whether the viewer may invite or revoke (T-15). A view-only viewer sees the list only. */
  isEditable: boolean;
  className?: string;
};

type Failure = 'rateLimited' | 'failed' | 'revokeFailed';

// The Admin's invite form and invitation list (T-11). The app creates the link;
// the Admin copies it and sends it, and can revoke a pending invitation.
export const InviteUser = ({
  initialInvitations,
  isEditable,
  className,
}: InviteUserProps) => {
  const t = useTranslations('Invitations');
  const format = useFormatter();
  const emailId = useId();
  const [invitations, setInvitations] = useState(initialInvitations);
  const [email, setEmail] = useState('');
  const [link, setLink] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [isPending, setIsPending] = useState(false);

  const handleCreate = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsPending(true);
    setFailure(null);
    setIsCopied(false);
    try {
      const created = await createInvitation(email);
      setInvitations(current => [...current, created.invitation]);
      setLink(created.link);
      setEmail('');
    } catch (cause) {
      setFailure(
        cause instanceof HttpError && cause.status === 429
          ? 'rateLimited'
          : 'failed',
      );
    } finally {
      setIsPending(false);
    }
  };

  const handleCopy = async () => {
    if (!link) return;
    await navigator.clipboard.writeText(link);
    setIsCopied(true);
  };

  const handleRevoke = async (id: string) => {
    setFailure(null);
    try {
      const updated = await revokeInvitation(id);
      setInvitations(current =>
        current.map(invitation =>
          invitation.id === id ? updated : invitation,
        ),
      );
    } catch {
      setFailure('revokeFailed');
    }
  };

  return (
    <section
      className={cn(
        'bg-background border-input flex w-full max-w-2xl flex-col gap-6 rounded-lg border p-6',
        className,
      )}
    >
      <div className="flex flex-col gap-2">
        <Heading level={2}>{t('title')}</Heading>
        <Text variant="muted" size="sm">
          {t('description')}
        </Text>
      </div>

      {isEditable && (
        <form onSubmit={handleCreate} className="flex flex-col gap-3">
          <label htmlFor={emailId} className="text-sm font-medium">
            {t('email')}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <input
              id={emailId}
              type="email"
              required
              value={email}
              onChange={event => setEmail(event.target.value)}
              className="border-input bg-background text-foreground h-10 w-full rounded-md border px-3 text-sm"
            />
            <Button
              type="submit"
              isLoading={isPending}
              loadingLabel={t('create')}
              className="whitespace-nowrap"
            >
              {t('create')}
            </Button>
          </div>
        </form>
      )}

      {failure && (
        <p
          role="alert"
          className="border-warning bg-warning-soft text-foreground rounded-md border p-3 text-sm"
        >
          {t(failure)}
        </p>
      )}

      {link && (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${emailId}-link`} className="text-sm font-medium">
            {t('linkLabel')}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id={`${emailId}-link`}
              readOnly
              value={link}
              className="border-input bg-background text-foreground h-10 w-full rounded-md border px-3 text-sm"
            />
            <Button variant="outline" onClick={handleCopy}>
              {isCopied ? t('copied') : t('copy')}
            </Button>
          </div>
          <Text variant="muted" size="sm">
            {t('linkHint')}
          </Text>
        </div>
      )}

      <div className="flex flex-col gap-3">
        <Heading level={3} size="md">
          {t('listTitle')}
        </Heading>
        {invitations.length === 0 ? (
          <Text variant="muted">{t('empty')}</Text>
        ) : (
          <ul className="flex flex-col gap-2">
            {invitations.map(invitation => (
              <li
                key={invitation.id}
                className="border-input flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex flex-col">
                  <span className="text-sm font-medium">
                    {invitation.email}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {t('expires')}{' '}
                    {format.dateTime(new Date(invitation.expiresAt), {
                      dateStyle: 'medium',
                    })}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm">
                    {t(`status.${invitation.status}`)}
                  </span>
                  {isEditable && invitation.status === 'invited' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRevoke(invitation.id)}
                    >
                      {t('revoke')}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};
