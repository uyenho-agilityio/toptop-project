'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState, type ChangeEvent } from 'react';
import { Button, Text } from '@/components/commons';
import { DEFAULT_WARN_DAYS } from '@/constants';
import { getExpirySetting, setExpirySetting } from '@/services';

type ExpirySettingFormProps = {
  /** Only an Admin may change the Business's warning window (spec Q-TRK-3). */
  canChange: boolean;
};

// The warning window before a lot expires, in days (T-68, spec m3-inventory Q-TRK-3). Everyone
// with inventory access reads it; an Admin saves a new one.
export const ExpirySettingForm = ({ canChange }: ExpirySettingFormProps) => {
  const t = useTranslations('ExpirySetting');
  const [warnDays, setWarnDays] = useState(DEFAULT_WARN_DAYS);
  const [saved, setSaved] = useState(DEFAULT_WARN_DAYS);
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    getExpirySetting()
      .then(setting => {
        if (!isCurrent) return;
        setWarnDays(setting.warnDays);
        setSaved(setting.warnDays);
      })
      .catch(() => {
        if (isCurrent) setIsError(true);
      });
    return () => {
      isCurrent = false;
    };
  }, []);

  const handleSave = async () => {
    try {
      const next = await setExpirySetting(warnDays);
      setSaved(next.warnDays);
      setWarnDays(next.warnDays);
      setIsError(false);
    } catch {
      setIsError(true);
    }
  };

  return (
    <div className="flex flex-wrap items-end gap-sm">
      <label className="flex items-center gap-sm text-sm">
        <span className="text-primary-text">{t('label')}</span>
        <input
          type="number"
          min={1}
          max={365}
          step={1}
          value={warnDays}
          disabled={!canChange}
          onChange={(event: ChangeEvent<HTMLInputElement>) =>
            setWarnDays(Number(event.target.value))
          }
          className="w-24 rounded-md border border-border bg-background px-sm py-xs"
        />
      </label>
      {canChange && (
        <Button
          variant="secondary"
          fill="outline"
          disabled={warnDays === saved}
          onClick={handleSave}
        >
          {t('save')}
        </Button>
      )}
      {isError && (
        <Text variant="error" size="sm">
          {t('errors.save')}
        </Text>
      )}
    </div>
  );
};
