import { z } from 'zod';
import {
  SUPPLIER_ADDRESS_MAX_LENGTH,
  SUPPLIER_CONTACT_MAX_LENGTH,
  SUPPLIER_DAYS_MAX,
  SUPPLIER_EMAIL_MAX_LENGTH,
  SUPPLIER_NAME_MAX_LENGTH,
  SUPPLIER_NOTES_MAX_LENGTH,
  SUPPLIER_PHONE_MAX_LENGTH,
  SUPPLIER_PHONE_PATTERN,
  SUPPLIER_STATUSES,
} from '@/constants';

// Validation of a supplier (T-76, spec m3-suppliers). The same rules run in the form and
// on the server. Only the name is required; every other field may stay empty.

const supplierTextSchema = (maxLength: number) =>
  z.string().trim().max(maxLength);

export const supplierNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(SUPPLIER_NAME_MAX_LENGTH);

// An empty phone means none; otherwise it must read as a phone number.
const supplierPhoneSchema = z
  .string()
  .trim()
  .max(SUPPLIER_PHONE_MAX_LENGTH)
  .refine(
    value => value === '' || SUPPLIER_PHONE_PATTERN.test(value),
    'A phone uses digits, spaces, dots or dashes, with an optional + at the start',
  );

// An empty email means none; otherwise it must be an email address.
const supplierEmailSchema = z
  .string()
  .trim()
  .max(SUPPLIER_EMAIL_MAX_LENGTH)
  .refine(
    value => value === '' || z.email().safeParse(value).success,
    'Enter a valid email',
  );

// A lead time or credit period in whole days, or null for none entered.
const supplierDaysSchema = z.union([
  z.null(),
  z.number().int().min(0).max(SUPPLIER_DAYS_MAX),
]);

// Adding a supplier: a name; the rest is optional.
export const createSupplierInputSchema = z.strictObject({
  name: supplierNameSchema,
  contactPerson: supplierTextSchema(SUPPLIER_CONTACT_MAX_LENGTH).default(''),
  phone: supplierPhoneSchema.default(''),
  email: supplierEmailSchema.default(''),
  address: supplierTextSchema(SUPPLIER_ADDRESS_MAX_LENGTH).default(''),
  notes: supplierTextSchema(SUPPLIER_NOTES_MAX_LENGTH).default(''),
  leadTimeDays: supplierDaysSchema.default(null),
  creditDays: supplierDaysSchema.default(null),
});

// Editing a supplier: any of the fields, at least one. A text field can be emptied;
// the name cannot. `status` deactivates or reactivates it (never deletes it).
export const updateSupplierInputSchema = z
  .strictObject({
    name: supplierNameSchema.optional(),
    contactPerson: supplierTextSchema(SUPPLIER_CONTACT_MAX_LENGTH).optional(),
    phone: supplierPhoneSchema.optional(),
    email: supplierEmailSchema.optional(),
    address: supplierTextSchema(SUPPLIER_ADDRESS_MAX_LENGTH).optional(),
    notes: supplierTextSchema(SUPPLIER_NOTES_MAX_LENGTH).optional(),
    leadTimeDays: supplierDaysSchema.optional(),
    creditDays: supplierDaysSchema.optional(),
    status: z.enum(SUPPLIER_STATUSES).optional(),
  })
  .refine(input => Object.keys(input).length > 0, {
    message: 'Nothing to change',
  });

export type CreateSupplierInput = z.infer<typeof createSupplierInputSchema>;
export type UpdateSupplierInput = z.infer<typeof updateSupplierInputSchema>;
