import { UserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card, Heading, Text } from '@/components/commons';
import { cn } from '@/utils';

type Field = 'name' | 'email' | 'role' | 'business';

type ProfileCardProps = Record<Field, string> & {
  /** Translated field names, passed in by the page. */
  labels: Record<Field, string>;
  /** Actions under the details, such as the language switch and sign-out. */
  children?: ReactNode;
  className?: string;
};

const FIELDS: readonly Field[] = ['name', 'email', 'role', 'business'];

// The signed-in person's profile (T-19): name, email, role and Business.
export const ProfileCard = ({
  labels,
  children,
  className,
  ...values
}: ProfileCardProps) => (
  <Card
    aria-labelledby="profile-name"
    className={cn('flex w-full max-w-lg flex-col gap-5', className)}
  >
    <div className="flex items-center gap-3">
      <UserRound
        className="bg-background text-muted-foreground size-10 shrink-0 rounded-full p-2"
        aria-hidden
      />
      <Heading level={2} id="profile-name" className="truncate">
        {values.name}
      </Heading>
    </div>
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3">
      {FIELDS.map(field => (
        <div key={field} className="contents">
          <dt>
            <Text as="span" size="sm" variant="muted">
              {labels[field]}
            </Text>
          </dt>
          <dd className="min-w-0 truncate">
            <Text as="span" size="sm">
              {values[field]}
            </Text>
          </dd>
        </div>
      ))}
    </dl>
    {children && (
      <div className="border-border flex flex-wrap items-center gap-3 border-t pt-4">
        {children}
      </div>
    )}
  </Card>
);
