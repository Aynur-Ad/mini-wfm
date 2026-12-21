import { it, expect, vi } from 'vitest';
import type { DataSource } from 'typeorm';
import {
  ExpireLeavesService,
  ExpireLeavesSchedule,
} from './expire-leaves.service.js';
import type { AccountEventsPublisher } from './account-events.publisher.js';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
it('bugün başlangıçlı PENDING dolar; ikinci iş 0, bildirim tek', async () => {
  const query = vi
    .fn()
    .mockResolvedValueOnce([[{ id: 1, createdById: 2 }], 1])
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([[], 0]);
  let committed = false;
  const transaction = async (fn: (m: { query: typeof query }) => unknown) => {
    const rows = await fn({ query });
    committed = true;
    return rows;
  };
  const publish = vi.fn(async () => expect(committed).toBe(true));
  const service = new ExpireLeavesService(
    { transaction } as unknown as DataSource,
    { publish } as unknown as AccountEventsPublisher,
  );
  expect(
    await service.expirePendingLeaves(new Date('2026-12-13T21:05:00Z')),
  ).toEqual({ processed: 1 });
  expect(query.mock.calls[0][1][0]).toBe('2026-12-14');
  expect(query.mock.calls[0][0]).toContain("status='PENDING' AND start_date<=");
  expect(
    await service.expirePendingLeaves(new Date('2026-12-13T21:05:01Z')),
  ).toEqual({ processed: 0 });
  expect(query.mock.calls[1][0]).toContain('notification_outbox');
  expect(JSON.parse(query.mock.calls[1][1][0])[0].topic).toBe('leaveExpired');
  expect(publish).toHaveBeenCalledOnce();
});
it('cron Türkiye 00:05, üst üste çalışmaz', () => {
  const registry = new SchedulerRegistry();
  const schedule = new ExpireLeavesSchedule(
    { expirePendingLeaves: vi.fn() } as unknown as ExpireLeavesService,
    new ConfigService({ LEAVE_EXPIRY_CRON: '5 0 * * *' }),
    registry,
  );
  schedule.onApplicationBootstrap();
  const job = registry.getCronJob('expirePendingLeaves');
  expect(job.cronTime.timeZone).toBe('Europe/Istanbul');
  expect(job.waitForCompletion).toBe(true);
  registry.deleteCronJob('expirePendingLeaves');
});
