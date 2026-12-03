import { LockKeyhole } from 'lucide-react';
import { Button, Card, Heading, Text } from '@/components/commons';
import { cn } from '@/utils';

type NoAccessNoticeProps = {
  /** Translated texts, passed in by the page (design Q11). */
  title: string;
  body: string;
  signOutLabel: string;
  /** The Server Action that signs the person out (design Q14). */
  signOutAction: () => Promise<void>;
  className?: string;
};

// What a signed-in person without access sees (T-10, Q-SYS-2): they have no
// access yet and should contact an Admin. The only action is to sign out.
export const NoAccessNotice = ({
  title,
  body,
  signOutLabel,
  signOutAction,
  className,
}: NoAccessNoticeProps) => (
  <Card
    size="lg"
    aria-labelledby="no-access-title"
    className={cn(
      'flex w-full max-w-md flex-col items-center gap-lg text-center',
      className,
    )}
  >
    <span className="bg-warning-soft text-warning-text flex size-14 items-center justify-center rounded-full">
      <LockKeyhole className="size-7" aria-hidden />
    </span>
    <Heading level={1} id="no-access-title">
      {title}
    </Heading>
    <Text size="sm" variant="muted">
      {body}
    </Text>
    <form action={signOutAction}>
      <Button variant="secondary" fill="outline" type="submit">
        {signOutLabel}
      </Button>
    </form>
  </Card>
);
