import { stageNotifications } from '../common/outbox/notification-outbox.js';
import { Injectable, Logger } from '@nestjs/common';
import type { OnApplicationBootstrap } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { turkeyDay } from '../dashboard/dashboard.service.js';
import {
  AccountEventsPublisher,
  leaveEvent,
} from './account-events.publisher.js';
@Injectable()
export class ExpireLeavesService {
  private readonly logger = new Logger(ExpireLeavesService.name);
  constructor(
    private readonly source: DataSource,
    private readonly events: AccountEventsPublisher,
  ) {}
  async expirePendingLeaves(now = new Date()) {
    const day = turkeyDay(now);
    const rows = await this.source.transaction(async (m) => {
      const [changed] = await m.query<
        [{ id: number; createdById: number }[], number]
      >(
        `UPDATE workforce.leave_request SET status='EXPIRED',updated_at=$2 WHERE status='PENDING' AND start_date<=$1::date RETURNING id,created_by_id AS "createdById"`,
        [day, now],
      );
      const events = changed.map((row) =>
        leaveEvent({
          entityId: row.id,
          recipientAccountIds: [row.createdById],
          title: 'İzin talebinin süresi doldu',
          body: 'İzin talebi karara bağlanmadan süresi doldu',
        }),
      );
      await stageNotifications(
        m,
        events.map((payload) => ({ topic: 'leaveExpired', payload })),
      );
      return events;
    });
    for (const event of rows) await this.events.publish('leaveExpired', event);
    this.logger.log(
      JSON.stringify({ job: 'expirePendingLeaves', records: rows.length }),
    );
    return { processed: rows.length };
  }
}
@Injectable()
export class ExpireLeavesSchedule implements OnApplicationBootstrap {
  private readonly logger = new Logger(ExpireLeavesSchedule.name);
  constructor(
    private readonly expiration: ExpireLeavesService,
    private readonly config: ConfigService,
    private readonly registry: SchedulerRegistry,
  ) {}
  onApplicationBootstrap() {
    const job = CronJob.from({
      cronTime: this.config.getOrThrow<string>('LEAVE_EXPIRY_CRON'),
      timeZone: 'Europe/Istanbul',
      waitForCompletion: true,
      onTick: async () => {
        try {
          await this.expiration.expirePendingLeaves();
        } catch {
          this.logger.error('İzin süresi dolma işi başarısız');
        }
      },
    });
    this.registry.addCronJob('expirePendingLeaves', job);
    job.start();
  }
}
