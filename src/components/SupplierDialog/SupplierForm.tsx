'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type FormEvent } from 'react';
import { Button, Input, Text } from '@/components/commons';
import { DialogDescription, DialogTitle } from '@/components/ui';
import {
  createSupplierInputSchema,
  updateSupplierInputSchema,
} from '@/schemas';
import { createSupplier, HttpError, updateSupplier } from '@/services';
import type { SupplierView } from '@/types';

type SupplierFormProps = {
  supplier: SupplierView | null;
  onCancel: () => void;
  onSaved: () => void;
};

// Why a save did not happen; each one has its own sentence on screen.
type FormFailure = 'missing' | 'invalid' | 'taken' | 'failed';

// A missing optional value is an empty field.
const textOf = (value: string | null) => value ?? '';
const daysText = (value: number | null) =>
  value === null ? '' : String(value);

// The days the Admin typed: an empty field is no value; anything else is read as a
// number, and the schema refuses what is not a whole number.
const readDays = (text: string): number | null =>
  text.trim() === '' ? null : Number(text);

// A name problem is "missing"; any other field is "invalid".
const failureOf = (path: string): FormFailure =>
  path === 'name' ? 'missing' : 'invalid';

// The supplier form. It is the same for adding and editing; an edit sends only the
// fields that changed, so the change log records just those.
export const SupplierForm = ({
  supplier,
  onCancel,
  onSaved,
}: SupplierFormProps) => {
  const t = useTranslations('Suppliers');
  const nameId = useId();
  const contactId = useId();
  const phoneId = useId();
  const emailId = useId();
  const addressId = useId();
  const notesId = useId();
  const leadTimeId = useId();
  const creditDaysId = useId();
  const [name, setName] = useState(supplier?.name ?? '');
  const [contactPerson, setContactPerson] = useState(
    textOf(supplier?.contactPerson ?? null),
  );
  const [phone, setPhone] = useState(textOf(supplier?.phone ?? null));
  const [email, setEmail] = useState(textOf(supplier?.email ?? null));
  const [address, setAddress] = useState(textOf(supplier?.address ?? null));
  const [notes, setNotes] = useState(textOf(supplier?.notes ?? null));
  const [leadTime, setLeadTime] = useState(
    daysText(supplier?.leadTimeDays ?? null),
  );
  const [creditDays, setCreditDays] = useState(
    daysText(supplier?.creditDays ?? null),
  );
  const [failure, setFailure] = useState<FormFailure | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // A new supplier: the form's text goes through the create schema. Returns false when
  // nothing was sent because a value is not valid.
  const saveNew = async (): Promise<boolean> => {
    const parsed = createSupplierInputSchema.safeParse({
      name,
      contactPerson,
      phone,
      email,
      address,
      notes,
      leadTimeDays: readDays(leadTime),
      creditDays: readDays(creditDays),
    });
    if (!parsed.success) {
      setFailure(failureOf(String(parsed.error.issues[0].path[0])));
      return false;
    }
    await createSupplier(parsed.data);
    return true;
  };

  // An existing supplier: only the fields that changed are sent. Returns false when
  // nothing changed (the dialog then just closes).
  const saveChanges = async (): Promise<boolean> => {
    if (!supplier) return false;
    const leadTimeDays = readDays(leadTime);
    const creditDaysValue = readDays(creditDays);
    const changes = {
      ...(name.trim() !== supplier.name && { name: name.trim() }),
      ...(contactPerson.trim() !== textOf(supplier.contactPerson) && {
        contactPerson: contactPerson.trim(),
      }),
      ...(phone.trim() !== textOf(supplier.phone) && { phone: phone.trim() }),
      ...(email.trim() !== textOf(supplier.email) && { email: email.trim() }),
      ...(address.trim() !== textOf(supplier.address) && {
        address: address.trim(),
      }),
      ...(notes.trim() !== textOf(supplier.notes) && { notes: notes.trim() }),
      ...(leadTimeDays !== supplier.leadTimeDays && { leadTimeDays }),
      ...(creditDaysValue !== supplier.creditDays && {
        creditDays: creditDaysValue,
      }),
    };
    if (Object.keys(changes).length === 0) {
      onCancel();
      return false;
    }
    const parsed = updateSupplierInputSchema.safeParse(changes);
    if (!parsed.success) {
      setFailure(failureOf(String(parsed.error.issues[0].path[0])));
      return false;
    }
    await updateSupplier(supplier.id, parsed.data);
    return true;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFailure(null);
    setIsSaving(true);
    try {
      const isSaved = supplier ? await saveChanges() : await saveNew();
      if (isSaved) onSaved();
    } catch (error) {
      setFailure(
        error instanceof HttpError && error.status === 409 ? 'taken' : 'failed',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const failureMessage: Record<FormFailure, string> = {
    missing: t('dialog.missing'),
    invalid: t('dialog.invalid'),
    taken: t('dialog.taken'),
    failed: t('dialog.failed'),
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-xl">
      <div className="flex flex-col gap-sm">
        <DialogTitle className="text-lg">
          {supplier ? t('dialog.editTitle') : t('dialog.addTitle')}
        </DialogTitle>
        <DialogDescription>{t('dialog.intro')}</DialogDescription>
      </div>

      <div className="grid grid-cols-1 gap-xl md:grid-cols-2">
        <div className="flex flex-col gap-sm md:col-span-2">
          <div className="flex items-center gap-xs">
            <label htmlFor={nameId} className="text-md font-medium">
              {t('dialog.name')}
            </label>
            <span
              aria-hidden="true"
              className="text-md font-medium text-error-text"
            >
              *
            </span>
          </div>
          <Input
            id={nameId}
            value={name}
            aria-required="true"
            autoFocus
            onChange={event => setName(event.target.value)}
          />
          <Text as="span" size="xs" variant="muted">
            {t('dialog.nameHint')}
          </Text>
        </div>

        <div className="flex flex-col gap-sm">
          <label htmlFor={contactId} className="text-md font-medium">
            {t('dialog.contactPerson')}
          </label>
          <Input
            id={contactId}
            value={contactPerson}
            onChange={event => setContactPerson(event.target.value)}
          />
        </div>

        <div className="flex flex-col gap-sm">
          <label htmlFor={phoneId} className="text-md font-medium">
            {t('dialog.phone')}
          </label>
          <Input
            id={phoneId}
            inputMode="tel"
            value={phone}
            onChange={event => setPhone(event.target.value)}
          />
        </div>

        <div className="flex flex-col gap-sm">
          <label htmlFor={emailId} className="text-md font-medium">
            {t('dialog.email')}
          </label>
          <Input
            id={emailId}
            type="email"
            value={email}
            onChange={event => setEmail(event.target.value)}
          />
        </div>

        <div className="flex flex-col gap-sm md:col-span-2">
          <label htmlFor={addressId} className="text-md font-medium">
            {t('dialog.address')}
          </label>
          <Input
            id={addressId}
            value={address}
            onChange={event => setAddress(event.target.value)}
          />
        </div>

        <div className="flex flex-col gap-sm md:col-span-2">
          <label htmlFor={notesId} className="text-md font-medium">
            {t('dialog.notes')}
          </label>
          <Input
            id={notesId}
            value={notes}
            onChange={event => setNotes(event.target.value)}
          />
        </div>

        <div className="flex flex-col gap-sm">
          <label htmlFor={leadTimeId} className="text-md font-medium">
            {t('dialog.leadTime')}
          </label>
          <Input
            id={leadTimeId}
            inputMode="numeric"
            value={leadTime}
            onChange={event => setLeadTime(event.target.value)}
          />
          <Text as="span" size="xs" variant="muted">
            {t('dialog.leadTimeHint')}
          </Text>
        </div>

        <div className="flex flex-col gap-sm">
          <label htmlFor={creditDaysId} className="text-md font-medium">
            {t('dialog.creditDays')}
          </label>
          <Input
            id={creditDaysId}
            inputMode="numeric"
            value={creditDays}
            onChange={event => setCreditDays(event.target.value)}
          />
          <Text as="span" size="xs" variant="muted">
            {t('dialog.creditDaysHint')}
          </Text>
        </div>
      </div>

      {failure && (
        <Text variant="error" size="sm" role="alert">
          {failureMessage[failure]}
        </Text>
      )}

      <div className="flex justify-end gap-sm">
        <Button variant="secondary" fill="ghost" onClick={onCancel}>
          {t('dialog.cancel')}
        </Button>
        <Button
          type="submit"
          isLoading={isSaving}
          loadingLabel={t('dialog.saving')}
        >
          {supplier ? t('dialog.save') : t('dialog.addSubmit')}
        </Button>
      </div>
    </form>
  );
};
