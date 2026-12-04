import { useTranslations } from 'next-intl';
import { Button, Text } from '@/components/commons';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui';

// The confirmation before a manual entry is saved (spec T-40): it repeats the
// shop, the record type and its key values. Nothing is written until "Save record".

export type ConfirmRow = { label: string; value: string };

type ManualEntryConfirmProps = {
  isOpen: boolean;
  rows: ConfirmRow[];
  isSaving: boolean;
  /** The translated reason the save failed, or null. */
  failure: string | null;
  onConfirm: () => void;
  onOpenChange: (isOpen: boolean) => void;
};

export const ManualEntryConfirm = ({
  isOpen,
  rows,
  isSaving,
  failure,
  onConfirm,
  onOpenChange,
}: ManualEntryConfirmProps) => {
  const t = useTranslations('ManualEntry');
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t('confirm.close')}>
        <div className="flex flex-col gap-xl">
          <div className="flex flex-col gap-sm">
            <DialogTitle className="text-lg">{t('confirm.title')}</DialogTitle>
            <DialogDescription>{t('confirm.description')}</DialogDescription>
          </div>

          <dl className="grid grid-cols-[auto_1fr] gap-x-md gap-y-sm text-sm">
            {rows.map(row => (
              <div key={row.label} className="contents">
                <dt className="text-muted-foreground">{row.label}</dt>
                <dd className="min-w-0 font-medium break-words tabular-nums">
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>

          {failure && (
            <Text variant="error" size="sm" role="alert">
              {failure}
            </Text>
          )}

          <div className="flex justify-end gap-sm">
            <Button
              variant="secondary"
              fill="ghost"
              onClick={() => onOpenChange(false)}
            >
              {t('confirm.cancel')}
            </Button>
            <Button
              isLoading={isSaving}
              loadingLabel={t('saving')}
              onClick={onConfirm}
            >
              {t('confirm.submit')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
