import { useTranslations } from 'next-intl';
import { useId } from 'react';
import {
  Button,
  Input,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Text,
} from '@/components/commons';
import {
  MANUAL_ORDER_OUTCOMES,
  ORDER_STATUSES,
  type ManualEntryRecordType,
} from '@/constants';
import { formatVndInput, isEndedOrder } from '@/utils';
import {
  AD_SPEND,
  ORDER_HEADER,
  ORDER_LINE,
  SETTLEMENT,
  type FieldSpec,
} from './specs';

// The fields of each record type (spec Q-MAN-1). An order has one header and a table
// of lines; ad spend and settlement lines are tables, one row per record. Values are
// the text the Admin types; the schema reads them. Errors are codes, translated here.

export type FieldValues = Record<string, string>;
export type LineValues = Record<string, string>;

// The error code of each field key: `spendDate` in the header, `rows.0.spendDate`
// or `lines.0.quantity` in a table.
export type FieldErrors = Record<string, string | undefined>;

type FieldsProps = {
  recordType: ManualEntryRecordType;
  header: FieldValues;
  lines: LineValues[];
  rows: FieldValues[];
  errors: FieldErrors;
  onHeaderChange: (key: string, value: string) => void;
  onLineChange: (index: number, field: string, value: string) => void;
  onAddLine: () => void;
  onRemoveLine: (index: number) => void;
  onRowChange: (index: number, field: string, value: string) => void;
  onAddRow: () => void;
  onRemoveRow: (index: number) => void;
  onBlur: (key: string) => void;
};

// The hint under a column or field: its format, and "Optional" when it may be left blank.
const useHint = () => {
  const t = useTranslations('ManualEntry');
  return (spec: FieldSpec) =>
    [
      spec.hint ? t(`hints.${spec.hint}`) : '',
      spec.optional ? t('hints.optional') : '',
    ]
      .filter(Boolean)
      .join(' · ');
};

// A money field (an amount or a signed amount) is shown grouped by thousands as it is typed.
const isMoneySpec = (spec: FieldSpec) =>
  spec.hint === 'amount' || spec.hint === 'signedAmount';

// The header fields that are selects: the status, and the outcome of an ended order.
const SELECT_FIELDS = ['status', 'outcome'];

const selectOptionsOf = (name: string, t: (key: string) => string) =>
  name === 'outcome'
    ? [
        { value: '', label: t('chooseOutcome') },
        ...MANUAL_ORDER_OUTCOMES.map(outcome => ({
          value: outcome,
          label: t(`outcomes.${outcome}`),
        })),
      ]
    : [
        { value: '', label: t('chooseStatus') },
        ...ORDER_STATUSES.map(status => ({
          value: status,
          label: t(`statuses.${status}`),
        })),
      ];

// One field of the order header: a text box, or a select.
const HeaderField = ({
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
  const hintFor = useHint();
  const id = useId();
  const hintId = useId();
  const errorId = useId();
  const hint = hintFor(spec);
  const describedBy =
    [hint ? hintId : '', error ? errorId : ''].filter(Boolean).join(' ') ||
    undefined;
  const invalid = error ? true : undefined;

  return (
    <div className="flex min-w-0 flex-col gap-xs">
      <label htmlFor={id} className="text-sm font-medium">
        {t(spec.label)}
      </label>
      {SELECT_FIELDS.includes(spec.name) ? (
        <Select
          id={id}
          value={value}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          onChange={onChange}
          onBlur={() => onBlur(spec.name)}
          options={selectOptionsOf(spec.name, t)}
          className="w-full"
        />
      ) : (
        <Input
          id={id}
          value={value}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          onChange={event =>
            onChange(
              isMoneySpec(spec)
                ? formatVndInput(event.target.value)
                : event.target.value,
            )
          }
          onBlur={() => onBlur(spec.name)}
        />
      )}
      {hint && (
        <Text as="span" size="xs" variant="muted" id={hintId}>
          {hint}
        </Text>
      )}
      {error && (
        <Text as="span" size="sm" variant="error" id={errorId}>
          {t(`errors.${error}`)}
        </Text>
      )}
    </div>
  );
};

// One cell of a table: a text box named by its column, with its error under it.
const CellInput = ({
  label,
  fieldKey,
  isMoney,
  value,
  error,
  onChange,
  onBlur,
}: {
  label: string;
  fieldKey: string;
  isMoney: boolean;
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
  onBlur: (key: string) => void;
}) => {
  const t = useTranslations('ManualEntry');
  const errorId = useId();
  return (
    <div className="flex min-w-40 flex-col gap-xs">
      <Input
        aria-label={label}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={event =>
          onChange(
            isMoney ? formatVndInput(event.target.value) : event.target.value,
          )
        }
        onBlur={() => onBlur(fieldKey)}
      />
      {error && (
        <Text as="span" size="xs" variant="error" id={errorId}>
          {t(`errors.${error}`)}
        </Text>
      )}
    </div>
  );
};

// A table with one row per record. Its wrapper scrolls sideways when the columns do
// not fit; the page does not. "Add row" appends a row, and each row can be removed
// while at least one row stays.
const RowTable = ({
  label,
  keyPrefix,
  specs,
  rows,
  errors,
  onCellChange,
  onBlur,
  onAddRow,
  onRemoveRow,
}: {
  label: string;
  keyPrefix: 'lines' | 'rows';
  specs: FieldSpec[];
  rows: FieldValues[];
  errors: FieldErrors;
  onCellChange: (index: number, field: string, value: string) => void;
  onBlur: (key: string) => void;
  onAddRow: () => void;
  onRemoveRow: (index: number) => void;
}) => {
  const t = useTranslations('ManualEntry');
  const hintFor = useHint();
  return (
    <div className="flex flex-col gap-sm">
      <div className="border-border overflow-x-auto rounded-lg border">
        <Table aria-label={label} className="w-max min-w-full text-sm">
          <TableHead>
            <TableRow className="border-border border-b text-left">
              {specs.map(spec => (
                <TableHeaderCell
                  key={spec.name}
                  scope="col"
                  className="px-sm py-sm align-top font-medium"
                >
                  <span className="block whitespace-nowrap">
                    {t(spec.label)}
                  </span>
                  {hintFor(spec) && (
                    <span className="text-muted-foreground block text-xs font-normal">
                      {hintFor(spec)}
                    </span>
                  )}
                </TableHeaderCell>
              ))}
              <TableHeaderCell scope="col" className="px-sm py-sm" />
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row, index) => (
              <TableRow
                key={index}
                className="border-border border-b last:border-b-0"
              >
                {specs.map(spec => {
                  const key = `${keyPrefix}.${index}.${spec.name}`;
                  return (
                    <TableCell key={spec.name} className="p-sm align-top">
                      <CellInput
                        label={t(spec.label)}
                        fieldKey={key}
                        isMoney={isMoneySpec(spec)}
                        value={row[spec.name] ?? ''}
                        error={errors[key]}
                        onChange={value =>
                          onCellChange(index, spec.name, value)
                        }
                        onBlur={onBlur}
                      />
                    </TableCell>
                  );
                })}
                <TableCell className="p-sm align-top">
                  <Button
                    variant="secondary"
                    fill="ghost"
                    size="sm"
                    disabled={rows.length === 1}
                    aria-label={t('removeRow', { number: index + 1 })}
                    onClick={() => onRemoveRow(index)}
                  >
                    {t('removeRowButton')}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <div>
        <Button variant="primary" fill="outline" size="sm" onClick={onAddRow}>
          {t('addRow')}
        </Button>
      </div>
    </div>
  );
};

// The fields of the chosen record type. Each one is validated by the schema the
// import uses; the errors here are what the schema reported for that key.
export const ManualEntryFields = ({
  recordType,
  header,
  lines,
  rows,
  errors,
  onHeaderChange,
  onLineChange,
  onAddLine,
  onRemoveLine,
  onRowChange,
  onAddRow,
  onRemoveRow,
  onBlur,
}: FieldsProps) => {
  const t = useTranslations('ManualEntry');
  if (recordType === 'order')
    return (
      <div className="flex flex-col gap-lg">
        <div className="grid grid-cols-1 gap-md sm:grid-cols-2 xl:grid-cols-4">
          {ORDER_HEADER.filter(
            spec =>
              spec.name !== 'outcome' || isEndedOrder(header.status ?? ''),
          ).map(spec => (
            <HeaderField
              key={spec.name}
              spec={spec}
              value={header[spec.name] ?? ''}
              error={errors[spec.name]}
              onChange={value => onHeaderChange(spec.name, value)}
              onBlur={onBlur}
            />
          ))}
        </div>
        <RowTable
          label={t('confirm.lines')}
          keyPrefix="lines"
          specs={ORDER_LINE}
          rows={lines}
          errors={errors}
          onCellChange={onLineChange}
          onBlur={onBlur}
          onAddRow={onAddLine}
          onRemoveRow={onRemoveLine}
        />
      </div>
    );

  return (
    <RowTable
      label={t(`types.${recordType}`)}
      keyPrefix="rows"
      specs={recordType === 'ad_spend' ? AD_SPEND : SETTLEMENT}
      rows={rows}
      errors={errors}
      onCellChange={onRowChange}
      onBlur={onBlur}
      onAddRow={onAddRow}
      onRemoveRow={onRemoveRow}
    />
  );
};
