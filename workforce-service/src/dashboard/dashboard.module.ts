import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';
import { DashboardRefreshService } from './dashboard-refresh.service.js';
import { RedisModule } from '../common/redis/redis.module.js';
@Module({
  imports: [RedisModule],
  controllers: [DashboardController],
  providers: [DashboardService, DashboardRefreshService],
})
export class DashboardModule {}
