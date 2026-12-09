// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createSupplierInputSchema,
  updateSupplierInputSchema,
} from '@/schemas';
import {
  createTestDb,
  seedTwoBusinesses,
  type TestDb,
} from '../database/__tests__/test-db';
import { withBusiness } from '../database/scope';
import {
  dataChangeLog,
  member,
  memberPermission,
  supplier,
  user,
} from '../database/tables';
import { ModuleAccessError } from '../module-access';
import {
  createSupplier,
  listSuppliers,
  SupplierError,
  updateSupplier,
} from '../suppliers';

// Suppliers (T-76, spec m3-suppliers). Every test runs as the app role, so RLS is in
// force, as in production.

let testDb: TestDb;

const adminA = { businessId: 'biz-a', userId: 'user-a' };
const adminB = { businessId: 'biz-b', userId: 'user-b' };
const userC = { businessId: 'biz-a', userId: 'user-c' };
const userD = { businessId: 'biz-a', userId: 'user-d' };

const newSupplier = (overrides: Record<string, unknown> = {}) =>
  createSupplierInputSchema.parse({ name: 'Xuong May Minh', ...overrides });

// The change log, read as the superuser (no Business is set on this connection).
const readChangeLog = async () => {
  await testDb.client.exec('reset role');
  const rows = await testDb.db.select().from(dataChangeLog);
  await testDb.actAsApp();
  return rows;
};

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.client.close();
});

beforeEach(async () => {
  await testDb.client.exec(`
    reset role;
    truncate supplier, data_change_log, member_permission,
      member, invitation, shop, organization, "user" restart identity cascade;
  `);
  await seedTwoBusinesses(testDb.db);
  await testDb.db.insert(user).values([
    { id: 'user-c', name: 'User C', email: 'user-c@example.com' },
    { id: 'user-d', name: 'User D', email: 'user-d@example.com' },
  ]);
  await testDb.db.insert(member).values([
    { id: 'member-c', organizationId: 'biz-a', userId: 'user-c', role: 'user' },
    { id: 'member-d', organizationId: 'biz-a', userId: 'user-d', role: 'user' },
  ]);
  await testDb.db.insert(memberPermission).values({
    businessId: 'biz-a',
    memberId: 'member-c',
    moduleCode: 'supplier',
    levelCode: 'view',
  });
  await testDb.actAsApp();
});

describe('createSupplier', () => {
  it('should save the supplier with its details and log the change', async () => {
    const saved = await createSupplier(
      testDb.db,
      adminA,
      newSupplier({
        contactPerson: 'Anh Minh',
        phone: '0909 123 456',
        email: 'minh@example.com',
        address: '12 Le Loi',
        notes: 'Giao hang buoi sang',
        leadTimeDays: 5,
        creditDays: 30,
      }),
    );

    expect(saved).toEqual({
      id: expect.any(String),
      name: 'Xuong May Minh',
      contactPerson: 'Anh Minh',
      phone: '0909 123 456',
      email: 'minh@example.com',
      address: '12 Le Loi',
      notes: 'Giao hang buoi sang',
      leadTimeDays: 5,
      creditDays: 30,
      status: 'active',
    });

    const logged = await readChangeLog();
    expect(logged).toEqual([
      expect.objectContaining({
        action: 'supplier.created',
        recordType: 'supplier',
        recordId: saved.id,
        businessId: 'biz-a',
        actorUserId: 'user-a',
      }),
    ]);
  });

  it('should store the empty optional fields as no value', async () => {
    const saved = await createSupplier(testDb.db, adminA, newSupplier());

    expect(saved).toMatchObject({
      contactPerson: null,
      phone: null,
      email: null,
      address: null,
      notes: null,
      leadTimeDays: null,
      creditDays: null,
    });
  });

  it('should refuse a name already used in the Business, ignoring case and spaces', async () => {
    await createSupplier(testDb.db, adminA, newSupplier());

    await expect(
      createSupplier(
        testDb.db,
        adminA,
        newSupplier({ name: '  xuong may minh ' }),
      ),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      createSupplier(testDb.db, adminA, newSupplier()),
    ).rejects.toBeInstanceOf(SupplierError);
  });

  it('should allow the same name in another Business', async () => {
    await createSupplier(testDb.db, adminA, newSupplier());

    await expect(
      createSupplier(testDb.db, adminB, newSupplier()),
    ).resolves.toMatchObject({ name: 'Xuong May Minh' });
  });

  it('should refuse a User, who cannot add suppliers', async () => {
    await expect(
      createSupplier(testDb.db, userC, newSupplier()),
    ).rejects.toBeInstanceOf(ModuleAccessError);
    await expect(
      createSupplier(testDb.db, userD, newSupplier()),
    ).rejects.toBeInstanceOf(ModuleAccessError);
  });
});

describe('updateSupplier', () => {
  it('should change only the fields sent and log the changed ones', async () => {
    const saved = await createSupplier(
      testDb.db,
      adminA,
      newSupplier({ creditDays: 30 }),
    );

    const updated = await updateSupplier(
      testDb.db,
      adminA,
      saved.id,
      updateSupplierInputSchema.parse({ creditDays: 45, phone: '0909' }),
    );

    expect(updated).toMatchObject({
      name: 'Xuong May Minh',
      creditDays: 45,
      phone: '0909',
    });

    const logged = await readChangeLog();
    const edit = logged.find(row => row.action === 'supplier.updated');
    expect(edit?.before).toEqual({ creditDays: 30, phone: null });
    expect(edit?.after).toEqual({ creditDays: 45, phone: '0909' });
  });

  it('should clear a text field when it is sent empty', async () => {
    const saved = await createSupplier(
      testDb.db,
      adminA,
      newSupplier({ address: '12 Le Loi' }),
    );

    const updated = await updateSupplier(
      testDb.db,
      adminA,
      saved.id,
      updateSupplierInputSchema.parse({ address: '' }),
    );

    expect(updated.address).toBeNull();
  });

  it('should deactivate and reactivate a supplier, logging each change', async () => {
    const saved = await createSupplier(testDb.db, adminA, newSupplier());

    const inactive = await updateSupplier(
      testDb.db,
      adminA,
      saved.id,
      updateSupplierInputSchema.parse({ status: 'inactive' }),
    );
    expect(inactive.status).toBe('inactive');

    const active = await updateSupplier(
      testDb.db,
      adminA,
      saved.id,
      updateSupplierInputSchema.parse({ status: 'active' }),
    );
    expect(active.status).toBe('active');

    const actions = (await readChangeLog()).map(row => row.action).sort();
    expect(actions).toEqual([
      'supplier.created',
      'supplier.deactivated',
      'supplier.reactivated',
    ]);
  });

  it('should refuse a new name that another supplier of the Business uses', async () => {
    await createSupplier(testDb.db, adminA, newSupplier({ name: 'Kho Bac' }));
    const other = await createSupplier(
      testDb.db,
      adminA,
      newSupplier({ name: 'Xuong May Minh' }),
    );

    await expect(
      updateSupplier(
        testDb.db,
        adminA,
        other.id,
        updateSupplierInputSchema.parse({ name: 'kho bac' }),
      ),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('should not find a supplier of another Business', async () => {
    const saved = await createSupplier(testDb.db, adminA, newSupplier());

    await expect(
      updateSupplier(
        testDb.db,
        adminB,
        saved.id,
        updateSupplierInputSchema.parse({ phone: '0909' }),
      ),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('should refuse a User, who cannot change suppliers', async () => {
    const saved = await createSupplier(testDb.db, adminA, newSupplier());

    await expect(
      updateSupplier(
        testDb.db,
        userC,
        saved.id,
        updateSupplierInputSchema.parse({ phone: '0909' }),
      ),
    ).rejects.toBeInstanceOf(ModuleAccessError);
  });
});

describe('listSuppliers', () => {
  it('should list the suppliers of the Business, active and inactive, by name', async () => {
    await createSupplier(testDb.db, adminA, newSupplier({ name: 'Kho Bac' }));
    const kept = await createSupplier(
      testDb.db,
      adminA,
      newSupplier({ name: 'Xuong May Minh' }),
    );
    await updateSupplier(
      testDb.db,
      adminA,
      kept.id,
      updateSupplierInputSchema.parse({ status: 'inactive' }),
    );

    const page = await listSuppliers(testDb.db, adminA);

    expect(page.suppliers.map(item => item.name)).toEqual([
      'Kho Bac',
      'Xuong May Minh',
    ]);
    expect(page.suppliers[1].status).toBe('inactive');
  });

  it('should show a User who has the Suppliers permission the same list', async () => {
    await createSupplier(testDb.db, adminA, newSupplier());

    const page = await listSuppliers(testDb.db, userC);

    expect(page.suppliers).toHaveLength(1);
  });

  it('should refuse a User without the Suppliers permission', async () => {
    await createSupplier(testDb.db, adminA, newSupplier());

    await expect(listSuppliers(testDb.db, userD)).rejects.toBeInstanceOf(
      ModuleAccessError,
    );
  });

  it('should never list the suppliers of another Business', async () => {
    await createSupplier(testDb.db, adminA, newSupplier());
    await createSupplier(testDb.db, adminB, newSupplier({ name: 'Kho B' }));

    const page = await listSuppliers(testDb.db, adminA);

    expect(page.suppliers.map(item => item.name)).toEqual(['Xuong May Minh']);
  });

  it('should read the table through the Business helper only', async () => {
    await createSupplier(testDb.db, adminA, newSupplier());

    const rows = await withBusiness(testDb.db, adminB, context =>
      context.tx.select().from(supplier),
    );

    expect(rows).toEqual([]);
  });
});

describe('tenant isolation', () => {
  it('should refuse a person who is not a member of the Business they ask for', async () => {
    const outsider = { businessId: 'biz-b', userId: 'user-c' };

    await expect(
      createSupplier(testDb.db, outsider, newSupplier()),
    ).rejects.toThrow('not a member of this Business');
    await expect(listSuppliers(testDb.db, outsider)).rejects.toThrow(
      'not a member of this Business',
    );
  });
});
