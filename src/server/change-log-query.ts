import 'server-only';

import { and, desc, eq, gte, lt } from 'drizzle-orm';
import {
  APP_TIME_ZONE,
  CHANGE_LOG_PAGE_SIZE,
  type ChangeRecordType,
} from '@/constants';

import type {
  BusinessScope,
  ChangeLogFilter,
  ChangeLogPage,
  ChangeLogValues,
} from '@/types';
import { withBusiness, type TenantDatabase } from './database';
import { dataChangeLog, user } from './database/tables';
import { assertAdmin } from './module-access';

// The Admin's view of the change log (T-08, Q-LOG-1): own Business only, newest
// first, filtered by record type and date range, 50 per page.

// The offset of the Business time zone at an instant, in milliseconds.
const zoneOffsetMs = (instant: Date): number => {
  const fields = new Intl.DateTimeFormat('en-US', {
    timeZone: APP_TIME_ZONE,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(instant);
  const part = (type: string) =>
    Number(fields.find(field => field.type === type)?.value);
  const wallClockAsUtc = Date.UTC(
    part('year'),
    part('month') - 1,
    part('day'),
    part('hour'),
    part('minute'),
    part('second'),
  );
  return wallClockAsUtc - (instant.getTime() - instant.getUTCMilliseconds());
};

// The first instant of a calendar day in the Business time zone.
const startOfDayInZone = (day: string): Date => {
  const [year, month, date] = day.split('-').map(Number);
  const wallClockAsUtc = Date.UTC(year, month - 1, date);
  return new Date(wallClockAsUtc - zoneOffsetMs(new Date(wallClockAsUtc)));
};

const nextDay = (day: string): string => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
};

export const listChangeLog = (
  db: TenantDatabase,
  scope: BusinessScope,
  filter: ChangeLogFilter = {},
): Promise<ChangeLogPage> =>
  withBusiness(db, scope, async context => {
    await assertAdmin(context);
    const page = Math.max(1, filter.page ?? 1);

    const rows = await context.tx
      .select({
        id: dataChangeLog.id,
        createdAt: dataChangeLog.createdAt,
        actorName: user.name,
        actorEmail: user.email,
        action: dataChangeLog.action,
        recordType: dataChangeLog.recordType,
        recordId: dataChangeLog.recordId,
        before: dataChangeLog.before,
        after: dataChangeLog.after,
      })
      .from(dataChangeLog)
      .innerJoin(user, eq(dataChangeLog.actorUserId, user.id))
      .where(
        and(
          eq(dataChangeLog.businessId, context.businessId),
          filter.recordType
            ? eq(dataChangeLog.recordType, filter.recordType)
            : undefined,
          filter.from
            ? gte(dataChangeLog.createdAt, startOfDayInZone(filter.from))
            : undefined,
          filter.to
            ? lt(dataChangeLog.createdAt, startOfDayInZone(nextDay(filter.to)))
            : undefined,
        ),
      )
      .orderBy(desc(dataChangeLog.createdAt), desc(dataChangeLog.id))
      .limit(CHANGE_LOG_PAGE_SIZE + 1)
      .offset((page - 1) * CHANGE_LOG_PAGE_SIZE);

    return {
      entries: rows.slice(0, CHANGE_LOG_PAGE_SIZE).map(row => ({
        ...row,
        recordType: row.recordType as ChangeRecordType,
        createdAt: row.createdAt.toISOString(),
        before: row.before as ChangeLogValues,
        after: row.after as ChangeLogValues,
      })),
      page,
      hasNext: rows.length > CHANGE_LOG_PAGE_SIZE,
    };
  });
