import 'reflect-metadata';
import { expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { DashboardRefreshService } from './dashboard-refresh.service.js';
import type { DashboardService } from './dashboard.service.js';
import type { RedisService } from '../common/redis/redis.service.js';
it('Türkiye saatinde cron; Redis kesintisi işi düşürmez ve elle çağrılabilir', async () => {
  const summary = {
      byTeam: [],
      last7Days: Array.from({ length: 7 }, () => ({})),
    },
    buildSummary = vi.fn().mockResolvedValue(summary),
    set = vi.fn().mockRejectedValue(new Error('offline')),
    registry = new SchedulerRegistry();
  const service = new DashboardRefreshService(
    { buildSummary } as unknown as DashboardService,
    { set } as unknown as RedisService,
    new ConfigService({ DASHBOARD_SUMMARY_CRON: '*/5 * * * *' }),
    registry,
  );
  service.onApplicationBootstrap();
  try {
    expect(
      registry.getCronJob('refreshDashboardSummary').cronTime.timeZone,
    ).toBe('Europe/Istanbul');
    expect(await service.refreshDashboardSummary()).toBe(summary);
    expect(set.mock.calls[0][2]).toBe(600);
  } finally {
    registry.deleteCronJob('refreshDashboardSummary');
  }
});
