'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useId, useState, type SyntheticEvent } from 'react';
import {
  Alert,
  Badge,
  Button,
  Heading,
  Input,
  Text,
} from '@/components/commons';
import { createInvitation, HttpError, revokeInvitation } from '@/services';
import type { InvitationStatus, InvitationView, Variant } from '@/types';
import { cn } from '@/utils';

type InviteUserProps = {
  /** The Business's invitations when the page loaded. */
  initialInvitations: InvitationView[];
  /** Whether the viewer may invite or revoke (T-15). A view-only viewer sees the list only. */
  isEditable: boolean;
  className?: string;
};

type Failure = 'rateLimited' | 'failed' | 'revokeFailed';

// The color of each invitation status by its meaning: waiting is a warning,
// accepted is a success, and a revoked or expired invitation is closed.
const STATUS_VARIANTS: Record<InvitationStatus, Variant> = {
  invited: 'warning',
  accepted: 'success',
  revoked: 'secondary',
  expired: 'secondary',
};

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
        'bg-background border-input flex w-full max-w-2xl flex-col gap-xl rounded-lg border p-xl',
        className,
      )}
    >
      <div className="flex flex-col gap-sm">
        <Heading level={2}>{t('title')}</Heading>
        <Text variant="muted" size="sm">
          {t('description')}
        </Text>
      </div>

      {isEditable && (
        <form onSubmit={handleCreate} className="flex flex-col gap-md">
          <label htmlFor={emailId} className="text-sm font-medium">
            {t('email')}
          </label>
          <div className="flex flex-col gap-sm sm:flex-row sm:items-center sm:justify-between sm:gap-lg">
            <Input
              id={emailId}
              type="email"
              required
              value={email}
              onChange={event => setEmail(event.target.value)}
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

      {failure && <Alert>{t(failure)}</Alert>}

      {link && (
        <div className="flex flex-col gap-sm">
          <label htmlFor={`${emailId}-link`} className="text-sm font-medium">
            {t('linkLabel')}
          </label>
          <div className="flex flex-col gap-sm sm:flex-row">
            <Input id={`${emailId}-link`} readOnly value={link} />
            <Button variant="secondary" fill="outline" onClick={handleCopy}>
              {isCopied ? t('copied') : t('copy')}
            </Button>
          </div>
          <Text variant="muted" size="sm">
            {t('linkHint')}
          </Text>
        </div>
      )}

      <div className="flex flex-col gap-md">
        <Heading level={3} size="md">
          {t('listTitle')}
        </Heading>
        {invitations.length === 0 ? (
          <Text variant="muted">{t('empty')}</Text>
        ) : (
          <ul className="flex flex-col gap-sm">
            {invitations.map(invitation => (
              <li
                key={invitation.id}
                className="border-input flex flex-col gap-sm rounded-md border p-md sm:flex-row sm:items-center sm:justify-between"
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
                <div className="flex items-center gap-md">
                  <Badge variant={STATUS_VARIANTS[invitation.status]}>
                    {t(`status.${invitation.status}`)}
                  </Badge>
                  {isEditable && invitation.status === 'invited' && (
                    <Button
                      variant="secondary"
                      fill="ghost"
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
