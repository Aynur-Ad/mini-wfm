import { Module } from '@nestjs/common';
import { LeavesService } from './leaves.service.js';
import { LeavesController } from './leaves.controller.js';
import { LeaveGuard } from './leave-guard.js';
import { AccountEventsPublisher } from './account-events.publisher.js';
@Module({
  controllers: [LeavesController],
  providers: [LeavesService, LeaveGuard, AccountEventsPublisher],
  exports: [LeavesService, LeaveGuard, AccountEventsPublisher],
})
export class LeavesModule {}
