import { Test } from '@nestjs/testing';
import { ScheduleModule } from '@nestjs/schedule';
import 'reflect-metadata';
import { expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { NotificationCleanupService } from './notification-cleanup.service.js';
import { AccountNotificationsService } from './account-notifications.service.js';
it('03:00 Türkiye cron kaydı ve elle çağrılabilir temizlik', async () => {
  const purge = vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(0),
    registry = new SchedulerRegistry();
  const service = new NotificationCleanupService(
    { purge } as unknown as AccountNotificationsService,
    new ConfigService({ PURGE_NOTIFICATIONS_CRON: '0 3 * * *' }),
    registry,
  );
  service.onApplicationBootstrap();
  try {
    expect(registry.getCronJob('purgeOldNotifications').cronTime.timeZone).toBe(
      'Europe/Istanbul',
    );
    const now = new Date('2026-12-02T00:00:00Z');
    expect(await service.purgeOldNotifications(now)).toBe(1);
    expect(await service.purgeOldNotifications(now)).toBe(0);
    expect(purge).toHaveBeenCalledWith(now);
  } finally {
    registry.deleteCronJob('purgeOldNotifications');
  }
});

it('HTTP portu açmadan app.init yaşam döngüsü cron kaydını başlatır', async () => {
  const module = await Test.createTestingModule({
    imports: [ScheduleModule.forRoot()],
    providers: [
      NotificationCleanupService,
      {
        provide: ConfigService,
        useValue: new ConfigService({ PURGE_NOTIFICATIONS_CRON: '0 3 * * *' }),
      },
      {
        provide: AccountNotificationsService,
        useValue: { purge: vi.fn().mockResolvedValue(0) },
      },
    ],
  }).compile();
  const app = module.createNestApplication();
  try {
    await app.init();
    expect(
      app.get(SchedulerRegistry).doesExist('cron', 'purgeOldNotifications'),
    ).toBe(true);
  } finally {
    await app.close();
  }
});
