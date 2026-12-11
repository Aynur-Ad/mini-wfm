import { Injectable, Logger } from '@nestjs/common';
import type { OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { AccountNotificationsService } from './account-notifications.service.js';
@Injectable()
export class NotificationCleanupService implements OnApplicationBootstrap {
  private readonly logger = new Logger(NotificationCleanupService.name);
  constructor(
    private readonly notifications: AccountNotificationsService,
    private readonly config: ConfigService,
    private readonly scheduler: SchedulerRegistry,
  ) {}
  onApplicationBootstrap() {
    const job = CronJob.from({
      cronTime: this.config.getOrThrow<string>('PURGE_NOTIFICATIONS_CRON'),
      timeZone: 'Europe/Istanbul',
      waitForCompletion: true,
      onTick: async () => {
        try {
          await this.purgeOldNotifications();
        } catch {
          this.logger.error('Bildirim temizliği tamamlanamadı');
        }
      },
    });
    this.scheduler.addCronJob('purgeOldNotifications', job);
    job.start();
  }
  async purgeOldNotifications(now = new Date()) {
    const deleted = await this.notifications.purge(now);
    this.logger.log(JSON.stringify({ job: 'purgeOldNotifications', deleted }));
    return deleted;
  }
}
