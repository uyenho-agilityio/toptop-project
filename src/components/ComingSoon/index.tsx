import { Hourglass } from 'lucide-react';
import { Card, Heading, Text } from '@/components/commons';
import { cn } from '@/utils';

type ComingSoonProps = {
  /** The module or page name. */
  title: string;
  /** Translated texts, passed in by the page. */
  status: string;
  body: string;
  className?: string;
};

// Placeholder for a menu item whose module has not shipped yet (Q-FND-7).
export const ComingSoon = ({
  title,
  status,
  body,
  className,
}: ComingSoonProps) => (
  <Card
    className={cn(
      'flex flex-col items-center gap-md p-2xl text-center',
      className,
    )}
  >
    <Hourglass className="text-primary size-icon-xl" aria-hidden />
    <Heading level={2}>{title}</Heading>
    <Text size="sm" className="text-warning-text font-medium">
      {status}
    </Text>
    <Text size="sm" variant="muted" className="max-w-md">
      {body}
    </Text>
  </Card>
);
