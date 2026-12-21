import { beforeAll, afterAll, beforeEach, expect, it, vi } from 'vitest';
import {
  startPostgresTestDatabase,
  type PostgresTestDatabase,
} from './postgres-test.helper.js';
import {
  NotificationOutbox,
  stageNotifications,
  type Entry,
} from '../common/outbox/notification-outbox.js';
import type { NotificationTransport } from '../common/outbox/notification-transport.js';
import {
  AccountEventsPublisher,
  leaveEvent,
} from '../leaves/account-events.publisher.js';
import { LeavesService } from '../leaves/leaves.service.js';
import { ExpireLeavesService } from '../leaves/expire-leaves.service.js';
import { requestContext } from '../common/logging/request-context.js';
import { AccountRole } from '../accounts/account-role.js';
let db: PostgresTestDatabase;
const send = vi.fn<NotificationTransport['send']>();
const worker = () =>
  new NotificationOutbox(db.dataSource, {
    send,
  } as unknown as NotificationTransport);
const event = (): Entry => ({
  topic: 'leaveExpired',
  payload: leaveEvent({
    entityId: 7,
    recipientAccountIds: [1],
    title: 'İzin',
    body: 'Süresi doldu',
  }),
});
const pending = () =>
  db.dataSource.query<(Entry & { attempts: number })[]>(
    'SELECT topic,payload,attempts FROM workforce.notification_outbox ORDER BY created_at',
  );
const due = () =>
  db.dataSource.query(
    "UPDATE workforce.notification_outbox SET available_at=now()-interval '1 second'",
  );
beforeAll(async () => {
  db = await startPostgresTestDatabase();
}, 180000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  send.mockReset().mockResolvedValue(undefined);
  await db.dataSource.query('TRUNCATE workforce.notification_outbox');
});
it('geri alınan işlemde olay görünmez', async () => {
  await expect(
    db.dataSource.transaction(async (m) => {
      await stageNotifications(m, [event()]);
      expect(await worker().dispatch()).toBe('idle');
      throw new Error('rollback');
    }),
  ).rejects.toThrow('rollback');
  expect(await pending()).toHaveLength(0);
  expect(send).not.toHaveBeenCalled();
});
it('iki servis kopyası aynı olayı birlikte göndermez', async () => {
  await db.dataSource.transaction((m) => stageNotifications(m, [event()]));
  const results = await Promise.all([worker().dispatch(), worker().dispatch()]);
  expect(results.sort()).toEqual(['idle', 'sent']);
  expect(send).toHaveBeenCalledOnce();
  expect(await pending()).toHaveLength(0);
});
it('servis yeniden başlasa bile aynı olay kimliğiyle tekrar dener', async () => {
  const item = event();
  await db.dataSource.transaction((m) => stageNotifications(m, [item]));
  send.mockRejectedValueOnce(new Error('offline'));
  await worker().publish(item.topic, item.payload);
  expect((await pending())[0].attempts).toBe(1);
  expect(await worker().dispatch()).toBe('idle');
  await due();
  await worker().retry();
  expect(send.mock.calls).toEqual([
    [item.topic, item.payload],
    [item.topic, item.payload],
  ]);
  expect(await pending()).toHaveLength(0);
});
it('yarım kalan gönderimin kilidi zaman aşımından sonra devralınır', async () => {
  await db.dataSource.transaction((m) => stageNotifications(m, [event()]));
  await db.dataSource.query(
    "UPDATE workforce.notification_outbox SET lease=gen_random_uuid(),available_at=now()+interval '30 seconds'",
  );
  expect(await worker().dispatch()).toBe('idle');
  await due();
  expect(await worker().dispatch()).toBe('sent');
});
it('izin talebi, karar ve gece işlemi kesintide korunur', async () => {
  const [p] = await db.dataSource.query<{ id: number }[]>(
    "INSERT INTO workforce.workforce_user(first_name,last_name,registration_number) VALUES('Ece','Kaya','OUTBOX-15') RETURNING id",
  );
  const publisher = new AccountEventsPublisher(worker()),
    service = new LeavesService(db.dataSource, publisher);
  const now = new Date('2026-12-01T08:00:00Z');
  send.mockRejectedValue(new Error('offline'));
  await requestContext.run(
    {
      actor: { id: 1, username: 'admin', role: AccountRole.ADMIN },
      correlationId: 'test-leave',
    },
    async () => {
      const create = (date: string) =>
        service.create(
          {
            workforceUserId: p.id,
            startDate: date,
            endDate: date,
            type: 'ANNUAL',
          },
          now,
        );
      const row = await create('2026-12-14');
      await service.decide(row.id, 'approve', undefined, now);
      await create('2026-12-15');
      const job = new ExpireLeavesService(db.dataSource, publisher);
      for (const processed of [1, 0])
        expect(
          await job.expirePendingLeaves(new Date('2026-12-15T06:00:00Z')),
        ).toEqual({ processed });
    },
  );
  const rows = await pending();
  expect(rows.map((row) => row.topic)).toEqual([
    'leaveRequested',
    'leaveDecided',
    'leaveRequested',
    'leaveExpired',
  ]);
  expect(rows.every((r) => r.payload.correlationId === 'test-leave')).toBe(
    true,
  );
  expect(new Set(rows.map((r) => r.payload.eventId)).size).toBe(4);
  send.mockResolvedValue(undefined);
  await due();
  await worker().retry();
  expect(await pending()).toHaveLength(0);
});
