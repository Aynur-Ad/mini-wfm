import type { RmqContext } from '@nestjs/microservices';
import { LeaveEventsController } from '../notifications/leave-events.controller.js';
import { AccountNotificationsService } from '../notifications/account-notifications.service.js';
import { AddAccountNotifications1796976000000 } from '../migrations/1796976000000-AddAccountNotifications.js';
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { DataSource } from 'typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import { Notification } from '../notifications/notification.entity.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { CreateNotification1794800000000 } from '../migrations/1794800000000-CreateNotification.js';
import { CreateProcessedEvent1794900000000 } from '../migrations/1794900000000-CreateProcessedEvent.js';
import { event } from './test-event.js';
// Promise.all ilk hatada döner; diğer transaction'lar sürerken TRUNCATE başlamamalı.
async function waitForDeliveries(deliver: () => Promise<void>) {
  const results = await Promise.allSettled(
    Array.from({ length: 8 }, () => deliver()),
  );
  for (const result of results) {
    if (result.status === 'rejected') throw result.reason;
  }
}
describe('Bildirimler — gerçek PostgreSQL', () => {
  let container: Awaited<ReturnType<PostgreSqlContainer['start']>> | undefined;
  let source: DataSource | undefined, service: NotificationsService;
  beforeAll(async () => {
    container = await new PostgreSqlContainer('postgres:16-alpine')
      .withDatabase('notification_test')
      .withUsername('test')
      .withPassword(randomUUID())
      .start();
    source = new DataSource({
      type: 'postgres',
      host: container.getHost(),
      port: container.getPort(),
      database: container.getDatabase(),
      username: container.getUsername(),
      password: container.getPassword(),
      namingStrategy: new SnakeNamingStrategy(),
      entities: [Notification],
      migrations: [
        CreateNotification1794800000000,
        AddAccountNotifications1796976000000,
        CreateProcessedEvent1794900000000,
      ],
      migrationsTableName: 'notification_migrations',
      synchronize: false,
    });
    await source.initialize();
    await source.runMigrations();
    service = new NotificationsService(source.getRepository(Notification));
  });
  afterEach(async () => {
    if (source?.isInitialized)
      await source.query(
        'TRUNCATE notification.notification,notification.processed_event RESTART IDENTITY CASCADE',
      );
  });
  afterAll(async () => {
    try {
      if (source?.isInitialized) await source.destroy();
    } finally {
      await container?.stop();
    }
  });
  it('aynı olay paralel 8 kez gelse de iki alıcıya birer kayıt oluşur', async () => {
    await waitForDeliveries(() => service.handleAssigned(event));
    expect(await source!.getRepository(Notification).count()).toBe(2);
    expect(
      await source!.query(
        'SELECT count(*)::int AS n FROM notification.processed_event',
      ),
    ).toEqual([{ n: 1 }]);
  });
  it('kayıt hatasında marker ve bildirimler rollback olur, tekrar denenebilir', async () => {
    await source!.query(
      `ALTER TABLE notification.notification ADD CONSTRAINT reject_test CHECK (workforce_user_id <> 4)`,
    );
    try {
      await expect(service.handleAssigned(event)).rejects.toThrow();
      expect(await source!.getRepository(Notification).count()).toBe(0);
      expect(
        await source!.query(
          'SELECT count(*)::int AS n FROM notification.processed_event',
        ),
      ).toEqual([{ n: 0 }]);
    } finally {
      await source!.query(
        'ALTER TABLE notification.notification DROP CONSTRAINT reject_test',
      );
    }
    await service.handleAssigned(event);
    expect(await source!.getRepository(Notification).count()).toBe(2);
  });
  it('başka olay yeni bildirimdir; personel filtresi ve sayfalama korunur', async () => {
    await service.handleAssigned(event);
    await service.handleAssigned({ ...event, eventId: randomUUID() });
    expect(
      await service.findAll({ workforceUserId: 3, limit: 1 }),
    ).toMatchObject({ total: 2, data: [{ workforceUserId: 3 }] });
    expect((await service.findAll({ workforceUserId: 999 })).total).toBe(0);
  });
  it('eski ortak migration kaydını taşırken veriyi ve workforce geçmişini korur', async () => {
    // Eski şema senaryosu ortak test veritabanını değiştirmemeli.
    const options = source!.options;
    if (options.type !== 'postgres')
      throw new Error('PostgreSQL test bağlantısı gerekli');
    const database = `migration_${randomUUID().replaceAll('-', '')}`;
    await source!.query(`CREATE DATABASE "${database}"`);
    const legacy = new DataSource({ ...options, database });
    try {
      await legacy.initialize();
      await legacy.runMigrations();
      // Önce yeni hesap alanlarını, sonra processed_event migration'ını geri al.
      await legacy.undoLastMigration();
      await legacy.undoLastMigration();
      await legacy.query(
        'CREATE TABLE public.migrations (id SERIAL PRIMARY KEY, timestamp bigint NOT NULL, name varchar NOT NULL)',
      );
      await legacy.query(
        'INSERT INTO public.migrations (timestamp,name) VALUES ($1,$2),($3,$4)',
        [
          1794800000000,
          'CreateNotification1794800000000',
          1791803961816,
          'CreateWorkforceSchema1791803961816',
        ],
      );
      // Eski şemada güncel entity kullanılmaz: henüz account_id vb. alanlar yok.
      await legacy.query(
        `INSERT INTO notification.notification
          (event_id,type,workforce_user_id,title,body)
         VALUES ($1,$2,$3,$4,$5)`,
        [event.eventId, 'workOrderAssigned', 3, 'Korunacak', 'Eski kayıt'],
      );
      await legacy.runMigrations();
      expect(await legacy.showMigrations()).toBe(false);
      expect(await legacy.query('SELECT name FROM public.migrations')).toEqual([
        { name: 'CreateWorkforceSchema1791803961816' },
      ]);
      const legacyService = new NotificationsService(
        legacy.getRepository(Notification),
      );
      await legacyService.handleAssigned(event);
      expect(await legacy.getRepository(Notification).count()).toBe(1);
      expect(
        (await legacyService.findAll({ workforceUserId: 3 })).data[0].title,
      ).toBe('Korunacak');
      // Güncel hesap alanları da yeniden uygulanmış olmalı.
      await legacyService.handleOverdue({
        ...event,
        eventId: randomUUID(),
        fromStatus: 'ASSIGNED',
        recipientAccountIds: [2],
      });
      expect(await new AccountNotificationsService(legacy).count(2)).toEqual({
        count: 1,
      });
      expect(await source!.showMigrations()).toBe(false);
    } finally {
      try {
        if (legacy.isInitialized) await legacy.destroy();
      } finally {
        await source!.query(`DROP DATABASE "${database}"`);
      }
    }
  });
  it('ilk migration mevcut tabloyu silmeden yeniden uygulanabilir', async () => {
    const runner = source!.createQueryRunner();
    await runner.connect();
    try {
      await new CreateNotification1794800000000().up(runner);
    } finally {
      await runner.release();
    }
    await service.handleAssigned(event);
    expect(await source!.getRepository(Notification).count()).toBe(2);
  });
  it('aynı gecikme olayı paralel gelince her alıcıya tek gecikme bildirimi oluşur', async () => {
    const overdue = { ...event, fromStatus: 'ASSIGNED' };
    await waitForDeliveries(() => service.handleOverdue(overdue));
    const rows = await source!.getRepository(Notification).find();
    expect(rows).toHaveLength(2);
    expect(
      rows.every(
        (row) =>
          row.type === 'workOrderOverdue' && row.title === 'İş emri gecikti',
      ),
    ).toBe(true);
  });
  it('aynı izin olayının sekiz teslimi hesap başına tek bildirim oluşturur', async () => {
    const controller = new LeaveEventsController(source!);
    let acknowledgements = 0;
    const context = {
      getChannelRef: () => ({
        ack: () => {
          acknowledgements++;
        },
        nack: () => {
          throw new Error('Beklenmeyen nack');
        },
      }),
      getMessage: () => ({}),
    } as unknown as RmqContext;
    const input = {
      eventId: randomUUID(),
      correlationId: 'test-expiry',
      entityId: 77,
      recipientAccountIds: [1, 1, 2],
      title: 'İzin süresi doldu',
      body: 'Talep kapatıldı',
      occurredAt: new Date().toISOString(),
    };
    await waitForDeliveries(() => controller.expired(input, context));
    expect(acknowledgements).toBe(8);
    const rows = await source!.query(
      'SELECT account_id,entity_id FROM notification.notification WHERE event_id=$1 ORDER BY account_id',
      [input.eventId],
    );
    expect(rows).toEqual([
      { account_id: 1, entity_id: 77 },
      { account_id: 2, entity_id: 77 },
    ]);
  });
  it('hesap ve personel birlikte, tekrarlı teslimde yalnız birer kez bildirim alır', async () => {
    const input = {
      ...event,
      fromStatus: 'ASSIGNED',
      recipientAccountIds: [2, 2],
    };
    await waitForDeliveries(() => service.handleOverdue(input));
    const own = new AccountNotificationsService(source!);
    expect((await own.list(2)).total).toBe(1);
    expect((await own.list(3)).total).toBe(0);
    expect(await own.count(2)).toEqual({ count: 1 });
    expect((await service.findAll({ workforceUserId: 3 })).total).toBe(1);
    const row = (await own.list(2)).data[0];
    await expect(own.read(3, row.id)).rejects.toMatchObject({
      error: { statusCode: 404 },
    });
    const first = await own.read(2, row.id),
      second = await own.read(2, row.id);
    expect(second.readAt).toEqual(first.readAt);
    expect(await own.count(2)).toEqual({ count: 0 });
    await service.handleOverdue({ ...input, eventId: randomUUID() });
    expect(await own.readAll(3)).toEqual({ updated: 0 });
    expect(await own.count(2)).toEqual({ count: 1 });
    expect(await own.readAll(2)).toEqual({ updated: 1 });
    expect(await own.readAll(2)).toEqual({ updated: 0 });
    expect(await own.count(2)).toEqual({ count: 0 });
  });
  it('100 günlük okunmuş silinir; 200 günlük okunmamış ve tam 90 günlük okunmuş kalır; ikinci temizlik 0', async () => {
    const own = new AccountNotificationsService(source!);
    const now = new Date('2026-12-02T00:00:00Z');
    for (const [days, read] of [
      [100, true],
      [200, false],
      [90, true],
    ] as const)
      await source!.query(
        `INSERT INTO notification.notification(event_id,type,account_id,title,body,created_at,read_at) VALUES ($1,'workOrderOverdue',2,'test','test',$2,$3)`,
        [
          randomUUID(),
          new Date(now.getTime() - days * 86400000),
          read ? now : null,
        ],
      );
    expect(await own.purge(now)).toBe(1);
    expect(await own.purge(now)).toBe(0);
    expect((await own.list(2)).total).toBe(2);
    expect(await own.count(2)).toEqual({ count: 1 });
  });
});
