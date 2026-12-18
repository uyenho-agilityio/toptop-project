'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button, Text } from '@/components/commons';
import { getCostSettings, setCostSetting } from '@/services';
import type { CostSetting, CostSplitSetting } from '@/schemas';

type CostSettingsProps = {
  platform: CostSetting['platform'];
  /** Only an Admin may change the rates (spec Q-PRF-3). */
  canChange: boolean;
};

type Form = {
  mode: 'total' | 'split';
  total: string;
  platformFee: string;
  transactionFee: string;
  transactionFixed: string;
  otherFee: string;
  shipping: string;
  packaging: string;
};

const EMPTY_FORM: Form = {
  mode: 'total',
  total: '',
  platformFee: '',
  transactionFee: '',
  transactionFixed: '',
  otherFee: '',
  shipping: '',
  packaging: '',
};

// A percentage typed by the Admin, stored as a fraction of the order value (21% is 0.21).
const toRate = (percent: string) =>
  percent === '' ? null : Number(percent) / 100;
const toAmount = (value: string) => (value === '' ? null : Number(value));

const toSplit = (form: Form): CostSplitSetting | null =>
  form.mode !== 'split'
    ? null
    : {
        platformFeeRate: toRate(form.platformFee) ?? 0,
        transactionFeeRate: toRate(form.transactionFee) ?? 0,
        transactionFeeFixed: toAmount(form.transactionFixed) ?? 0,
        otherFeeRate: toRate(form.otherFee) ?? 0,
      };

const toForm = (setting: CostSetting | undefined): Form => {
  if (!setting) return EMPTY_FORM;
  const split = setting.split;
  return {
    mode: split ? 'split' : 'total',
    total: setting.totalRate === null ? '' : String(setting.totalRate * 100),
    platformFee: split ? String(split.platformFeeRate * 100) : '',
    transactionFee: split ? String(split.transactionFeeRate * 100) : '',
    transactionFixed: split ? String(split.transactionFeeFixed) : '',
    otherFee: split ? String(split.otherFeeRate * 100) : '',
    shipping:
      setting.shippingPerOrder === null ? '' : String(setting.shippingPerOrder),
    packaging:
      setting.packagingPerOrder === null
        ? ''
        : String(setting.packagingPerOrder),
  };
};

// The estimate rates of one platform (T-26, spec m4-profit-engine Q-PRF-3). Nothing is pre-filled;
// the Admin enters one total rate, or a split by fee type, and the shipping and packaging per order.
export const CostSettings = ({ platform, canChange }: CostSettingsProps) => {
  const t = useTranslations('CostSettings');
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    getCostSettings()
      .then(settings => {
        if (!isCurrent) return;
        setForm(toForm(settings.find(item => item.platform === platform)));
      })
      .catch(() => {
        if (isCurrent) setIsError(true);
      });
    return () => {
      isCurrent = false;
    };
  }, [platform]);

  const update = (key: keyof Form) => (value: string) =>
    setForm(current => ({ ...current, [key]: value }));

  const handleSave = async () => {
    try {
      await setCostSetting({
        platform,
        totalRate: form.mode === 'total' ? toRate(form.total) : null,
        split: toSplit(form),
        shippingPerOrder: toAmount(form.shipping),
        packagingPerOrder: toAmount(form.packaging),
      });
      setIsError(false);
    } catch {
      setIsError(true);
    }
  };

  const field = (label: string, key: keyof Form, step: string) => (
    <label className="flex w-fit flex-col gap-xs text-sm">
      <span className="text-foreground font-semibold">{label}</span>
      {/* Zero width, filled to the label: the field is as wide as its title, not a fixed size. */}
      <input
        type="number"
        min={0}
        step={step}
        value={form[key]}
        disabled={!canChange}
        onChange={event => update(key)(event.target.value)}
        className="min-w-full w-0 rounded-md border border-border bg-background px-sm py-xs"
      />
    </label>
  );

  return (
    <div className="flex flex-col gap-md">
      <fieldset className="flex flex-wrap gap-md text-sm">
        <label className="flex items-center gap-xs">
          <input
            type="radio"
            name={`${platform}-mode`}
            checked={form.mode === 'total'}
            disabled={!canChange}
            onChange={() => update('mode')('total')}
          />
          {t('modeTotal')}
        </label>
        <label className="flex items-center gap-xs">
          <input
            type="radio"
            name={`${platform}-mode`}
            checked={form.mode === 'split'}
            disabled={!canChange}
            onChange={() => update('mode')('split')}
          />
          {t('modeSplit')}
        </label>
      </fieldset>

      <div className="flex flex-wrap gap-md">
        {form.mode === 'total' ? (
          field(t('totalRate'), 'total', '0.1')
        ) : (
          <>
            {field(t('platformFee'), 'platformFee', '0.1')}
            {field(t('transactionFee'), 'transactionFee', '0.1')}
            {field(t('transactionFixed'), 'transactionFixed', '1')}
            {field(t('otherFee'), 'otherFee', '0.1')}
          </>
        )}
        {field(t('shipping'), 'shipping', '1')}
        {field(t('packaging'), 'packaging', '1')}
      </div>

      <Text size="sm" variant="muted">
        {t('note')}
      </Text>

      {canChange && (
        <Button
          variant="secondary"
          fill="outline"
          onClick={handleSave}
          className="self-start"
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
