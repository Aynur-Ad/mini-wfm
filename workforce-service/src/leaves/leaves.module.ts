import { NotificationOutboxModule } from '../common/outbox/notification-outbox.js';
import {
  ExpireLeavesService,
  ExpireLeavesSchedule,
} from './expire-leaves.service.js';
import { Module } from '@nestjs/common';
import { LeavesService } from './leaves.service.js';
import { LeavesController } from './leaves.controller.js';
import { LeaveGuard } from './leave-guard.js';
import { AccountEventsPublisher } from './account-events.publisher.js';
@Module({
  imports: [NotificationOutboxModule],
  controllers: [LeavesController],
  providers: [
    ExpireLeavesService,
    ExpireLeavesSchedule,
    LeavesService,
    LeaveGuard,
    AccountEventsPublisher,
  ],
  exports: [LeavesService, LeaveGuard, AccountEventsPublisher],
})
export class LeavesModule {}
