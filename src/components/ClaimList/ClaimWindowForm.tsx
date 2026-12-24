'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n';
import { useState } from 'react';
import { Button, Card, Heading, Text } from '@/components/commons';
import {
  CLAIM_WINDOW_HOURS_MAX,
  CLAIM_WINDOW_HOURS_MIN,
  SHOP_PLATFORM_LABELS,
  SHOP_PLATFORMS,
} from '@/constants';
import { saveClaimWindow } from '@/services';
import type { ClaimWindows } from '@/types';

type ClaimWindowFormProps = {
  windows: ClaimWindows;
};

// The Admin's Response window per platform (T-143, Q-CLM-2, Q-CLM-9). Hours are whole numbers
// from 1 to 720; the server checks them again.
export const ClaimWindowForm = ({ windows }: ClaimWindowFormProps) => {
  const t = useTranslations('ClaimWindow');
  const router = useRouter();
  const [values, setValues] = useState<ClaimWindows>(windows);
  const [message, setMessage] = useState<string | null>(null);

  const save = async () => {
    setMessage(null);
    try {
      for (const platform of SHOP_PLATFORMS) {
        if (values[platform] !== windows[platform])
          await saveClaimWindow(platform, values[platform]);
      }
      setMessage(t('saved'));
      router.refresh();
    } catch {
      setMessage(t('failed'));
    }
  };

  return (
    <Card>
      <Heading level={3}>{t('title')}</Heading>
      <Text>{t('help')}</Text>
      {SHOP_PLATFORMS.map(platform => (
        <label key={platform} className="flex items-center gap-2 text-sm">
          {t('platformHours', { platform: SHOP_PLATFORM_LABELS[platform] })}
          <input
            type="number"
            min={CLAIM_WINDOW_HOURS_MIN}
            max={CLAIM_WINDOW_HOURS_MAX}
            step={1}
            value={values[platform]}
            onChange={event =>
              setValues(current => ({
                ...current,
                [platform]: Number(event.target.value),
              }))
            }
            className="w-24 rounded-md border px-2 py-1"
          />
        </label>
      ))}
      <Button type="button" onClick={save}>
        {t('save')}
      </Button>
      {message && <Text>{message}</Text>}
    </Card>
  );
};
