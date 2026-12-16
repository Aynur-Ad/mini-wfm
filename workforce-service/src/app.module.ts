import { InventoryModule } from './inventory/inventory.module.js';
import { LeavesModule } from './leaves/leaves.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { LiveModule } from './live/live.module.js';
import { ZonesModule } from './zones/zones.module.js';
import { RedisModule } from './common/redis/redis.module.js';
import { ScheduleModule } from '@nestjs/schedule';
import { ReportsModule } from './reports/reports.module.js';
import { WorkOrdersModule } from './work-orders/work-orders.module.js';
import { ShiftsModule } from './shifts/shifts.module.js';
import { AccountsModule } from './accounts/accounts.module.js';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { validateEnvironment } from './config/environment.js';
import { createDatabaseOptions } from './config/database.config.js';
import { AppController } from './app.controller.js';
import { TeamsModule } from './teams/teams.module.js';
import { WorkforceUsersModule } from './workforce_users/workforce_users.module.js';

@Module({
  imports: [
    InventoryModule,
    LeavesModule,
    DashboardModule,
    LiveModule,
    ZonesModule,
    RedisModule,
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      validate: validateEnvironment,
      skipProcessEnv: true,
    }),
    ScheduleModule.forRoot(),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: createDatabaseOptions,
    }),
    ReportsModule,
    WorkOrdersModule,
    ShiftsModule,
    AccountsModule,
    TeamsModule,
    WorkforceUsersModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
