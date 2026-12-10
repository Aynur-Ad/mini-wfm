import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { NotificationCleanupService } from './notification-cleanup.service.js';
const app = await NestFactory.createApplicationContext(AppModule);
try {
  await app.get(NotificationCleanupService).purgeOldNotifications();
} finally {
  await app.close();
}
