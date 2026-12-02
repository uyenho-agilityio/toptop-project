'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, Heading, Text } from '@/components/commons';
import { APP_MODULES, USER_HIDDEN_MODULES } from '@/constants';
import { removeMember, setMemberAccess } from '@/services';
import type { MemberView, ModuleCode } from '@/types';
import { cn } from '@/utils';

type MemberListProps = {
  /** The Business's members when the page loaded. */
  initialMembers: MemberView[];
  /** Whether the viewer may change access or remove (T-15). A view-only viewer sees the list only. */
  isEditable: boolean;
  className?: string;
};

type Failure = 'accessFailed' | 'removeFailed';

// The Admin's member list (T-18): each member's role and access. A User has one
// switch per module (View on, No Access off); an Admin has every module from the
// role. An Admin can also remove a User, after a confirmation.
export const MemberList = ({
  initialMembers,
  isEditable,
  className,
}: MemberListProps) => {
  const t = useTranslations('Members');
  const tModules = useTranslations('Shell.modules');
  const [members, setMembers] = useState(initialMembers);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [pendingRemoveId, setPendingRemoveId] = useState<string | null>(null);

  // Tax is never granted to a User, so it has no switch.
  const switchable = APP_MODULES.filter(
    module => !(USER_HIDDEN_MODULES as readonly string[]).includes(module),
  );

  const handleToggle = async (
    member: MemberView,
    module: ModuleCode,
    isGranted: boolean,
  ) => {
    setFailure(null);
    try {
      const updated = await setMemberAccess(member.id, {
        module,
        level: isGranted ? 'none' : 'view',
      });
      setMembers(current =>
        current.map(row =>
          row.id === member.id ? { ...row, modules: updated.modules } : row,
        ),
      );
    } catch {
      setFailure('accessFailed');
    }
  };

  const handleRemove = async (memberId: string) => {
    setFailure(null);
    try {
      await removeMember(memberId);
      setMembers(current => current.filter(row => row.id !== memberId));
      setPendingRemoveId(null);
    } catch {
      setFailure('removeFailed');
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

      {failure && (
        <p
          role="alert"
          className="border-warning bg-warning-soft text-foreground rounded-md border p-3 text-sm"
        >
          {t(failure)}
        </p>
      )}

      <ul className="flex flex-col gap-3">
        {members.map(member => {
          const isAdmin = member.role === 'admin';
          return (
            <li
              key={member.id}
              className="border-input flex flex-col gap-3 rounded-md border p-3"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col">
                  <span className="text-sm font-medium">{member.name}</span>
                  <span className="text-muted-foreground text-xs">
                    {member.email}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm">
                    {isAdmin ? t('roleAdmin') : t('roleUser')}
                  </span>
                  {isEditable && !isAdmin && pendingRemoveId !== member.id && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setPendingRemoveId(member.id)}
                    >
                      {t('remove')}
                    </Button>
                  )}
                  {isEditable && !isAdmin && pendingRemoveId === member.id && (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setPendingRemoveId(null)}
                      >
                        {t('cancel')}
                      </Button>
                      <Button size="sm" onClick={() => handleRemove(member.id)}>
                        {t('confirmRemove')}
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {isAdmin ? (
                <Text variant="muted" size="sm">
                  {t('allModules')}
                </Text>
              ) : (
                isEditable && (
                  <div className="flex flex-wrap gap-x-5 gap-y-2">
                    {switchable.map(module => {
                      const isGranted = member.modules.includes(module);
                      return (
                        <label
                          key={module}
                          className="flex items-center gap-2 text-sm"
                        >
                          <input
                            type="checkbox"
                            checked={isGranted}
                            onChange={() =>
                              handleToggle(member, module, isGranted)
                            }
                            className="accent-primary h-4 w-4"
                          />
                          <span>{tModules(module)}</span>
                        </label>
                      );
                    })}
                  </div>
                )
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
};
