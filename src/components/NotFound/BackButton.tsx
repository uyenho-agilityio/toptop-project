'use client';

import { useRouter } from '@/i18n';
import { Button } from '@/components/commons';

type BackButtonProps = {
  /** Translated button text, passed in by the caller. */
  label: string;
  /** Where to go when there is no earlier page to return to. */
  homeHref: string;
};

// Goes back to the previous page. A page opened directly (no history) goes
// to home instead, so the button always does something useful.
export const BackButton = ({ label, homeHref }: BackButtonProps) => {
  const router = useRouter();

  const handleClick = () => {
    if (window.history.length > 1) {
      router.back();
    } else {
      router.push(homeHref);
    }
  };

  return (
    <Button variant="secondary" fill="outline" onClick={handleClick}>
      {label}
    </Button>
  );
};
