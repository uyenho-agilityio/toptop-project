import { useTranslations } from 'next-intl';
import { buttonVariants } from '@/components/ui';
import { Heading, Text } from '@/components/commons';
import { cn } from '@/utils';

type MockAuthorizeProps = {
  approveHref: string;
  approveManyHref: string;
  approveShortHref: string;
  denyHref: string;
};

// The fake authorization page of the mock platform (T-31A, Q-CON-1 `mock`). Each
// link goes to the app's callback with the answer it names; no platform is called.
export const MockAuthorize = ({
  approveHref,
  approveManyHref,
  approveShortHref,
  denyHref,
}: MockAuthorizeProps) => {
  const t = useTranslations('MockAuthorize');
  const actions = [
    {
      href: approveHref,
      label: t('approve'),
      variant: 'primary' as const,
      fill: 'solid' as const,
    },
    {
      href: approveManyHref,
      label: t('approveMany'),
      variant: 'secondary' as const,
      fill: 'outline' as const,
    },
    {
      href: approveShortHref,
      label: t('approveShort'),
      variant: 'secondary' as const,
      fill: 'outline' as const,
    },
    {
      href: denyHref,
      label: t('deny'),
      variant: 'secondary' as const,
      fill: 'ghost' as const,
    },
  ];

  return (
    <section className="bg-surface border-border shadow-xs flex w-full max-w-md flex-col gap-xl rounded-xl border p-xl">
      <div className="flex flex-col gap-sm">
        <Heading level={2}>{t('title')}</Heading>
        <Text variant="muted" size="sm">
          {t('description')}
        </Text>
      </div>
      <div
        role="group"
        aria-label={t('groupLabel')}
        className="flex flex-col gap-sm"
      >
        {actions.map(action => (
          <a
            key={action.label}
            href={action.href}
            className={cn(
              buttonVariants({
                variant: action.variant,
                fill: action.fill,
                size: 'md',
              }),
            )}
          >
            {action.label}
          </a>
        ))}
      </div>
    </section>
  );
};
