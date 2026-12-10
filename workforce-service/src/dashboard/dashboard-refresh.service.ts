import { Injectable, Logger } from '@nestjs/common';
import type { OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { DashboardService } from './dashboard.service.js';
import { RedisService } from '../common/redis/redis.service.js';
export const DASHBOARD_KEY = 'mwfm:dashboard:summary';
export const DASHBOARD_TTL = 600;
@Injectable()
export class DashboardRefreshService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DashboardRefreshService.name);
  constructor(
    private readonly dashboard: DashboardService,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
    private readonly scheduler: SchedulerRegistry,
  ) {}
  onApplicationBootstrap() {
    const job = CronJob.from({
      cronTime: this.config.getOrThrow<string>('DASHBOARD_SUMMARY_CRON'),
      timeZone: 'Europe/Istanbul',
      waitForCompletion: true,
      onTick: async () => {
        try {
          await this.refreshDashboardSummary();
        } catch {
          this.logger.error('Ana sayfa özeti hesaplanamadı');
        }
      },
    });
    this.scheduler.addCronJob('refreshDashboardSummary', job);
    job.start();
  }
  async refreshDashboardSummary(now = new Date()) {
    const summary = await this.dashboard.buildSummary(now);
    let cached = true;
    try {
      await this.redis.set(
        DASHBOARD_KEY,
        JSON.stringify(summary),
        DASHBOARD_TTL,
      );
    } catch {
      cached = false;
      this.logger.warn('Özet önbelleğe yazılamadı');
    }
    this.logger.log(
      JSON.stringify({
        job: 'refreshDashboardSummary',
        records: summary.byTeam.length + summary.last7Days.length + 1,
        cached,
      }),
    );
    return summary;
  }
}
