import { LeaveEventsController } from './leave-events.controller.js';
import { AccountNotificationsService } from './account-notifications.service.js';
import { AccountNotificationsController } from './account-notifications.controller.js';
import { NotificationCleanupService } from './notification-cleanup.service.js';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Notification } from './notification.entity.js';
import { NotificationsService } from './notifications.service.js';
import { NotificationsController } from './notifications.controller.js';
@Module({
  imports: [TypeOrmModule.forFeature([Notification])],
  controllers: [
    LeaveEventsController,
    NotificationsController,
    AccountNotificationsController,
  ],
  providers: [
    NotificationsService,
    AccountNotificationsService,
    NotificationCleanupService,
  ],
})
export class NotificationsModule {}
