'use client';

import { Moon, Sun } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/commons';
import { useTheme } from '@/hooks';

type ThemeToggleProps = {
  className?: string;
};

/**
 * Switches between the light and dark theme and remembers the choice. It does
 * not know the active theme: both icons are rendered and CSS shows one.
 */
export const ThemeToggle = ({ className }: ThemeToggleProps) => {
  const t = useTranslations('Shell');
  const { toggleTheme } = useTheme();

  return (
    <Button
      variant="secondary"
      fill="outline"
      size="sm"
      aria-label={t('switchTheme')}
      title={t('switchTheme')}
      onClick={toggleTheme}
      className={className}
    >
      <Moon className="size-4 dark:hidden" aria-hidden />
      <Sun className="hidden size-4 dark:block" aria-hidden />
    </Button>
  );
};
