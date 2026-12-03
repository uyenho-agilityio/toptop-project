import { Link } from '@/i18n';
import { Card, Heading, Text } from '@/components/commons';
import { cn } from '@/utils';
import { BackButton } from './BackButton';

type NotFoundProps = {
  /** Translated texts, passed in by the page. */
  title: string;
  body: string;
  backLabel: string;
  homeLabel: string;
  /** The home page, as an app path (the locale is added by the router). */
  homeHref: string;
  className?: string;
};

// Shown for a missing page, and for a page hidden from the person (for
// example Members or Settings without access). It never says which one it is.
export const NotFound = ({
  title,
  body,
  backLabel,
  homeLabel,
  homeHref,
  className,
}: NotFoundProps) => (
  <Card
    size="lg"
    aria-labelledby="not-found-title"
    className={cn(
      'flex w-full max-w-md flex-col items-center gap-lg text-center',
      className,
    )}
  >
    <Text
      as="span"
      aria-hidden
      className="text-primary text-6xl leading-none font-bold"
    >
      404
    </Text>
    <Heading level={1} id="not-found-title">
      {title}
    </Heading>
    <Text size="sm" variant="muted">
      {body}
    </Text>
    <div className="flex flex-wrap items-center justify-center gap-lg">
      <BackButton label={backLabel} homeHref={homeHref} />
      <Link
        href={homeHref}
        className="text-primary hover:text-primary/80 text-sm font-medium underline-offset-4 hover:underline"
      >
        {homeLabel}
      </Link>
    </div>
  </Card>
);
