import { useTranslations } from 'next-intl';
import { useId, type ReactElement, type ReactNode } from 'react';
import { Button, Input, Text } from '@/components/commons';
import { ORDER_STATUSES, type ManualEntryRecordType } from '@/constants';

// The fields of each record type (spec Q-MAN-1). Values are the text the Admin
// types; the schema reads them. Errors are codes, translated here.

export type FieldValues = Record<string, string>;
export type LineValues = Record<string, string>;

// The visible error code of each field key: `spendDate`, or `lines.0.quantity`.
export type FieldErrors = Record<string, string | undefined>;

type FieldsProps = {
  recordType: ManualEntryRecordType;
  values: FieldValues;
  lines: LineValues[];
  errors: FieldErrors;
  onValueChange: (key: string, value: string) => void;
  onLineChange: (index: number, field: string, value: string) => void;
  onBlur: (key: string) => void;
  onAddLine: () => void;
  onRemoveLine: (index: number) => void;
};

// One field: its label, an optional hint and whether it may be left blank.
type FieldSpec = {
  name: string;
  label: string;
  hint?: 'day' | 'time' | 'amount' | 'signedAmount';
  optional?: boolean;
};

const useErrorText = () => {
  const t = useTranslations('ManualEntry');
  return (code: string) => t(`errors.${code}`);
};

// A text or select control with its label, hint and error, linked for screen
// readers. The error shows under the field (the caller decides when).
const FieldControl = ({
  fieldKey,
  label,
  hint,
  value,
  error,
  onChange,
  onBlur,
  children,
}: {
  fieldKey: string;
  label: string;
  hint: string | undefined;
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
  onBlur: (key: string) => void;
  children?: ReactElement;
}) => {
  const errorText = useErrorText();
  const id = useId();
  const hintId = useId();
  const errorId = useId();
  const describedBy = [hint ? hintId : '', error ? errorId : '']
    .filter(Boolean)
    .join(' ');
  const control = children ?? (
    <Input
      id={id}
      value={value}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy || undefined}
      onChange={event => onChange(event.target.value)}
      onBlur={() => onBlur(fieldKey)}
    />
  );

  return (
    <div className="flex min-w-0 flex-col gap-xs">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {control}
      {hint && (
        <Text as="span" size="xs" variant="muted" id={hintId}>
          {hint}
        </Text>
      )}
      {error && (
        <Text as="span" size="sm" variant="error" id={errorId}>
          {errorText(error)}
        </Text>
      )}
    </div>
  );
};

// A field row driven by a spec: name, label, hint and optional flag.
const SpecField = ({
  spec,
  value,
  error,
  onChange,
  onBlur,
}: {
  spec: FieldSpec;
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
  onBlur: (key: string) => void;
}) => {
  const t = useTranslations('ManualEntry');
  const hint = [
    spec.hint ? t(`hints.${spec.hint}`) : '',
    spec.optional ? t('hints.optional') : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <FieldControl
      fieldKey={spec.name}
      label={spec.label}
      hint={hint || undefined}
      value={value}
      error={error}
      onChange={onChange}
      onBlur={onBlur}
    />
  );
};

const Grid = ({ children }: { children: ReactNode }) => (
  <div className="grid grid-cols-1 gap-md sm:grid-cols-2">{children}</div>
);

// The status of an order, from the same list as the schema (ORDER_STATUSES).
const StatusField = ({
  value,
  error,
  onChange,
  onBlur,
}: {
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
  onBlur: (key: string) => void;
}) => {
  const t = useTranslations('ManualEntry');
  const id = useId();
  return (
    <FieldControl
      fieldKey="status"
      label={t('fields.status')}
      hint={undefined}
      value={value}
      error={error}
      onChange={onChange}
      onBlur={onBlur}
    >
      <select
        id={id}
        value={value}
        aria-invalid={error ? true : undefined}
        onChange={event => onChange(event.target.value)}
        onBlur={() => onBlur('status')}
        className="border-border bg-background text-foreground focus-visible:ring-ring h-control-md w-full min-w-0 rounded-md border px-md text-sm focus-visible:ring-2 focus-visible:outline-none aria-invalid:border-error"
      >
        <option value="">{t('chooseStatus')}</option>
        {ORDER_STATUSES.map(status => (
          <option key={status} value={status}>
            {t(`statuses.${status}`)}
          </option>
        ))}
      </select>
    </FieldControl>
  );
};

const ORDER_HEADER: FieldSpec[] = [
  { name: 'platformOrderId', label: 'fields.platformOrderId' },
  { name: 'orderTime', label: 'fields.orderTime', hint: 'time' },
];

const ORDER_LINE: FieldSpec[] = [
  { name: 'sku', label: 'fields.sku' },
  { name: 'productName', label: 'fields.productName', optional: true },
  { name: 'quantity', label: 'fields.quantity' },
  { name: 'unitPrice', label: 'fields.unitPrice', hint: 'amount' },
  {
    name: 'discount',
    label: 'fields.discount',
    hint: 'amount',
    optional: true,
  },
];

const AD_SPEND: FieldSpec[] = [
  { name: 'spendDate', label: 'fields.spendDate', hint: 'day' },
  { name: 'campaignId', label: 'fields.campaignId', optional: true },
  { name: 'campaignName', label: 'fields.campaignName' },
  { name: 'spend', label: 'fields.spend', hint: 'amount' },
  { name: 'impressions', label: 'fields.impressions', optional: true },
  { name: 'clicks', label: 'fields.clicks', optional: true },
  {
    name: 'attributedRevenue',
    label: 'fields.attributedRevenue',
    hint: 'amount',
    optional: true,
  },
];

const SETTLEMENT: FieldSpec[] = [
  { name: 'settlementId', label: 'fields.settlementId' },
  { name: 'settledDate', label: 'fields.settledDate', hint: 'day' },
  { name: 'platformOrderId', label: 'fields.platformOrderId', optional: true },
  { name: 'lineReference', label: 'fields.lineReference', optional: true },
  {
    name: 'grossAmount',
    label: 'fields.grossAmount',
    hint: 'amount',
    optional: true,
  },
  {
    name: 'platformFee',
    label: 'fields.platformFee',
    hint: 'signedAmount',
    optional: true,
  },
  {
    name: 'transactionFee',
    label: 'fields.transactionFee',
    hint: 'signedAmount',
    optional: true,
  },
  {
    name: 'shippingFee',
    label: 'fields.shippingFee',
    hint: 'signedAmount',
    optional: true,
  },
  {
    name: 'adjustments',
    label: 'fields.adjustments',
    hint: 'signedAmount',
    optional: true,
  },
  {
    name: 'withheldTax',
    label: 'fields.withheldTax',
    hint: 'signedAmount',
    optional: true,
  },
  { name: 'netAmount', label: 'fields.netAmount', hint: 'signedAmount' },
];

// A row of specs in a grid, for values held by name (not by line).
const SpecGrid = ({
  specs,
  values,
  errors,
  onValueChange,
  onBlur,
  labelFor,
}: {
  specs: FieldSpec[];
  values: FieldValues;
  errors: FieldErrors;
  onValueChange: (key: string, value: string) => void;
  onBlur: (key: string) => void;
  labelFor: (spec: FieldSpec) => string;
}) => {
  return (
    <Grid>
      {specs.map(spec => (
        <SpecField
          key={spec.name}
          spec={{ ...spec, label: labelFor(spec) }}
          value={values[spec.name] ?? ''}
          error={errors[spec.name]}
          onChange={value => onValueChange(spec.name, value)}
          onBlur={onBlur}
        />
      ))}
    </Grid>
  );
};

// An order: its header fields, then one block per line. At least one line.
const OrderFields = ({
  values,
  lines,
  errors,
  onValueChange,
  onLineChange,
  onBlur,
  onAddLine,
  onRemoveLine,
}: FieldsProps) => {
  const t = useTranslations('ManualEntry');
  return (
    <div className="flex flex-col gap-lg">
      <Grid>
        {ORDER_HEADER.map(spec => (
          <SpecField
            key={spec.name}
            spec={{ ...spec, label: t(spec.label) }}
            value={values[spec.name] ?? ''}
            error={errors[spec.name]}
            onChange={value => onValueChange(spec.name, value)}
            onBlur={onBlur}
          />
        ))}
        <StatusField
          value={values.status ?? ''}
          error={errors.status}
          onChange={value => onValueChange('status', value)}
          onBlur={onBlur}
        />
        <SpecField
          spec={{
            name: 'buyerNote',
            label: t('fields.buyerNote'),
            optional: true,
          }}
          value={values.buyerNote ?? ''}
          error={errors.buyerNote}
          onChange={value => onValueChange('buyerNote', value)}
          onBlur={onBlur}
        />
      </Grid>

      {lines.map((line, index) => (
        <fieldset
          key={index}
          className="border-border flex flex-col gap-md rounded-lg border p-md"
        >
          <legend className="px-xs text-sm font-medium">
            {t('line', { number: index + 1 })}
          </legend>
          <Grid>
            {ORDER_LINE.map(spec => {
              const key = `lines.${index}.${spec.name}`;
              return (
                <SpecField
                  key={spec.name}
                  spec={{ ...spec, label: t(spec.label) }}
                  value={line[spec.name] ?? ''}
                  error={errors[key]}
                  onChange={value => onLineChange(index, spec.name, value)}
                  onBlur={() => onBlur(key)}
                />
              );
            })}
          </Grid>
          <div className="flex justify-end">
            <Button
              variant="secondary"
              fill="ghost"
              size="sm"
              disabled={lines.length === 1}
              aria-label={t('removeLine', { number: index + 1 })}
              onClick={() => onRemoveLine(index)}
            >
              {t('removeLineButton')}
            </Button>
          </div>
        </fieldset>
      ))}

      <div>
        <Button variant="primary" fill="outline" size="sm" onClick={onAddLine}>
          {t('addLine')}
        </Button>
      </div>
    </div>
  );
};

// The fields of the chosen record type. Each one is validated by the schema the
// import uses; the errors here are what the schema reported for that key.
export const ManualEntryFields = (props: FieldsProps) => {
  const t = useTranslations('ManualEntry');
  if (props.recordType === 'order') return <OrderFields {...props} />;

  const specs = props.recordType === 'ad_spend' ? AD_SPEND : SETTLEMENT;
  return (
    <SpecGrid
      specs={specs}
      values={props.values}
      errors={props.errors}
      onValueChange={props.onValueChange}
      onBlur={props.onBlur}
      labelFor={spec => t(spec.label)}
    />
  );
};
