import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { DashboardRefreshService } from './dashboard-refresh.service.js';
const app = await NestFactory.createApplicationContext(AppModule);
try {
  await app.get(DashboardRefreshService).refreshDashboardSummary();
} finally {
  await app.close();
}
