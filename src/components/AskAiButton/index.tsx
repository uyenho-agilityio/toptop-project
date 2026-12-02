import { Sparkles } from 'lucide-react';

type AskAiButtonProps = {
  /** The translated name, read by screen readers. */
  label: string;
  /** The translated hint shown on hover; the behavior arrives in M7. */
  hint: string;
};

// The Ask AI entry (Q-FND-6): a round icon button fixed to the bottom-right
// corner. The shell shows it to Admins only. Its behavior arrives in M7.
export const AskAiButton = ({ label, hint }: AskAiButtonProps) => (
  <button
    type="button"
    disabled
    aria-label={label}
    title={hint}
    className="bg-primary text-primary-foreground fixed right-6 bottom-6 z-40 flex size-14 items-center justify-center rounded-full shadow-lg disabled:opacity-70"
  >
    <Sparkles className="size-6" aria-hidden />
  </button>
);
