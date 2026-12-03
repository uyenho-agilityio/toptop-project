import { UserRound } from 'lucide-react';
import { Card, Heading, Text } from '@/components/commons';
import { cn } from '@/utils';

type Field = 'name' | 'email' | 'role' | 'business';

type ProfileCardProps = Record<Field, string> & {
  /** Translated field names, passed in by the page. */
  labels: Record<Field, string>;
  className?: string;
};

const FIELDS: readonly Field[] = ['name', 'email', 'role', 'business'];

// The signed-in person's identity (T-19): name, email, role and Business.
// Controls live elsewhere: language and theme in the header, sign-out in the
// sidebar user row.
export const ProfileCard = ({
  labels,
  className,
  ...values
}: ProfileCardProps) => (
  <Card
    aria-labelledby="profile-name"
    className={cn('flex w-full max-w-lg flex-col gap-xl', className)}
  >
    <div className="flex items-center gap-md">
      <UserRound
        className="bg-primary-soft text-primary-text size-10 shrink-0 rounded-full p-sm"
        aria-hidden
      />
      <Heading level={2} id="profile-name" className="truncate">
        {values.name}
      </Heading>
    </div>
    <dl className="grid grid-cols-[auto_1fr] gap-x-xl gap-y-md">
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
  </Card>
);
